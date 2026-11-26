import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { drainJobs } from "@/lib/jobs/drain";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const maxDuration = 300;

/** The browser runner: up to 5 queued jobs of the signed-in workspace. */
export async function POST() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  try {
    const out = await drainJobs({ workspaceId: s.userId, max: 5 });
    return NextResponse.json(out);
  } catch (err) {
    console.error("[jobs/run]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "That run didn't complete. Please check the agent's page." }, { status: 500 });
  }
}
