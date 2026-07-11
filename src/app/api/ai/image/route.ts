import { NextRequest, NextResponse } from "next/server";
import { aiComplete } from "@/lib/ai";
import { db } from "@/db";
import { aiJobs, products } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

// POST /api/ai/image
// body: { productId?: string, storeId?: string, prompt: string }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const prompt: string | undefined = body.prompt;
    const productId: string | undefined = body.productId;
    const storeId: string | undefined = body.storeId;
    if (!prompt) {
      return NextResponse.json({ error: "prompt required" }, { status: 400 });
    }

    // Use the multimodal model to generate an enhanced prompt
    // (We don't generate actual images in this build, but the AI
    // returns a refined, photography-grade prompt + shot list that
    // would be fed to a diffusion model.)
    const [job] = await db
      .insert(aiJobs)
      .values({
        storeId,
        productId,
        type: "lifestyle_mockup",
        status: "running",
        prompt,
        model: "qwen/qwen3.5-122b-a10b",
      })
      .returning();

    const start = Date.now();
    try {
      const system = `You are a product photography director. Given a brief, you produce a refined image-generation prompt and a shot plan. Return JSON only.`;
      const userPrompt = `Product: ${prompt}\n\nReturn JSON:
{
  "refinedPrompt": "string (a polished, comma-separated prompt for an image generator, 60-100 words, studio lighting, high detail, 8k)",
  "shotList": ["string (3-5 concrete shot descriptions)"],
  "palette": ["hex", "hex", "hex"]
}`;
      const text = await aiComplete({
        system,
        prompt: userPrompt,
        jsonMode: true,
        maxTokens: 1200,
        temperature: 0.6,
      });
      const cleaned = text.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
      const parsed = JSON.parse(cleaned);
      await db
        .update(aiJobs)
        .set({
          status: "completed",
          outputJson: parsed,
          outputText: parsed.refinedPrompt,
          durationMs: Date.now() - start,
        })
        .where(eq(aiJobs.id, job.id));
      return NextResponse.json({ job, result: parsed });
    } catch (err) {
      await db
        .update(aiJobs)
        .set({ status: "failed", error: String(err) })
        .where(eq(aiJobs.id, job.id));
      throw err;
    }
  } catch (err) {
    console.error("POST /api/ai/image", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
