import "server-only";
import { and, asc, eq, inArray, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { agents, jobs } from "@/lib/db/schema";
import { postTeamMessage, type MessageRow } from "@/lib/chat/teamMessages";
import { marker } from "@/lib/chat/thread";
import { cancelSummary, PROCEED_TEXT } from "./summary";

type Result = { ok: true; posted: MessageRow[]; follow?: string } | { ok: false; error: string };

const GONE = "This step was already handled. Refresh the chat.";
const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

/** Jobs of this team chat (the chat they report to, or the team they run for). */
const ofTeam = (teamId: string) =>
  or(sql`${jobs.params}->>'chatTeamId' = ${teamId}`, sql`${jobs.params}->>'teamId' = ${teamId}`);

/** Proceed: the waiting step is queued, and its agent says it is starting. */
export async function approveStep(workspaceId: string, teamId: string, jobId: string): Promise<Result> {
  if (!db) return { ok: false, error: "The app's storage isn't connected." };
  if (!isId(jobId)) return { ok: false, error: GONE };
  const [j] = await db
    .update(jobs)
    .set({ status: "queued" })
    .where(and(eq(jobs.userId, workspaceId), eq(jobs.id, jobId), eq(jobs.status, "needs_approval"), ofTeam(teamId)))
    .returning({ id: jobs.id, agentId: jobs.agentId, kind: jobs.kind });
  if (!j) return { ok: false, error: GONE };
  const text = j.kind === "scrape" ? "Okay, starting the search now. I will post the results here." : PROCEED_TEXT;
  const row = await postTeamMessage(workspaceId, teamId, j.agentId, `${text}${marker("run", j.id)}`);
  return { ok: true, posted: row ? [row] : [], follow: j.id };
}

/**
 * Cancel: this step and every other waiting or queued step of the team are dismissed.
 * A running step finishes but hands nothing on. Posts a summary of the run.
 */
export async function cancelStep(workspaceId: string, teamId: string, jobId: string): Promise<Result> {
  if (!db) return { ok: false, error: "The app's storage isn't connected." };
  if (!isId(jobId)) return { ok: false, error: GONE };
  const [pressed] = await db
    .select({ agentId: jobs.agentId, status: jobs.status, params: jobs.params })
    .from(jobs)
    .where(and(eq(jobs.userId, workspaceId), eq(jobs.id, jobId), ofTeam(teamId)))
    .limit(1);
  if (!pressed) return { ok: false, error: GONE };
  if (pressed.status !== "needs_approval" && pressed.status !== "queued") return { ok: false, error: GONE };

  return stopTeam(workspaceId, teamId, pressed.agentId, typeof pressed.params?.runId === "string" ? (pressed.params.runId as string) : null);
}

/**
 * A typed "stop" (or "no") with no open Proceed: stops the team's latest run if one is still going.
 * Returns null when nothing is running or waiting.
 */
export async function stopRun(workspaceId: string, teamId: string): Promise<Result | null> {
  if (!db) return null;
  const [live] = await db
    .select({ agentId: jobs.agentId, params: jobs.params })
    .from(jobs)
    .where(and(eq(jobs.userId, workspaceId), inArray(jobs.status, ["needs_approval", "queued", "running"]), ofTeam(teamId)))
    .orderBy(sql`${jobs.createdAt} desc`)
    .limit(1);
  if (!live) return null;
  return stopTeam(workspaceId, teamId, live.agentId, typeof live.params?.runId === "string" ? (live.params.runId as string) : null);
}

/** Dismisses every waiting step of the team, marks running ones so they hand nothing on, and posts the summary. */
async function stopTeam(workspaceId: string, teamId: string, speaker: string, runId: string | null): Promise<Result> {
  if (!db) return { ok: false, error: "The app's storage isn't connected." };
  await db
    .update(jobs)
    .set({ status: "dismissed", finishedAt: new Date() })
    .where(and(eq(jobs.userId, workspaceId), inArray(jobs.status, ["needs_approval", "queued"]), ofTeam(teamId)));
  await db
    .update(jobs)
    .set({ params: sql`${jobs.params} || '{"cancelled": true}'::jsonb` })
    .where(and(eq(jobs.userId, workspaceId), eq(jobs.status, "running"), ofTeam(teamId)));

  const run = runId
    ? await db
        .select({ agentId: jobs.agentId, kind: jobs.kind, status: jobs.status, result: jobs.result })
        .from(jobs)
        .where(and(eq(jobs.userId, workspaceId), sql`${jobs.params}->>'runId' = ${runId}`))
        .orderBy(asc(jobs.createdAt))
    : [];
  const names = run.length
    ? await db
        .select({ id: agents.id, name: agents.name })
        .from(agents)
        .where(and(eq(agents.userId, workspaceId), inArray(agents.id, Array.from(new Set(run.map((r) => r.agentId))))))
    : [];
  const text = cancelSummary(
    run.map((r) => ({ agentName: names.find((n) => n.id === r.agentId)?.name ?? "An agent", kind: r.kind, status: r.status, result: r.result })),
  );
  const row = await postTeamMessage(workspaceId, teamId, speaker, text);
  return { ok: true, posted: row ? [row] : [] };
}

export type PendingApproval = { id: string; agentId: string; kind: string; leadCount: number; createdAt: Date };

/** Every step of this team waiting for Proceed, oldest first. */
export async function listPendingApprovals(workspaceId: string, teamId: string): Promise<PendingApproval[]> {
  if (!db) return [];
  const rows = await db
    .select({ id: jobs.id, agentId: jobs.agentId, kind: jobs.kind, params: jobs.params, createdAt: jobs.createdAt })
    .from(jobs)
    .where(and(eq(jobs.userId, workspaceId), eq(jobs.status, "needs_approval"), ofTeam(teamId)))
    .orderBy(asc(jobs.createdAt))
    .limit(20);
  return rows.map((r) => ({
    id: r.id,
    agentId: r.agentId,
    kind: r.kind,
    leadCount: typeof r.params?.leadCount === "number" ? (r.params.leadCount as number) : 0,
    createdAt: r.createdAt,
  }));
}

/** How many steps wait for Proceed in each team chat (for the chat home slides). */
export async function approvalCounts(workspaceId: string): Promise<{ teamId: string; n: number }[]> {
  if (!db) return [];
  const team = sql<string>`coalesce(${jobs.params}->>'chatTeamId', ${jobs.params}->>'teamId')`;
  const rows = await db
    .select({ teamId: team, n: sql<number>`count(*)::int` })
    .from(jobs)
    .where(and(eq(jobs.userId, workspaceId), eq(jobs.status, "needs_approval")))
    .groupBy(team);
  return rows.filter((r) => r.teamId).map((r) => ({ teamId: String(r.teamId), n: r.n }));
}

/** The newest step of this team still waiting for Proceed, if any. */
export async function openApproval(workspaceId: string, teamId: string): Promise<string | null> {
  if (!db) return null;
  const [j] = await db
    .select({ id: jobs.id })
    .from(jobs)
    .where(and(eq(jobs.userId, workspaceId), eq(jobs.status, "needs_approval"), ofTeam(teamId)))
    .orderBy(sql`${jobs.createdAt} desc`)
    .limit(1);
  return j?.id ?? null;
}
