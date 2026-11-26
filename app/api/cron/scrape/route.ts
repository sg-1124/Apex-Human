import { NextResponse, type NextRequest } from "next/server";
import { isCronRequest } from "@/lib/cron/auth";
import { drainScrape } from "@/lib/jobs/scrape";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const maxDuration = 60;

/** Vercel Cron, every minute: one queued lead search from any workspace. Needs "Bearer CRON_SECRET". */
export async function GET(req: NextRequest) {
  if (!isCronRequest(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json(await drainScrape());
  } catch (err) {
    console.error("[cron/scrape]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
}
