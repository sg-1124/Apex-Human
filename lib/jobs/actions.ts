"use server";

import { AUTH_TEXT } from "@/lib/auth/messages";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { agentStates, agents, leads } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import type { Step } from "@/lib/scrape/steps";
import * as store from "./store";
import { EMPTY_AGENT_WORK, agentWork, markProposalSent, type AgentWork } from "./work";

const signedOut = { ok: false as const, error: AUTH_TEXT.unreachable };

/** Starts a run for an agent (the agent page buttons). The client then calls POST /api/jobs/run. */
export async function enqueueJob(input: store.EnqueueInput) {
  const s = await getSession();
  if (!s) return signedOut;
  return store.enqueueJob(s.userId, s.accountId, { ...input, ask: false });
}

/**
 * Drafts an email for one lead. The lead's own agent writes it if it can;
 * else the first live agent in the workspace that drafts emails.
 */
export async function enqueueOutreachJob(leadId: string) {
  const s = await getSession();
  if (!s) return signedOut;
  if (!db) return { ok: false as const, error: "The app's storage isn't connected." };
  const [lead] = await db
    .select({ agentId: leads.agentId })
    .from(leads)
    .where(and(eq(leads.userId, s.userId), eq(leads.id, String(leadId))))
    .limit(1);
  if (!lead) return { ok: false as const, error: "This lead was deleted or the link is wrong." };
  const [all, states] = await Promise.all([
    db.select({ id: agents.id, caps: agents.capabilities }).from(agents).where(eq(agents.userId, s.userId)),
    db.select().from(agentStates).where(eq(agentStates.userId, s.userId)),
  ]);
  const off = new Set(states.filter((x) => x.removed || x.paused).map((x) => x.agentId));
  const writers = all.filter((a) => !off.has(a.id) && (a.caps ?? []).includes("outreach"));
  const writer = writers.find((a) => a.id === lead.agentId) ?? writers[0];
  if (!writer) {
    return { ok: false as const, error: "No agent can draft emails yet. Create an agent with Email drafting, and I will send requests to it." };
  }
  return store.enqueueJob(s.userId, s.accountId, { agentId: writer.id, kind: "outreach", leadIds: [String(leadId)] });
}

export async function getAgentWork(agentId: string): Promise<AgentWork> {
  const s = await getSession();
  if (!s) return EMPTY_AGENT_WORK;
  return agentWork(s.userId, String(agentId));
}

export async function getJobStatus(jobId: string) {
  const s = await getSession();
  if (!s) return null;
  return store.getJob(s.userId, String(jobId));
}

export type ScrapeProgress = {
  status: string;
  steps: Step[];
  leadsFound: number;
  summary: string;
  /** Only the fixed text stored on the job, never a raw server error. */
  error: string | null;
};

/** The live timeline of one job (a lead search, or any other step). */
export async function getScrapeProgress(jobId: string): Promise<ScrapeProgress | null> {
  const s = await getSession();
  if (!s) return null;
  const job = await store.getJob(s.userId, String(jobId));
  if (!job) return null;
  const r = job.result ?? {};
  return {
    status: job.status,
    steps: Array.isArray(r.steps) ? (r.steps as Step[]) : [],
    leadsFound: typeof r.leadsFound === "number" ? r.leadsFound : 0,
    summary: typeof r.summary === "string" ? r.summary : "",
    error: job.status === "failed" ? job.error || "That search didn't complete. Please try again." : null,
  };
}

export async function sendProposal(proposalId: string) {
  const s = await getSession();
  if (!s) return signedOut;
  return markProposalSent(s.userId, String(proposalId));
}
