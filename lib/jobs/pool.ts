import "server-only";
import { and, asc, eq, inArray, isNull, notExists, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  agentConfig,
  agentStates,
  agents,
  leads,
  outreachDrafts,
  proposals,
  teamMembers,
  teams,
  type LeadResearch,
} from "@/lib/db/schema";
import { membersOfTeam, teamsOfAgent } from "@/lib/teams/membership";
import type { RunKind } from "./limits";

export type JobAgent = {
  id: string;
  name: string;
  role: string;
  goal: string;
  capabilities: string[];
  settings: Record<string, Record<string, unknown>>;
  paused: boolean;
  removed: boolean;
};

/** The agent with its saved edits, or null when it does not exist in this workspace. */
export async function loadAgent(workspaceId: string, agentId: string): Promise<JobAgent | null> {
  if (!db || !agentId) return null;
  const [[a], [c], [s]] = await Promise.all([
    db
      .select()
      .from(agents)
      .where(and(eq(agents.userId, workspaceId), eq(agents.id, agentId)))
      .limit(1),
    db
      .select()
      .from(agentConfig)
      .where(and(eq(agentConfig.userId, workspaceId), eq(agentConfig.agentId, agentId)))
      .limit(1),
    db
      .select()
      .from(agentStates)
      .where(and(eq(agentStates.userId, workspaceId), eq(agentStates.agentId, agentId)))
      .limit(1),
  ]);
  if (!a) return null;
  return {
    id: a.id,
    name: a.name,
    role: c?.role ?? a.role,
    goal: c?.goal ?? a.goal,
    capabilities: Array.isArray(a.capabilities) ? a.capabilities : [],
    settings: (c?.settings ?? {}) as JobAgent["settings"],
    paused: Boolean(s?.paused),
    removed: Boolean(s?.removed),
  };
}

/**
 * Whose leads a job works on. With a team: that team's members.
 * Without: the agent and everyone who shares a team with it. Also returns the team goal.
 */
export async function poolOf(
  workspaceId: string,
  agentId: string,
  teamId?: string | null,
): Promise<{ agentIds: string[]; teamGoal: string }> {
  if (!db) return { agentIds: [agentId], teamGoal: "" };
  const [t, tm, st] = await Promise.all([
    db.select().from(teams).where(eq(teams.userId, workspaceId)).orderBy(asc(teams.createdAt)),
    db.select().from(teamMembers).where(eq(teamMembers.userId, workspaceId)),
    db.select().from(agentStates).where(eq(agentStates.userId, workspaceId)),
  ]);
  const removed = st.filter((s) => s.removed).map((s) => s.agentId);
  const picked = teamId ? t.filter((x) => x.id === teamId) : teamsOfAgent(agentId, t, tm, removed);
  const ids = new Set<string>([agentId]);
  for (const team of picked) for (const id of membersOfTeam(team, tm, removed)) ids.add(id);
  return { agentIds: Array.from(ids), teamGoal: picked[0]?.goal ?? "" };
}

export type WorkLead = {
  id: string;
  agentId: string;
  name: string;
  title: string;
  company: string;
  email: string;
  status: string;
  score: number;
  review: string;
  profileUrl: string | null;
  platform: string | null;
  fitReason: string;
  research: LeadResearch | null;
};

const workCols = {
  id: leads.id,
  agentId: leads.agentId,
  name: leads.name,
  title: leads.title,
  company: leads.company,
  email: leads.email,
  status: leads.status,
  score: leads.score,
  review: leads.review,
  profileUrl: leads.profileUrl,
  platform: leads.platform,
  fitReason: leads.fitReason,
  research: leads.research,
};

const noLiveDraft = () =>
  notExists(
    db!
      .select({ one: sql`1` })
      .from(outreachDrafts)
      .where(and(eq(outreachDrafts.leadId, leads.id), eq(outreachDrafts.dismissed, false))),
  );
const noProposal = () =>
  notExists(db!.select({ one: sql`1` }).from(proposals).where(eq(proposals.leadId, leads.id)));

/** What each kind still needs to do, as a filter (docs/01-prd.md §7.2). */
function needsWork(kind: RunKind) {
  switch (kind) {
    case "assess":
      return eq(leads.review, "pending");
    case "research":
      return and(eq(leads.review, "accepted"), isNull(leads.research));
    case "qualify":
      return and(eq(leads.review, "accepted"), isNull(leads.qualifiedAt));
    case "match":
      return and(eq(leads.review, "accepted"), isNull(leads.matchedAt));
    case "outreach":
      return and(eq(leads.review, "accepted"), noLiveDraft());
    case "proposal":
      return and(eq(leads.review, "accepted"), noProposal());
  }
}

/** Picked lead ids are re-run even when done before; only the review state and live drafts/proposals still count. */
function stillAllowed(kind: RunKind) {
  switch (kind) {
    case "assess":
      return eq(leads.review, "pending");
    case "outreach":
      return and(eq(leads.review, "accepted"), noLiveDraft());
    case "proposal":
      return and(eq(leads.review, "accepted"), noProposal());
    default:
      return eq(leads.review, "accepted");
  }
}

/**
 * The leads a run works on: the given ids (any lead of this workspace the user picked),
 * or the oldest leads in the pool that still need this kind.
 */
export async function pickLeads(
  workspaceId: string,
  kind: RunKind,
  agentIds: string[],
  leadIds: string[] | undefined,
  limit: number,
): Promise<WorkLead[]> {
  if (!db || agentIds.length === 0) return [];
  const given = (leadIds ?? []).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (leadIds && leadIds.length > 0) {
    if (given.length === 0) return [];
    return db
      .select(workCols)
      .from(leads)
      .where(and(eq(leads.userId, workspaceId), inArray(leads.id, given), stillAllowed(kind)))
      .orderBy(asc(leads.createdAt))
      .limit(limit);
  }
  return db
    .select(workCols)
    .from(leads)
    .where(and(eq(leads.userId, workspaceId), inArray(leads.agentId, agentIds), needsWork(kind)))
    .orderBy(asc(leads.createdAt))
    .limit(limit);
}
