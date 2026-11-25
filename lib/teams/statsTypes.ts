/** Shapes of the team and dashboard numbers, safe to use in the browser. */
import type { LiveJob, TeamKpis } from "@/lib/agents/derive";

export type TeamLeadRow = { id: string; name: string; title: string; company: string; status: string; score: number; agentId: string };
export type ActivityRow = { id: string; agentId: string; text: string; createdAt: Date };

export type TeamStatsView = {
  kpis: TeamKpis;
  /** Accepted leads per member. */
  perAgent: Record<string, number>;
  /** The first 12 accepted leads, best score first. */
  leads: TeamLeadRow[];
  /** Latest 6 activity lines of the members. */
  activity: ActivityRow[];
  jobs: LiveJob[];
};

export const EMPTY_TEAM_STATS_CLIENT: TeamStatsView = {
  kpis: { meetings: 0, pipeline: 0, leads: 0, avgScore: null },
  perAgent: {},
  leads: [],
  activity: [],
  jobs: [],
};

export type WorkspaceStatsView = {
  /** Leads each agent worked on this month (created or changed since the 1st). */
  monthLeads: Record<string, number>;
  /** Accepted leads per agent (all time). */
  acceptedLeads: Record<string, number>;
  jobs: LiveJob[];
  /** Latest 20 activity lines, newest first. */
  activity: ActivityRow[];
};

export const EMPTY_WORKSPACE_STATS_CLIENT: WorkspaceStatsView = { monthLeads: {}, acceptedLeads: {}, jobs: [], activity: [] };
