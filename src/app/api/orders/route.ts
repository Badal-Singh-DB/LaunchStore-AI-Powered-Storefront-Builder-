import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { orders, orderItems, products, stores, events } from "@/db/schema";
import { desc, eq, sql } from "drizzle-orm";
import { generateOrderNumber } from "@/lib/utils";
import { bus } from "@/lib/events";
import { z } from "zod";

export const dynamic = "force-dynamic";

const checkoutSchema = z.object({
  storeId: z.string().uuid(),
  customerEmail: z.string().email(),
  customerName: z.string().min(1).max(200),
  shippingAddress: z.object({
    line1: z.string(),
    line2: z.string().optional(),
    city: z.string(),
    state: z.string(),
    postal: z.string(),
    country: z.string().default("US"),
  }),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.number().int().min(1).max(99),
        variantLabel: z.string().optional(),
      })
    )
    .min(1),
  paymentMethod: z.enum(["card", "apple_pay", "google_pay"]).default("card"),
  notes: z.string().optional(),
});

// GET /api/orders?storeId=...
export async function GET(req: NextRequest) {
  try {
    const storeId = req.nextUrl.searchParams.get("storeId");
    if (!storeId) {
      return NextResponse.json({ error: "storeId required" }, { status: 400 });
    }
    const rows = await db
      .select()
      .from(orders)
      .where(eq(orders.storeId, storeId))
      .orderBy(desc(orders.createdAt))
      .limit(200);
    return NextResponse.json({ orders: rows });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

// POST /api/orders -> create checkout
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", issues: parsed.error.issues },
        { status: 400 }
      );
    }
    const data = parsed.data;

    // load products
    const productIds = data.items.map((i) => i.productId);
    const dbProducts = await db
      .select()
      .from(products)
      .where(sql`${products.id} = ANY(${productIds})`);

    if (dbProducts.length !== data.items.length) {
      return NextResponse.json(
        { error: "One or more products not found" },
        { status: 400 }
      );
    }

    // compute totals
    let subtotal = 0;
    const itemRows = data.items.map((it) => {
      const p = dbProducts.find((x) => x.id === it.productId)!;
      const lineTotal = p.priceCents * it.quantity;
      subtotal += lineTotal;
      return {
        productId: p.id,
        productTitle: p.title,
        productImage: p.imageUrl,
        quantity: it.quantity,
        priceCents: p.priceCents,
        variantLabel: it.variantLabel,
      };
    });

    const shipping = subtotal >= 5000 ? 0 : 999; // free over $50
    const tax = Math.round(subtotal * 0.08);
    const total = subtotal + shipping + tax;

    const [order] = await db
      .insert(orders)
      .values({
        orderNumber: generateOrderNumber(),
        storeId: data.storeId,
        customerEmail: data.customerEmail,
        customerName: data.customerName,
        shippingAddress: data.shippingAddress,
        subtotalCents: subtotal,
        shippingCents: shipping,
        taxCents: tax,
        totalCents: total,
        currency: "USD",
        status: "paid", // simulated payment success
        paymentMethod: data.paymentMethod,
        notes: data.notes,
      })
      .returning();

    await db.insert(orderItems).values(
      itemRows.map((r) => ({ ...r, orderId: order.id }))
    );

    // decrement inventory
    for (const it of data.items) {
      await db
        .update(products)
        .set({
          inventory: sql`GREATEST(${products.inventory} - ${it.quantity}, 0)`,
        })
        .where(eq(products.id, it.productId));
    }

    // record event
    await db.insert(events).values({
      storeId: data.storeId,
      type: "purchase",
      metadata: { orderId: order.id, totalCents: total },
    });

    bus.publish({
      type: "order.created",
      storeId: data.storeId,
      payload: {
        id: order.id,
        orderNumber: order.orderNumber,
        totalCents: order.totalCents,
        customerEmail: order.customerEmail,
      },
      ts: Date.now(),
    });
    bus.publish({
      type: "order.paid",
      storeId: data.storeId,
      payload: { id: order.id, totalCents: order.totalCents },
      ts: Date.now(),
    });

    return NextResponse.json({ order });
  } catch (err) {
    console.error("POST /api/orders", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
