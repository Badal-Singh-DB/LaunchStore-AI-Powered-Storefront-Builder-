import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { aiJobs } from "@/db/schema";
import { eq } from "drizzle-orm";
import { enhanceProductDescription } from "@/lib/ai";
import { z } from "zod";

export const dynamic = "force-dynamic";

const schema = z.object({
  title: z.string().min(1).max(200),
  category: z.string().default("lifestyle"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", issues: parsed.error.issues },
        { status: 400 }
      );
    }
    const [job] = await db
      .insert(aiJobs)
      .values({
        type: "product_description",
        status: "running",
        prompt: parsed.data.title,
        model: "qwen/qwen3.5-122b-a10b",
      })
      .returning();
    const start = Date.now();
    try {
      const result = await enhanceProductDescription(
        parsed.data.title,
        parsed.data.category
      );
      await db
        .update(aiJobs)
        .set({
          status: "completed",
          outputJson: result,
          outputText: result.description,
          durationMs: Date.now() - start,
        })
        .where(eq(aiJobs.id, job.id));
      return NextResponse.json({ job, ...result });
    } catch (err) {
      await db
        .update(aiJobs)
        .set({ status: "failed", error: String(err) })
        .where(eq(aiJobs.id, job.id));
      throw err;
    }
  } catch (err) {
    console.error("POST /api/ai/describe", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
