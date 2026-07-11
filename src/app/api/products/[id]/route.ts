import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { products, stores } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { bus } from "@/lib/events";

export const dynamic = "force-dynamic";

// GET /api/products/[id] - includes store slug
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const [row] = await db
      .select({
        product: products,
        store: stores,
      })
      .from(products)
      .innerJoin(stores, eq(products.storeId, stores.id))
      .where(eq(products.id, id))
      .limit(1);
    if (!row) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    return NextResponse.json(row);
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

// PATCH /api/products/[id]
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const allowed = [
      "title",
      "description",
      "priceCents",
      "compareAtCents",
      "inventory",
      "trackInventory",
      "imageUrl",
      "galleryUrls",
      "tags",
      "variants",
      "status",
      "isFeatured",
      "sku",
    ] as const;
    const update: Record<string, unknown> = { updatedAt: new Date() };
    for (const k of allowed) {
      if (k in body) update[k] = body[k];
    }
    const [updated] = await db
      .update(products)
      .set(update)
      .where(eq(products.id, id))
      .returning();
    if (!updated) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    bus.publish({
      type: "product.updated",
      storeId: updated.storeId,
      payload: { id, title: updated.title },
      ts: Date.now(),
    });
    if (
      updated.trackInventory &&
      (updated.inventory ?? 0) <= 10
    ) {
      bus.publish({
        type: "inventory.low",
        storeId: updated.storeId,
        payload: { id, title: updated.title, inventory: updated.inventory },
        ts: Date.now(),
      });
    }
    return NextResponse.json({ product: updated });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const [deleted] = await db
      .delete(products)
      .where(eq(products.id, id))
      .returning();
    if (!deleted) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
