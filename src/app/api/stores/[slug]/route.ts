import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { stores, products, orders } from "@/db/schema";
import { and, eq, desc, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const [store] = await db
      .select()
      .from(stores)
      .where(eq(stores.slug, slug))
      .limit(1);

    if (!store) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }

    const prods = await db
      .select()
      .from(products)
      .where(and(eq(products.storeId, store.id), eq(products.status, "active")))
      .orderBy(desc(products.createdAt));

    const recentOrders = await db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        customerEmail: orders.customerEmail,
        totalCents: orders.totalCents,
        status: orders.status,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(eq(orders.storeId, store.id))
      .orderBy(desc(orders.createdAt))
      .limit(5);

    return NextResponse.json({ store, products: prods, recentOrders });
  } catch (err) {
    console.error("GET /api/stores/[slug]", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const body = await req.json();
    const allowed = [
      "name",
      "tagline",
      "description",
      "primaryColor",
      "accentColor",
      "backgroundColor",
      "textColor",
      "fontHeading",
      "fontBody",
      "contactEmail",
      "instagram",
      "twitter",
      "isPublished",
      "logoUrl",
      "coverUrl",
    ] as const;
    const update: Record<string, unknown> = { updatedAt: new Date() };
    for (const k of allowed) {
      if (k in body) update[k] = body[k];
    }
    const [updated] = await db
      .update(stores)
      .set(update)
      .where(eq(stores.slug, slug))
      .returning();
    if (!updated) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }
    return NextResponse.json({ store: updated });
  } catch (err) {
    console.error("PATCH /api/stores/[slug]", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const deleted = await db.delete(stores).where(eq(stores.slug, slug)).returning();
    if (!deleted.length) {
      return NextResponse.json({ error: "Store not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
