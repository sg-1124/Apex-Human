import { NextResponse, type NextRequest } from "next/server";
import { isCronRequest } from "@/lib/cron/auth";
import { drainJobs } from "@/lib/jobs/drain";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const maxDuration = 300;

/** Vercel Cron, every minute: up to 50 queued jobs across all workspaces. Needs "Bearer CRON_SECRET". */
export async function GET(req: NextRequest) {
  if (!isCronRequest(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const out = await drainJobs({ max: 50 });
    return NextResponse.json(out);
  } catch (err) {
    console.error("[cron/jobs]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Run failed" }, { status: 500 });
  }
}
