import "server-only";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { activity, leads } from "@/lib/db/schema";
import { EMPTY_WORKSPACE_STATS_CLIENT, type WorkspaceStatsView } from "@/lib/teams/statsTypes";
import { liveJobs } from "@/lib/teams/store";

export type WorkspaceStats = WorkspaceStatsView;
export const EMPTY_WORKSPACE_STATS: WorkspaceStats = EMPTY_WORKSPACE_STATS_CLIENT;

/** Dashboard numbers for one workspace. */
export async function getWorkspaceStats(workspaceId: string): Promise<WorkspaceStats> {
  if (!db) return EMPTY_WORKSPACE_STATS;
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const [month, accepted, live, act] = await Promise.all([
    db
      .select({ agentId: leads.agentId, n: sql<number>`count(*)::int` })
      .from(leads)
      .where(and(eq(leads.userId, workspaceId), gte(leads.updatedAt, monthStart)))
      .groupBy(leads.agentId),
    db
      .select({ agentId: leads.agentId, n: sql<number>`count(*)::int` })
      .from(leads)
      .where(and(eq(leads.userId, workspaceId), eq(leads.review, "accepted")))
      .groupBy(leads.agentId),
    liveJobs(workspaceId),
    db
      .select({ id: activity.id, agentId: activity.agentId, text: activity.text, createdAt: activity.createdAt })
      .from(activity)
      .where(eq(activity.userId, workspaceId))
      .orderBy(desc(activity.createdAt))
      .limit(20),
  ]);

  const toMap = (rows: { agentId: string; n: number }[]) => Object.fromEntries(rows.map((r) => [r.agentId, r.n]));
  return { monthLeads: toMap(month), acceptedLeads: toMap(accepted), jobs: live, activity: act };
}
