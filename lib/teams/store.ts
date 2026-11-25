import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { TEAM_TEMPLATES } from "@/lib/agentTypes";
import { teamKpis, type LiveJob } from "@/lib/agents/derive";
import { db } from "@/lib/db";
import { activity, agentStates, agents, jobs, leads, meetings, teamMembers, teams } from "@/lib/db/schema";
import { TEAM_ID_RE, TEAM_ICONS, iconBgOf, membersOfTeam } from "./membership";
import { EMPTY_TEAM_STATS_CLIENT, type TeamStatsView } from "./statsTypes";

export type NewTeamInput = { id: string; name: string; icon: string; template: string; members: string[]; goal: string };
export type TeamPatch = { name?: string; icon?: string; goal?: string };

type Result = { ok: true } | { ok: false; error: string };

const NO_DB = "The app's storage isn't connected.";
const NOT_FOUND = "This team was deleted or the link is wrong.";

const cleanName = (v: unknown) => String(v ?? "").trim().slice(0, 60);
const cleanGoal = (v: unknown) => String(v ?? "").trim().slice(0, 300);

/** Live (not deleted) agent ids in the workspace. */
async function liveAgentIds(workspaceId: string): Promise<Set<string>> {
  if (!db) return new Set();
  const [a, s] = await Promise.all([
    db.select({ id: agents.id }).from(agents).where(eq(agents.userId, workspaceId)),
    db
      .select({ id: agentStates.agentId })
      .from(agentStates)
      .where(and(eq(agentStates.userId, workspaceId), eq(agentStates.removed, true))),
  ]);
  const gone = new Set(s.map((r) => r.id));
  return new Set(a.map((r) => r.id).filter((id) => !gone.has(id)));
}

/** Keeps only ids of live agents in this workspace, once each, in order. */
async function cleanMembers(workspaceId: string, ids: unknown): Promise<string[]> {
  const live = await liveAgentIds(workspaceId);
  const list = Array.isArray(ids) ? ids.map(String) : [];
  return Array.from(new Set(list)).filter((id) => live.has(id));
}

async function findTeam(workspaceId: string, teamId: string) {
  if (!db) return null;
  const [row] = await db
    .select()
    .from(teams)
    .where(and(eq(teams.userId, workspaceId), eq(teams.id, teamId)))
    .limit(1);
  return row ?? null;
}

export async function insertTeam(workspaceId: string, input: NewTeamInput): Promise<Result> {
  if (!db) return { ok: false, error: NO_DB };
  const name = cleanName(input?.name);
  if (!name) return { ok: false, error: "A team name is required." };
  if (!TEAM_ID_RE.test(String(input?.id ?? ""))) return { ok: false, error: "That team id isn't valid." };
  const icon = iconBgOf(String(input?.icon)) ? String(input.icon) : TEAM_ICONS[0].icon;
  const template = TEAM_TEMPLATES.some((t) => t.id === input?.template) ? String(input.template) : "custom";
  const members = await cleanMembers(workspaceId, input?.members);

  await db.insert(teams).values({
    userId: workspaceId,
    id: input.id,
    name,
    icon,
    iconBg: iconBgOf(icon) ?? TEAM_ICONS[0].bg,
    description: "",
    goal: cleanGoal(input?.goal),
    members,
    template,
  });
  return { ok: true };
}

export async function updateTeam(workspaceId: string, teamId: string, patch: TeamPatch): Promise<Result> {
  if (!db) return { ok: false, error: NO_DB };
  if (!(await findTeam(workspaceId, teamId))) return { ok: false, error: NOT_FOUND };
  const set: Partial<typeof teams.$inferInsert> = {};
  if (patch?.name !== undefined) {
    const name = cleanName(patch.name);
    if (!name) return { ok: false, error: "A team name is required." };
    set.name = name;
  }
  if (patch?.icon !== undefined) {
    const bg = iconBgOf(String(patch.icon));
    if (!bg) return { ok: false, error: "Pick one of the icons." };
    set.icon = String(patch.icon);
    set.iconBg = bg;
  }
  if (patch?.goal !== undefined) set.goal = cleanGoal(patch.goal);
  if (Object.keys(set).length === 0) return { ok: true };
  await db
    .update(teams)
    .set(set)
    .where(and(eq(teams.userId, workspaceId), eq(teams.id, teamId)));
  return { ok: true };
}

/** Saves the full member list into `team_members` (it replaces `teams.members`). */
export async function setTeamMembers(workspaceId: string, teamId: string, ids: string[]): Promise<Result> {
  if (!db) return { ok: false, error: NO_DB };
  if (!(await findTeam(workspaceId, teamId))) return { ok: false, error: NOT_FOUND };
  const members = await cleanMembers(workspaceId, ids);
  await db
    .insert(teamMembers)
    .values({ userId: workspaceId, teamId, members })
    .onConflictDoUpdate({ target: [teamMembers.userId, teamMembers.teamId], set: { members } });
  return { ok: true };
}

/** Removes the `teams` and `team_members` rows. Chat messages are kept. */
export async function deleteTeam(workspaceId: string, teamId: string): Promise<Result> {
  if (!db) return { ok: false, error: NO_DB };
  if (!(await findTeam(workspaceId, teamId))) return { ok: false, error: NOT_FOUND };
  await db.delete(teamMembers).where(and(eq(teamMembers.userId, workspaceId), eq(teamMembers.teamId, teamId)));
  await db.delete(teams).where(and(eq(teams.userId, workspaceId), eq(teams.id, teamId)));
  return { ok: true };
}

/** Queued or running jobs, for the "working" status. */
export async function liveJobs(workspaceId: string, agentIds?: string[]): Promise<LiveJob[]> {
  if (!db) return [];
  if (agentIds && agentIds.length === 0) return [];
  const rows = await db
    .select({ agentId: jobs.agentId, kind: jobs.kind, status: jobs.status, params: jobs.params })
    .from(jobs)
    .where(
      and(
        eq(jobs.userId, workspaceId),
        inArray(jobs.status, ["queued", "running"]),
        agentIds ? inArray(jobs.agentId, agentIds) : undefined,
      ),
    );
  return rows.map((r) => ({
    agentId: r.agentId,
    kind: r.kind,
    status: r.status,
    leadCount: typeof r.params?.leadCount === "number" ? (r.params.leadCount as number) : undefined,
  }));
}

export type TeamStats = TeamStatsView;
export const EMPTY_TEAM_STATS: TeamStats = EMPTY_TEAM_STATS_CLIENT;
/** Numbers for one team page, from the members' accepted leads. */
export async function teamStats(workspaceId: string, teamId: string): Promise<TeamStats> {
  if (!db) return EMPTY_TEAM_STATS;
  const team = await findTeam(workspaceId, teamId);
  if (!team) return EMPTY_TEAM_STATS;
  const [over, gone] = await Promise.all([
    db
      .select({ teamId: teamMembers.teamId, members: teamMembers.members })
      .from(teamMembers)
      .where(and(eq(teamMembers.userId, workspaceId), eq(teamMembers.teamId, teamId))),
    db
      .select({ id: agentStates.agentId })
      .from(agentStates)
      .where(and(eq(agentStates.userId, workspaceId), eq(agentStates.removed, true))),
  ]);
  const members = membersOfTeam(team, over, gone.map((g) => g.id));
  if (members.length === 0) return EMPTY_TEAM_STATS;

  const inTeam = and(eq(leads.userId, workspaceId), inArray(leads.agentId, members), eq(leads.review, "accepted"));
  const [pool, [met], act, live] = await Promise.all([
    db
      .select({
        id: leads.id,
        name: leads.name,
        title: leads.title,
        company: leads.company,
        status: leads.status,
        score: leads.score,
        review: leads.review,
        agentId: leads.agentId,
      })
      .from(leads)
      .where(inTeam)
      .orderBy(desc(leads.score), desc(leads.createdAt)),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(meetings)
      .innerJoin(leads, eq(meetings.leadId, leads.id))
      .where(and(eq(meetings.userId, workspaceId), inTeam)),
    db
      .select({ id: activity.id, agentId: activity.agentId, text: activity.text, createdAt: activity.createdAt })
      .from(activity)
      .where(and(eq(activity.userId, workspaceId), inArray(activity.agentId, members)))
      .orderBy(desc(activity.createdAt))
      .limit(6),
    liveJobs(workspaceId, members),
  ]);

  const perAgent: Record<string, number> = {};
  for (const l of pool) perAgent[l.agentId] = (perAgent[l.agentId] ?? 0) + 1;

  return {
    kpis: teamKpis(pool, met?.n ?? 0),
    perAgent,
    leads: pool.slice(0, 12).map((l) => ({
      id: l.id,
      name: l.name,
      title: l.title,
      company: l.company,
      status: l.status,
      score: l.score,
      agentId: l.agentId,
    })),
    activity: act,
    jobs: live,
  };
}
