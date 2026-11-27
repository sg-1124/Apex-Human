import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { agentConfig, agentStates, agents, jobs, teamMembers, teams } from "@/lib/db/schema";
import { membersOfTeam } from "@/lib/teams/membership";
import type { ChatAgent, OtherAgent } from "./orchestrate";

export type TeamAgent = ChatAgent & { role: string; goal: string; settings: Record<string, Record<string, unknown>> };

export type TeamContext = {
  team: { id: string; name: string; goal: string; icon: string };
  members: TeamAgent[];
  others: OtherAgent[];
};

/** A team with its live members (with saved edits), and agents on the workspace's other teams. */
export async function loadTeamContext(workspaceId: string, teamId: string): Promise<TeamContext | null> {
  if (!db) return null;
  const [t, tm, st, ag, cf] = await Promise.all([
    db.select().from(teams).where(eq(teams.userId, workspaceId)).orderBy(asc(teams.createdAt)),
    db.select().from(teamMembers).where(eq(teamMembers.userId, workspaceId)),
    db.select().from(agentStates).where(eq(agentStates.userId, workspaceId)),
    db.select().from(agents).where(eq(agents.userId, workspaceId)).orderBy(asc(agents.createdAt)),
    db.select().from(agentConfig).where(eq(agentConfig.userId, workspaceId)),
  ]);
  const team = t.find((x) => x.id === teamId);
  if (!team) return null;
  const removed = st.filter((s) => s.removed).map((s) => s.agentId);
  const paused = new Set(st.filter((s) => s.paused).map((s) => s.agentId));
  const agentOf = (id: string): TeamAgent | null => {
    const a = ag.find((x) => x.id === id);
    if (!a) return null;
    const c = cf.find((x) => x.agentId === id);
    return {
      id: a.id,
      name: a.name,
      role: c?.role ?? a.role,
      goal: c?.goal ?? a.goal,
      capabilities: Array.isArray(a.capabilities) ? a.capabilities : [],
      settings: (c?.settings ?? {}) as TeamAgent["settings"],
      paused: paused.has(a.id),
    };
  };
  const members = membersOfTeam(team, tm, removed)
    .map(agentOf)
    .filter((a): a is TeamAgent => Boolean(a));
  const memberIds = new Set(members.map((m) => m.id));
  const others: OtherAgent[] = [];
  for (const other of t) {
    if (other.id === teamId) continue;
    for (const id of membersOfTeam(other, tm, removed)) {
      const a = agentOf(id);
      if (a && !memberIds.has(id) && !others.some((o) => o.id === id)) others.push({ ...a, teamId: other.id, teamName: other.name });
    }
  }
  return { team: { id: team.id, name: team.name, goal: team.goal, icon: team.icon }, members, others };
}

/** The agent's latest job (any status), for "any updates?". */
export async function latestJobOf(workspaceId: string, agentId: string) {
  if (!db) return null;
  const [j] = await db
    .select({ kind: jobs.kind, status: jobs.status, error: jobs.error, result: jobs.result, params: jobs.params })
    .from(jobs)
    .where(and(eq(jobs.userId, workspaceId), eq(jobs.agentId, agentId)))
    .orderBy(desc(jobs.createdAt))
    .limit(1);
  return j ?? null;
}

/** The latest job of any of these agents. */
export async function latestTeamJob(workspaceId: string, agentIds: string[]) {
  if (!db || agentIds.length === 0) return null;
  const [j] = await db
    .select({ agentId: jobs.agentId, kind: jobs.kind, status: jobs.status, error: jobs.error, result: jobs.result, params: jobs.params })
    .from(jobs)
    .where(and(eq(jobs.userId, workspaceId), inArray(jobs.agentId, agentIds)))
    .orderBy(desc(jobs.createdAt))
    .limit(1);
  return j ?? null;
}
