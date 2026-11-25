"use client";

import { useEffect, useState } from "react";
import { getDashboardStats, getTeamStats } from "@/lib/workspace/actions";
import {
  EMPTY_TEAM_STATS_CLIENT,
  EMPTY_WORKSPACE_STATS_CLIENT,
  type TeamStatsView,
  type WorkspaceStatsView,
} from "./statsTypes";

/** One team's numbers. Zeros while loading or if the load fails. Reloads when `key` changes. */
export function useTeamStats(teamId: string, key: string): TeamStatsView {
  const [stats, setStats] = useState<TeamStatsView>(EMPTY_TEAM_STATS_CLIENT);
  useEffect(() => {
    let live = true;
    getTeamStats(teamId)
      .then((s) => live && setStats(s))
      .catch(() => live && setStats(EMPTY_TEAM_STATS_CLIENT));
    return () => {
      live = false;
    };
  }, [teamId, key]);
  return stats;
}

/** Dashboard numbers. Zeros while loading or if the load fails. */
export function useDashboardStats(): WorkspaceStatsView {
  const [stats, setStats] = useState<WorkspaceStatsView>(EMPTY_WORKSPACE_STATS_CLIENT);
  useEffect(() => {
    let live = true;
    getDashboardStats()
      .then((s) => live && setStats(s))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return stats;
}
