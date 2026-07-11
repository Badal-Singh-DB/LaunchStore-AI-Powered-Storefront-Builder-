import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { aiJobs } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const storeId = req.nextUrl.searchParams.get("storeId");
    const rows = storeId
      ? await db
          .select()
          .from(aiJobs)
          .where(eq(aiJobs.storeId, storeId))
          .orderBy(desc(aiJobs.createdAt))
          .limit(100)
      : await db
          .select()
          .from(aiJobs)
          .orderBy(desc(aiJobs.createdAt))
          .limit(100);
    return NextResponse.json({ jobs: rows });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
