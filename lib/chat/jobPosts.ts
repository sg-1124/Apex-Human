import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { jobs } from "@/lib/db/schema";
import { chainNext } from "@/lib/pod/orchestrate";
import { resultText } from "@/lib/pod/summary";
import { decodeBrief, encodeBrief, widen } from "./scrapeBrief";
import { postJobMessageOnce } from "./teamMessages";
import { marker } from "./thread";

export const NO_NEW_LEADS =
  "I found no new leads for that search. Try again with more detail, for example the industry, the company size or the location.";

/** A search's result: the new leads card, or a wider-search offer when it found none. */
export function scrapeResultText(
  status: string,
  result: Record<string, unknown> | null,
  error: string | null,
  params: Record<string, unknown>,
): string {
  if (status === "failed") return error || "That search didn't complete. Please try again.";
  const ids = Array.isArray(result?.leadIds) ? (result!.leadIds as unknown[]).map(String) : [];
  if (ids.length > 0) {
    const n = ids.length;
    return `I found ${n} new ${n === 1 ? "lead" : "leads"}. Review them below, or in the Pending tab of Leads.${marker("leads", ids.join(","))}`;
  }
  const brief = params?.brief ? decodeBrief(encodeURIComponent(JSON.stringify(params.brief))) : null;
  const wider = brief ? widen(brief) : null;
  if (!wider) return NO_NEW_LEADS;
  return `${NO_NEW_LEADS}\nWant me to look again with a wider scope? I'll search ${wider.label}.${marker("offer", encodeBrief({ ...wider.brief, asks: 2 }))}${marker("replies", encodeURIComponent(JSON.stringify(["Yes, go ahead", "No, thanks"])))}`;
}

/**
 * When a job started from a chat ends, its agent posts the result there (once).
 * Cancelled jobs post nothing. Never throws.
 */
export async function postJobResult(jobId: string): Promise<void> {
  if (!db) return;
  try {
    const [j] = await db
      .select({ userId: jobs.userId, agentId: jobs.agentId, kind: jobs.kind, status: jobs.status, params: jobs.params, result: jobs.result, error: jobs.error })
      .from(jobs)
      .where(eq(jobs.id, jobId))
      .limit(1);
    const chat = typeof j?.params?.chatTeamId === "string" ? (j.params.chatTeamId as string) : null;
    if (!j || !chat || (j.status !== "done" && j.status !== "failed")) return;
    // Chain steps hand on to the next agent.
    if (j.params?.pod) return void (await chainNext(jobId));
    const text = j.kind === "scrape" ? scrapeResultText(j.status, j.result, j.error, j.params) : resultText(j.kind, j.status, j.result, j.error);
    await postJobMessageOnce(j.userId, chat, j.agentId, jobId, text);
  } catch (err) {
    console.error("[chat] posting a job result failed:", err instanceof Error ? err.message : err);
  }
}
