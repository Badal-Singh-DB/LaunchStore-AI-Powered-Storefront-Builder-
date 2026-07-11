import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { stores, products, orders, aiJobs } from "@/db/schema";
import { eq, desc, sql } from "drizzle-orm";
import { generateStore } from "@/lib/ai";
import { generateSlug, generateOrderNumber } from "@/lib/utils";
import { bus } from "@/lib/events";
import { z } from "zod";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  brandPrompt: z.string().min(8).max(800),
  useAI: z.boolean().default(true),
});

// GET /api/stores -> list all stores
export async function GET() {
  try {
    const allStores = await db
      .select()
      .from(stores)
      .orderBy(desc(stores.createdAt))
      .limit(200);

    // attach product counts
    const counts = await db
      .select({
        storeId: products.storeId,
        count: sql<number>`count(*)::int`,
      })
      .from(products)
      .groupBy(products.storeId);

    const orderCounts = await db
      .select({
        storeId: orders.storeId,
        count: sql<number>`count(*)::int`,
        revenue: sql<number>`coalesce(sum(${orders.totalCents}), 0)::int`,
      })
      .from(orders)
      .groupBy(orders.storeId);

    const productMap = new Map(counts.map((c) => [c.storeId, c.count]));
    const orderMap = new Map(
      orderCounts.map((o) => [o.storeId, { count: o.count, revenue: o.revenue }])
    );

    const enriched = allStores.map((s) => ({
      ...s,
      productCount: productMap.get(s.id) || 0,
      orderCount: orderMap.get(s.id)?.count || 0,
      revenueCents: orderMap.get(s.id)?.revenue || 0,
    }));

    return NextResponse.json({ stores: enriched });
  } catch (err) {
    console.error("GET /api/stores", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

// POST /api/stores -> create a new store (with AI generation)
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", issues: parsed.error.issues },
        { status: 400 }
      );
    }
    const { brandPrompt, useAI } = parsed.data;

    let storeData: {
      storeName: string;
      slug: string;
      tagline: string;
      description: string;
      primaryColor: string;
      accentColor: string;
      backgroundColor: string;
      textColor: string;
      fontHeading: string;
      fontBody: string;
      hero: { headline: string; subheadline: string; ctaText: string };
      about: { heading: string; body: string };
      products: Array<{
        title: string;
        handle: string;
        description: string;
        priceCents: number;
        tags: string[];
        imagePrompt: string;
      }>;
    };

    if (useAI) {
      // record ai job
      const [job] = await db
        .insert(aiJobs)
        .values({
          type: "store_generation",
          status: "running",
          prompt: brandPrompt,
          model: "qwen/qwen3.5-122b-a10b",
        })
        .returning();
      const start = Date.now();
      try {
        storeData = await generateStore(brandPrompt);
        await db
          .update(aiJobs)
          .set({
            status: "completed",
            outputJson: storeData as unknown as Record<string, unknown>,
            durationMs: Date.now() - start,
          })
          .where(eq(aiJobs.id, job.id));
      } catch (err) {
        await db
          .update(aiJobs)
          .set({ status: "failed", error: String(err) })
          .where(eq(aiJobs.id, job.id));
        throw err;
      }
    } else {
      const slug = generateSlug(brandPrompt.slice(0, 40)) + "-" + Math.random().toString(36).slice(2, 6);
      storeData = {
        storeName: brandPrompt.slice(0, 60),
        slug,
        tagline: "New store",
        description: "",
        primaryColor: "#0F172A",
        accentColor: "#6366F1",
        backgroundColor: "#FFFFFF",
        textColor: "#0F172A",
        fontHeading: "Inter",
        fontBody: "Inter",
        hero: { headline: brandPrompt, subheadline: "", ctaText: "Shop now" },
        about: { heading: "About us", body: "" },
        products: [],
      };
    }

    // ensure unique slug
    let slug = storeData.slug || generateSlug(storeData.storeName);
    const existing = await db
      .select({ id: stores.id })
      .from(stores)
      .where(eq(stores.slug, slug))
      .limit(1);
    if (existing.length) {
      slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    }

    // create store
    const [store] = await db
      .insert(stores)
      .values({
        name: storeData.storeName,
        slug,
        tagline: storeData.tagline,
        description: storeData.description,
        brandPrompt,
        primaryColor: storeData.primaryColor,
        accentColor: storeData.accentColor,
        backgroundColor: storeData.backgroundColor,
        textColor: storeData.textColor,
        fontHeading: storeData.fontHeading,
        fontBody: storeData.fontBody,
        aiGenerated: useAI,
        isPublished: true,
      })
      .returning();

    // create products
    const createdProducts = [] as Array<{ id: string; title: string }>;
    if (storeData.products?.length) {
      for (const p of storeData.products) {
        const handle = (p.handle || generateSlug(p.title)) + "-" + Math.random().toString(36).slice(2, 5);
        const [prod] = await db
          .insert(products)
          .values({
            storeId: store.id,
            title: p.title,
            handle,
            description: p.description,
            priceCents: p.priceCents,
            currency: "USD",
            tags: p.tags || [],
            aiEnhanced: true,
            imageUrl: null,
            inventory: 100,
            status: "active",
          })
          .returning();
        createdProducts.push({ id: prod.id, title: prod.title });
      }
    }

    bus.publish({
      type: "store.updated",
      storeId: store.id,
      payload: { slug: store.slug, name: store.name },
      ts: Date.now(),
    });

    return NextResponse.json({ store, products: createdProducts });
  } catch (err) {
    console.error("POST /api/stores", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
