import "server-only";
import { and, desc, eq, gt, inArray, ne, sql } from "drizzle-orm";
import { capLabel } from "@/lib/agentTypes";
import { AI_NOT_SET_UP, isAIConfigured } from "@/lib/ai/gemini";
import { db } from "@/lib/db";
import { jobs, products } from "@/lib/db/schema";
import { inAccountWorkspaces } from "@/lib/workspaces/scope";
import {
  AI_KINDS,
  DAY_MS,
  ERROR_TEXT,
  INSTRUCTION_MAX,
  LIMIT_TEXT,
  MAX_LEADS_PER_RUN,
  RUN_KINDS,
  batchOf,
  isRunKind,
  quotaError,
  quotaOf,
  type RunKind,
} from "./limits";
import { isSearchConfigured } from "@/lib/scrape/firecrawl";
import { loadAgent, pickLeads, poolOf } from "./pool";
import { targetOf } from "./targets";
import { STALE_RUN_MS, STALE_SCRAPE_MS } from "./runtime";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const NO_DB = "The app's storage isn't connected.";

/** What there is nothing to do for, per kind (agent page runs). */
export const NOTHING_TO_DO: Record<RunKind, string> = {
  assess: "There are no new leads to review.",
  research: "Every lead in the book already has research.",
  qualify: "Every lead in the book already has a score.",
  match: "Every lead in the book is already matched.",
  outreach: "Every lead in the book already has a draft. Open them in Emails.",
  proposal: "Every lead in the book already has a proposal.",
};

export type EnqueueInput = {
  agentId: string;
  kind: string;
  leadIds?: string[];
  batchSize?: number;
  teamId?: string | null;
  instruction?: string;
  /** Lead search: how many leads to find (1–25, default 10). */
  target?: number;
  /** true = wait for Proceed (needs_approval). */
  ask?: boolean;
  /** More facts saved in params, for example the chat the job reports to ({chatTeamId, runId}). */
  extra?: Record<string, unknown>;
};

/** Jobs of this quota made in the last 24 h, across every workspace of the account. */
export async function jobsUsedToday(accountId: string, kind: string): Promise<number> {
  if (!db) return 0;
  const wsIds = await inAccountWorkspaces(accountId);
  if (wsIds.length === 0) return 0;
  const since = new Date(Date.now() - DAY_MS);
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(jobs)
    .where(
      and(
        inArray(jobs.userId, wsIds),
        gt(jobs.createdAt, since),
        quotaOf(kind) === "searches" ? eq(jobs.kind, "scrape") : ne(jobs.kind, "scrape"),
      ),
    );
  return row?.n ?? 0;
}

/**
 * Checks, in order: agent live, capability, AI, ≤ 25 leads, instruction length, daily quota.
 * Then makes the job (queued, or needs_approval when `ask`).
 */
export async function enqueueJob(
  workspaceId: string,
  accountId: string,
  input: EnqueueInput,
): Promise<Result<{ jobId: string; status: string; leadCount: number }>> {
  if (!db) return { ok: false, error: NO_DB };
  const kind = String(input?.kind ?? "");
  const agent = await loadAgent(workspaceId, String(input?.agentId ?? ""));
  if (!agent || agent.removed || agent.paused) return { ok: false, error: ERROR_TEXT.pausedOrGone };
  if (!agent.capabilities.includes(kind)) return { ok: false, error: `This agent can't run ${capLabel(kind).toLowerCase()}.` };
  if (kind === "scrape") return enqueueScrape(workspaceId, accountId, agent, input);
  if (!isRunKind(kind)) return { ok: false, error: `${capLabel(kind)} isn't available from here yet.` };
  if (AI_KINDS.has(kind) && !isAIConfigured()) return { ok: false, error: AI_NOT_SET_UP };
  const leadIds = Array.isArray(input.leadIds) ? input.leadIds.map(String) : undefined;
  if (leadIds && leadIds.length > MAX_LEADS_PER_RUN) return { ok: false, error: LIMIT_TEXT.tooManyLeads };
  const instruction = String(input.instruction ?? "").trim();
  if (instruction.length > INSTRUCTION_MAX) return { ok: false, error: LIMIT_TEXT.instruction };
  const over = quotaError(kind, await jobsUsedToday(accountId, kind));
  if (over) return { ok: false, error: over };

  if (kind === "match" || kind === "proposal") {
    const [p] = await db.select({ n: sql<number>`count(*)::int` }).from(products).where(eq(products.userId, workspaceId));
    if (!p?.n) return { ok: false, error: "Your catalog is empty. Add products on the Products page first." };
  }

  const batchSize = batchOf(leadIds?.length || input.batchSize);
  const { agentIds } = await poolOf(workspaceId, agent.id, input.teamId);
  const picked = await pickLeads(workspaceId, kind, agentIds, leadIds, batchSize);
  if (picked.length === 0) {
    if (kind === "outreach" && leadIds?.length) return { ok: false, error: "This lead already has a draft. Open it in Emails." };
    return { ok: false, error: leadIds?.length ? "Those leads can't be used for this right now." : NOTHING_TO_DO[kind] };
  }

  const status = input.ask ? "needs_approval" : "queued";
  const [row] = await db
    .insert(jobs)
    .values({
      userId: workspaceId,
      agentId: agent.id,
      kind,
      status,
      params: {
        agent: { id: agent.id, name: agent.name, role: agent.role, goal: agent.goal, task: capLabel(kind) },
        ...(leadIds?.length ? { leadIds } : {}),
        batchSize,
        ...(input.teamId ? { teamId: input.teamId } : {}),
        ...(instruction ? { instruction } : {}),
        leadCount: picked.length,
        ...(input.extra ?? {}),
      },
    })
    .returning({ id: jobs.id });
  return { ok: true, jobId: row.id, status, leadCount: picked.length };
}

/** A lead search: AI and Firecrawl set up, a request under 500 characters, target 1–25, ≤ 20 a day. */
async function enqueueScrape(
  workspaceId: string,
  accountId: string,
  agent: NonNullable<Awaited<ReturnType<typeof loadAgent>>>,
  input: EnqueueInput,
): Promise<Result<{ jobId: string; status: string; leadCount: number }>> {
  if (!db) return { ok: false, error: NO_DB };
  if (!isAIConfigured() || !isSearchConfigured()) return { ok: false, error: ERROR_TEXT.searchNotSetUp };
  const instruction = String(input.instruction ?? "").trim();
  if (!instruction) return { ok: false, error: "Tell me what leads to look for." };
  if (instruction.length > INSTRUCTION_MAX) return { ok: false, error: LIMIT_TEXT.instruction };
  const over = quotaError("scrape", await jobsUsedToday(accountId, "scrape"));
  if (over) return { ok: false, error: over };
  const target = targetOf(input.target);
  const status = input.ask ? "needs_approval" : "queued";
  const [row] = await db
    .insert(jobs)
    .values({
      userId: workspaceId,
      agentId: agent.id,
      kind: "scrape",
      status,
      params: {
        agent: { id: agent.id, name: agent.name, role: agent.role, goal: agent.goal, task: capLabel("scrape") },
        instruction,
        target,
        ...(input.teamId ? { teamId: input.teamId } : {}),
        leadCount: target,
        ...(input.extra ?? {}),
      },
    })
    .returning({ id: jobs.id });
  return { ok: true, jobId: row.id, status, leadCount: target };
}

/** Fails running jobs that went past their time. They are never started again. Returns their ids. */
export async function reapStaleJobs(workspaceId?: string): Promise<string[]> {
  if (!db) return [];
  const now = Date.now();
  const rows = await db
    .update(jobs)
    .set({ status: "failed", error: ERROR_TEXT.timedOut, finishedAt: new Date() })
    .where(
      and(
        eq(jobs.status, "running"),
        workspaceId ? eq(jobs.userId, workspaceId) : undefined,
        sql`(
          (${jobs.kind} = 'scrape' AND ${jobs.startedAt} < ${new Date(now - STALE_SCRAPE_MS)})
          OR (${jobs.kind} <> 'scrape' AND ${jobs.startedAt} < ${new Date(now - STALE_RUN_MS)})
        )`,
      ),
    )
    .returning({ id: jobs.id });
  return rows.map((r) => r.id);
}

export type ClaimedJob = {
  id: string;
  userId: string;
  agentId: string;
  kind: RunKind;
  params: Record<string, unknown>;
  startedAt: Date;
};

/** Takes the oldest queued run (not a search), atomically. null when there is none. */
export async function claimJob(workspaceId?: string): Promise<ClaimedJob | null> {
  if (!db) return null;
  const kinds = sql.join(
    RUN_KINDS.map((k) => sql`${k}`),
    sql`, `,
  );
  const wsFilter = workspaceId ? sql`AND user_id = ${workspaceId}` : sql``;
  const res = await db.execute(sql`
    UPDATE jobs SET status = 'running', started_at = now()
    WHERE id = (
      SELECT id FROM jobs
      WHERE status = 'queued' AND kind IN (${kinds}) ${wsFilter}
      ORDER BY created_at ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    ) AND status = 'queued'
    RETURNING id, user_id, agent_id, kind, params, started_at
  `);
  const r = res.rows?.[0] as Record<string, unknown> | undefined;
  if (!r) return null;
  return {
    id: String(r.id),
    userId: String(r.user_id),
    agentId: String(r.agent_id),
    kind: String(r.kind) as RunKind,
    params: (r.params ?? {}) as Record<string, unknown>,
    startedAt: new Date(String(r.started_at)),
  };
}

/** Saves the live result while the job runs. Only writes while it is still running. */
export async function writeJobResult(jobId: string, result: Record<string, unknown>): Promise<void> {
  if (!db) return;
  await db.update(jobs).set({ result }).where(and(eq(jobs.id, jobId), eq(jobs.status, "running")));
}

export async function finishJob(jobId: string, result: Record<string, unknown>): Promise<void> {
  if (!db) return;
  await db
    .update(jobs)
    .set({ status: "done", result, finishedAt: new Date() })
    .where(and(eq(jobs.id, jobId), eq(jobs.status, "running")));
}

export async function failJob(jobId: string, error: string, result?: Record<string, unknown>): Promise<void> {
  if (!db) return;
  await db
    .update(jobs)
    .set({ status: "failed", error, finishedAt: new Date(), ...(result ? { result } : {}) })
    .where(and(eq(jobs.id, jobId), eq(jobs.status, "running")));
}

export type JobRow = {
  id: string;
  agentId: string;
  kind: string;
  status: string;
  params: Record<string, unknown>;
  result: Record<string, unknown> | null;
  error: string | null;
  createdAt: Date;
  finishedAt: Date | null;
};

const jobCols = {
  id: jobs.id,
  agentId: jobs.agentId,
  kind: jobs.kind,
  status: jobs.status,
  params: jobs.params,
  result: jobs.result,
  error: jobs.error,
  createdAt: jobs.createdAt,
  finishedAt: jobs.finishedAt,
};

/** An agent's latest jobs, newest first. */
export async function listAgentJobs(workspaceId: string, agentId: string, limit = 15): Promise<JobRow[]> {
  if (!db) return [];
  return db
    .select(jobCols)
    .from(jobs)
    .where(and(eq(jobs.userId, workspaceId), eq(jobs.agentId, agentId)))
    .orderBy(desc(jobs.createdAt))
    .limit(limit);
}

export async function getJob(workspaceId: string, jobId: string): Promise<JobRow | null> {
  if (!db || !/^[0-9a-f-]{36}$/i.test(jobId)) return null;
  const [row] = await db
    .select(jobCols)
    .from(jobs)
    .where(and(eq(jobs.userId, workspaceId), eq(jobs.id, jobId)))
    .limit(1);
  return row ?? null;
}

/** True while this workspace has queued work (so an open tab keeps running it). */
export async function hasQueuedRuns(workspaceId: string): Promise<boolean> {
  if (!db) return false;
  const [row] = await db
    .select({ id: jobs.id })
    .from(jobs)
    .where(and(eq(jobs.userId, workspaceId), eq(jobs.status, "queued"), inArray(jobs.kind, [...RUN_KINDS])))
    .limit(1);
  return Boolean(row);
}
