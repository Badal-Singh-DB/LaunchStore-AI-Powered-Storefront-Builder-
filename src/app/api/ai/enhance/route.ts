import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { aiJobs, products } from "@/db/schema";
import { eq } from "drizzle-orm";
import { analyzeProductImage } from "@/lib/ai";

export const dynamic = "force-dynamic";

// POST /api/ai/enhance
// body: { productId?: string, storeId?: string, imageBase64: string }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const imageBase64: string | undefined = body.imageBase64;
    const productId: string | undefined = body.productId;
    const storeId: string | undefined = body.storeId;
    if (!imageBase64) {
      return NextResponse.json(
        { error: "imageBase64 required" },
        { status: 400 }
      );
    }

    const [job] = await db
      .insert(aiJobs)
      .values({
        storeId,
        productId,
        type: "image_enhance",
        status: "running",
        inputImage: `data:image/png;base64,${imageBase64.slice(0, 80)}...`,
        model: "qwen/qwen3.5-122b-a10b",
      })
      .returning();

    const start = Date.now();
    try {
      const result = await analyzeProductImage(imageBase64);
      await db
        .update(aiJobs)
        .set({
          status: "completed",
          outputJson: result,
          outputText: result.caption,
          durationMs: Date.now() - start,
        })
        .where(eq(aiJobs.id, job.id));

      // If a productId was provided, optionally update tags/description
      if (productId) {
        const existing = await db
          .select()
          .from(products)
          .where(eq(products.id, productId))
          .limit(1);
        if (existing[0]) {
          const newTags = Array.from(
            new Set([...(existing[0].tags || []), ...result.tags])
          ).slice(0, 8);
          await db
            .update(products)
            .set({ tags: newTags, aiEnhanced: true })
            .where(eq(products.id, productId));
        }
      }

      return NextResponse.json({ job, result });
    } catch (err) {
      await db
        .update(aiJobs)
        .set({ status: "failed", error: String(err) })
        .where(eq(aiJobs.id, job.id));
      throw err;
    }
  } catch (err) {
    console.error("POST /api/ai/enhance", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
