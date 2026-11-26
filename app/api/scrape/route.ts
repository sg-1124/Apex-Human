import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { claimScrape, runScrape } from "@/lib/jobs/scrape";
import { reapStaleJobs } from "@/lib/jobs/store";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const maxDuration = 60;

/** The browser runner for one lead search: POST {jobId}. */
export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { jobId?: unknown };
  const jobId = String(body.jobId ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return NextResponse.json({ error: "That search wasn't found." }, { status: 400 });
  try {
    await reapStaleJobs(s.userId);
    const job = await claimScrape({ workspaceId: s.userId, jobId });
    if (!job) return NextResponse.json({ ran: 0 });
    await runScrape(job);
    return NextResponse.json({ ran: 1 });
  } catch (err) {
    console.error("[scrape route]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "That search didn't complete. Please try again." }, { status: 500 });
  }
}
