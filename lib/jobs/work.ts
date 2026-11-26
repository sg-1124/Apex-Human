import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { leads, outreachDrafts, proposals, type LeadResearch } from "@/lib/db/schema";
import { poolOf } from "./pool";
import { listAgentJobs, type JobRow } from "./store";

export type AgentWorkLead = {
  id: string;
  name: string;
  company: string;
  title: string;
  score: number;
  status: string;
  fitReason: string;
  research: LeadResearch | null;
  qualified: boolean;
};

export type AgentDraft = {
  id: string;
  leadId: string;
  leadName: string;
  company: string;
  email: string;
  profileUrl: string | null;
  platform: string | null;
  subject: string;
  body: string;
  rationale: string;
  status: string;
  createdAt: Date;
};

export type AgentProposal = {
  id: string;
  leadName: string;
  company: string;
  email: string;
  title: string;
  body: string;
  products: string[];
  status: string;
};

export type AgentWork = {
  leads: AgentWorkLead[];
  drafts: AgentDraft[];
  proposals: AgentProposal[];
  jobs: JobRow[];
};

export const EMPTY_AGENT_WORK: AgentWork = { leads: [], drafts: [], proposals: [], jobs: [] };

/** Everything the agent page shows: the team's book, this agent's drafts and proposals, and its tasks. */
export async function agentWork(workspaceId: string, agentId: string): Promise<AgentWork> {
  if (!db) return EMPTY_AGENT_WORK;
  const { agentIds } = await poolOf(workspaceId, agentId);
  const [l, d, p, j] = await Promise.all([
    db
      .select({
        id: leads.id,
        name: leads.name,
        company: leads.company,
        title: leads.title,
        score: leads.score,
        status: leads.status,
        fitReason: leads.fitReason,
        research: leads.research,
        qualifiedAt: leads.qualifiedAt,
      })
      .from(leads)
      .where(and(eq(leads.userId, workspaceId), inArray(leads.agentId, agentIds), eq(leads.review, "accepted")))
      .orderBy(desc(leads.score), desc(leads.createdAt))
      .limit(50),
    db
      .select({
        id: outreachDrafts.id,
        leadId: outreachDrafts.leadId,
        leadName: leads.name,
        company: leads.company,
        email: leads.email,
        profileUrl: leads.profileUrl,
        platform: leads.platform,
        subject: outreachDrafts.subject,
        body: outreachDrafts.body,
        rationale: outreachDrafts.rationale,
        status: outreachDrafts.status,
        createdAt: outreachDrafts.createdAt,
      })
      .from(outreachDrafts)
      .innerJoin(leads, eq(outreachDrafts.leadId, leads.id))
      .where(
        and(eq(outreachDrafts.userId, workspaceId), eq(outreachDrafts.agentId, agentId), eq(outreachDrafts.dismissed, false)),
      )
      .orderBy(desc(outreachDrafts.createdAt))
      .limit(30),
    db
      .select({
        id: proposals.id,
        leadName: leads.name,
        company: leads.company,
        email: leads.email,
        title: proposals.title,
        body: proposals.body,
        products: proposals.products,
        status: proposals.status,
      })
      .from(proposals)
      .innerJoin(leads, eq(proposals.leadId, leads.id))
      .where(and(eq(proposals.userId, workspaceId), eq(proposals.agentId, agentId)))
      .orderBy(desc(proposals.createdAt))
      .limit(30),
    listAgentJobs(workspaceId, agentId),
  ]);
  return {
    leads: l.map(({ qualifiedAt, ...rest }) => ({ ...rest, qualified: Boolean(qualifiedAt) })),
    drafts: d,
    proposals: p,
    jobs: j,
  };
}

/** Marks a proposal as sent (the user sent it themselves). */
export async function markProposalSent(workspaceId: string, proposalId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!db) return { ok: false, error: "The app's storage isn't connected." };
  if (!/^[0-9a-f-]{36}$/i.test(proposalId)) return { ok: false, error: "This proposal was deleted. Refresh the page." };
  const rows = await db
    .update(proposals)
    .set({ status: "sent", sentAt: new Date() })
    .where(and(eq(proposals.userId, workspaceId), eq(proposals.id, proposalId)))
    .returning({ id: proposals.id });
  return rows.length ? { ok: true } : { ok: false, error: "This proposal was deleted. Refresh the page." };
}
