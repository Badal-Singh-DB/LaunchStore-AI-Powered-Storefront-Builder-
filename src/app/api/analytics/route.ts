import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { orders, products, stores, orderItems } from "@/db/schema";
import { eq, sql, gte, and, desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const storeId = req.nextUrl.searchParams.get("storeId");

    if (!storeId) {
      const totalRevenue = await db
        .select({
          total: sql<number>`coalesce(sum(${orders.totalCents}), 0)::int`,
        })
        .from(orders);
      const totalOrders = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(orders);
      const totalStores = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(stores);
      const totalProducts = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(products);
      return NextResponse.json({
        totalRevenueCents: totalRevenue[0]?.total || 0,
        totalOrders: totalOrders[0]?.count || 0,
        totalStores: totalStores[0]?.count || 0,
        totalProducts: totalProducts[0]?.count || 0,
      });
    }

    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const last7 = new Date(now - 7 * day);
    const last30 = new Date(now - 30 * day);

    const [allTime] = await db
      .select({
        total: sql<number>`coalesce(sum(${orders.totalCents}), 0)::int`,
        count: sql<number>`count(*)::int`,
      })
      .from(orders)
      .where(eq(orders.storeId, storeId));

    const [last7Agg] = await db
      .select({
        total: sql<number>`coalesce(sum(${orders.totalCents}), 0)::int`,
        count: sql<number>`count(*)::int`,
      })
      .from(orders)
      .where(and(eq(orders.storeId, storeId), gte(orders.createdAt, last7)));

    const [last30Agg] = await db
      .select({
        total: sql<number>`coalesce(sum(${orders.totalCents}), 0)::int`,
        count: sql<number>`count(*)::int`,
      })
      .from(orders)
      .where(and(eq(orders.storeId, storeId), gte(orders.createdAt, last30)));

    const series: Array<{ day: string; revenue: number; orders: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const dayStart = new Date(now - (i + 1) * day);
      const dayEnd = new Date(now - i * day);
      const [row] = await db
        .select({
          total: sql<number>`coalesce(sum(${orders.totalCents}), 0)::int`,
          count: sql<number>`count(*)::int`,
        })
        .from(orders)
        .where(
          and(
            eq(orders.storeId, storeId),
            gte(orders.createdAt, dayStart),
            sql`${orders.createdAt} < ${dayEnd}`
          )
        );
      series.push({
        day: dayStart.toISOString().slice(5, 10),
        revenue: row?.total || 0,
        orders: row?.count || 0,
      });
    }

    // top selling products for this store
    const topProducts = await db
      .select({
        productId: orderItems.productId,
        title: orderItems.productTitle,
        image: orderItems.productImage,
        units: sql<number>`sum(${orderItems.quantity})::int`,
        revenue: sql<number>`sum(${orderItems.priceCents} * ${orderItems.quantity})::int`,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(eq(orders.storeId, storeId))
      .groupBy(orderItems.productId, orderItems.productTitle, orderItems.productImage)
      .orderBy(desc(sql`sum(${orderItems.quantity})`))
      .limit(5);

    return NextResponse.json({
      totalRevenueCents: allTime?.total || 0,
      totalOrders: allTime?.count || 0,
      last7RevenueCents: last7Agg?.total || 0,
      last7Orders: last7Agg?.count || 0,
      last30RevenueCents: last30Agg?.total || 0,
      last30Orders: last30Agg?.count || 0,
      series,
      topProducts,
    });
  } catch (err) {
    console.error("GET /api/analytics", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
