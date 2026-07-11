import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { products, stores, aiJobs } from "@/db/schema";
import { and, eq, desc } from "drizzle-orm";
import { generateSlug } from "@/lib/utils";
import { enhanceProductDescription } from "@/lib/ai";
import { bus } from "@/lib/events";
import { z } from "zod";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  storeId: z.string().uuid(),
  title: z.string().min(1).max(200),
  description: z.string().optional(),
  priceCents: z.number().int().min(0),
  compareAtCents: z.number().int().optional(),
  currency: z.string().default("USD"),
  sku: z.string().optional(),
  inventory: z.number().int().default(100),
  imageUrl: z.string().optional(),
  galleryUrls: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  variants: z
    .array(z.object({ name: z.string(), values: z.array(z.string()) }))
    .default([]),
  status: z.string().default("active"),
  isFeatured: z.boolean().default(false),
  useAI: z.boolean().default(false),
});

// GET /api/products?storeId=...
export async function GET(req: NextRequest) {
  try {
    const storeId = req.nextUrl.searchParams.get("storeId");
    if (!storeId) {
      return NextResponse.json({ error: "storeId required" }, { status: 400 });
    }
    const rows = await db
      .select()
      .from(products)
      .where(eq(products.storeId, storeId))
      .orderBy(desc(products.createdAt));
    return NextResponse.json({ products: rows });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

// POST /api/products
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
    const data = parsed.data;
    const handle = generateSlug(data.title) + "-" + Math.random().toString(36).slice(2, 5);

    let description = data.description || "";
    if (data.useAI && !description) {
      const [job] = await db
        .insert(aiJobs)
        .values({
          storeId: data.storeId,
          type: "product_description",
          status: "running",
          prompt: data.title,
          model: "qwen/qwen3.5-122b-a10b",
        })
        .returning();
      try {
        const enhanced = await enhanceProductDescription(
          data.title,
          data.tags[0] || "general"
        );
        description = enhanced.description;
        if (!data.tags.length) data.tags = enhanced.tags;
        await db
          .update(aiJobs)
          .set({ status: "completed", outputJson: enhanced })
          .where(eq(aiJobs.id, job.id));
      } catch (err) {
        await db
          .update(aiJobs)
          .set({ status: "failed", error: String(err) })
          .where(eq(aiJobs.id, job.id));
      }
    }

    const [prod] = await db
      .insert(products)
      .values({
        storeId: data.storeId,
        title: data.title,
        handle,
        description,
        priceCents: data.priceCents,
        compareAtCents: data.compareAtCents,
        currency: data.currency,
        sku: data.sku,
        inventory: data.inventory,
        imageUrl: data.imageUrl,
        galleryUrls: data.galleryUrls,
        tags: data.tags,
        variants: data.variants,
        status: data.status,
        isFeatured: data.isFeatured,
        aiEnhanced: data.useAI,
      })
      .returning();

    bus.publish({
      type: "product.created",
      storeId: data.storeId,
      payload: { id: prod.id, title: prod.title },
      ts: Date.now(),
    });

    return NextResponse.json({ product: prod });
  } catch (err) {
    console.error("POST /api/products", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
