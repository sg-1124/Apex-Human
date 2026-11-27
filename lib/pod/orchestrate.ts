import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { capMode } from "@/lib/agents/derive";
import { db } from "@/lib/db";
import { jobs, messages, products, workspaces } from "@/lib/db/schema";
import { decodeBrief, encodeBrief, widen } from "@/lib/chat/scrapeBrief";
import { loadTeamContext } from "@/lib/chat/team";
import { postTeamMessage } from "@/lib/chat/teamMessages";
import { marker } from "@/lib/chat/thread";
import { POD_BATCH } from "@/lib/jobs/limits";
import { enqueueJob } from "@/lib/jobs/store";
import {
  doneLine,
  failedStop,
  finalLine,
  handoffLine,
  MANUAL_REVIEW,
  NO_CATALOG_STOP,
  NO_FIT,
  NO_MATCHES,
  nextStep,
  STOPPED_BY_USER,
} from "./chain";
import { askText, resultText, startText } from "./summary";

const OFFER_REPLIES = marker("replies", encodeURIComponent(JSON.stringify(["Yes, go ahead", "No, thanks"])));

/** "Want me to look again with a wider scope?" for this run's search, if there is a wider one. */
async function widerOffer(workspaceId: string, runId: string | null, params: Record<string, unknown>): Promise<string> {
  let raw = params?.brief;
  if (!raw && runId && db) {
    const [s] = await db
      .select({ params: jobs.params })
      .from(jobs)
      .where(and(eq(jobs.userId, workspaceId), eq(jobs.kind, "scrape"), sql`${jobs.params}->>'runId' = ${runId}`))
      .limit(1);
    raw = s?.params?.brief;
  }
  const brief = raw ? decodeBrief(encodeURIComponent(JSON.stringify(raw))) : null;
  const wider = brief ? widen(brief) : null;
  if (!wider) return "";
  return `\nWant me to look again with a wider scope? I'll search ${wider.label}.${marker("offer", encodeBrief({ ...wider.brief, asks: 2 }))}${OFFER_REPLIES}`;
}

/**
 * After a chain step ends: the agent says what it did, then hands the leads to the next team member
 * that covers the next step (Ask → Proceed card, Auto → it starts). Stops with a reason when it must.
 * Posts once per job. Never throws.
 */
export async function chainNext(jobId: string): Promise<void> {
  if (!db) return;
  try {
    const [j] = await db
      .select({ userId: jobs.userId, agentId: jobs.agentId, kind: jobs.kind, status: jobs.status, params: jobs.params, result: jobs.result, error: jobs.error })
      .from(jobs)
      .where(eq(jobs.id, jobId))
      .limit(1);
    const p = j?.params ?? {};
    const chat = typeof p.chatTeamId === "string" ? (p.chatTeamId as string) : null;
    if (!j || !chat || (j.status !== "done" && j.status !== "failed")) return;
    const ws = j.userId;
    const tag = marker("job", jobId);
    const [seen] = await db
      .select({ id: messages.id })
      .from(messages)
      .where(and(eq(messages.userId, ws), eq(messages.agentId, chat), sql`position(${tag} in ${messages.text}) > 0`))
      .limit(1);
    if (seen) return;
    const say = (who: string, text: string) => postTeamMessage(ws, chat, who, text);
    const sayDone = (text: string) => say(j.agentId, `${text}${tag}`);

    if (j.status === "failed") {
      await sayDone(j.error || (j.kind === "scrape" ? "That search didn't complete. Please try again." : "That run didn't complete. Please check the agent's page."));
      return;
    }

    const r = j.result ?? {};
    const runId = typeof p.runId === "string" ? (p.runId as string) : null;
    const pass = (Array.isArray(j.kind === "scrape" ? r.leadIds : r.passIds) ? ((j.kind === "scrape" ? r.leadIds : r.passIds) as unknown[]) : []).map(String);
    const failed = typeof r.failed === "number" ? r.failed : 0;
    let done = doneLine(j.kind, r, pass.length);
    if (j.kind === "scrape" && pass.length) done += marker("leads", pass.join(","));

    if (p.cancelled) return void (await sayDone(`${done} ${STOPPED_BY_USER}`));
    if (failed > 0) return void (await sayDone(`${done} ${failedStop(failed)}`));
    if (pass.length === 0) {
      if (j.kind === "scrape") {
        const offer = await widerOffer(ws, runId, p);
        await sayDone(`I found no new leads for that search. Try again with more detail, for example the industry, the company size or the location.${offer}`);
      } else if (j.kind === "assess") {
        await sayDone(`${NO_FIT}${await widerOffer(ws, runId, p)}`);
      } else {
        await sayDone(resultText(j.kind, "done", r, null));
      }
      return;
    }

    const poolTeam = typeof p.teamId === "string" ? (p.teamId as string) : chat;
    const ctx = await loadTeamContext(ws, poolTeam);
    const [cat] = await db.select({ n: sql<number>`count(*)::int` }).from(products).where(eq(products.userId, ws));
    const catalogEmpty = !cat?.n;
    const note = j.kind === "match" && Number(r.matches) === 0 ? ` ${NO_MATCHES}` : "";
    const step = nextStep(j.kind, ctx?.members ?? [], j.agentId, catalogEmpty);

    if (step.type === "end") return void (await sayDone(`${done}${note} ${finalLine(j.kind, r)}`));
    if (step.type === "manualReview") return void (await sayDone(`${done} ${MANUAL_REVIEW}`));
    if (step.type === "noCatalog") return void (await sayDone(`${done}${note} ${NO_CATALOG_STOP}`));

    const next = ctx!.members.find((m) => m.id === step.agentId)!;
    const auto = capMode(next.settings, step.kind) === "auto";
    const [owner] = await db.select({ id: workspaces.ownerId }).from(workspaces).where(eq(workspaces.id, ws)).limit(1);
    const res = await enqueueJob(ws, owner?.id ?? ws, {
      agentId: next.id,
      kind: step.kind,
      leadIds: pass.slice(0, POD_BATCH),
      batchSize: POD_BATCH,
      teamId: poolTeam,
      ask: !auto,
      extra: { chatTeamId: chat, runId, pod: true },
    });
    if (!res.ok) {
      await sayDone(`${done}${note}`);
      await say(next.id, `${res.error} I stopped the chain here.`);
      return;
    }
    await sayDone(`${done}${note} ${handoffLine(step.kind, next.id === j.agentId, next.name)}`);
    await say(
      next.id,
      auto ? `${startText(step.kind, res.leadCount)}${marker("run", res.jobId)}` : `${askText(step.kind, res.leadCount)}${marker("approve", res.jobId)}`,
    );
  } catch (err) {
    console.error("[pod] chain step failed:", err instanceof Error ? err.message : err);
  }
}
