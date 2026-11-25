"use client";

import { useCallback, useMemo } from "react";
import { useApp } from "@/lib/store";
import { editTeam, removeTeam, saveTeam, saveTeamMembers } from "@/lib/workspace/actions";
import type { Team, WorkspaceData } from "@/lib/workspace/types";
import { TEAM_ICONS, iconBgOf, membersOfTeam } from "./membership";
import type { NewTeamInput, TeamPatch } from "./store";

/** Ids of deleted agents. */
export function removedIds(d: WorkspaceData): Set<string> {
  return new Set(d.states.filter((s) => s.removed).map((s) => s.agentId));
}

/** Member ids of every team, with overrides applied and deleted agents left out. */
export function useTeamMembersMap(): Record<string, string[]> {
  const { data } = useApp();
  return useMemo(() => {
    const gone = removedIds(data);
    return Object.fromEntries(data.teams.map((t) => [t.id, membersOfTeam(t, data.teamMembers, gone)]));
  }, [data]);
}

/** Team changes: applied at once in the browser, saved on the server, undone if the save fails. */
export function useTeamOps() {
  const { user, persistOrRollback, activeTeamId, setActiveTeamId } = useApp();
  const ws = user?.workspaceId ?? "";

  const createTeam = useCallback(
    (input: NewTeamInput) => {
      const local: Team = {
        userId: ws,
        id: input.id,
        name: input.name.trim(),
        icon: input.icon,
        iconBg: iconBgOf(input.icon) ?? TEAM_ICONS[0].bg,
        description: "",
        goal: input.goal.trim(),
        members: input.members,
        activity: [],
        meetings: 0,
        pipeline: "-",
        leads: 0,
        template: input.template,
        createdAt: new Date(),
      };
      return persistOrRollback(
        (d) => ({ ...d, teams: [...d.teams, local] }),
        () => saveTeam(input),
      );
    },
    [ws, persistOrRollback],
  );

  const updateTeam = useCallback(
    (teamId: string, patch: TeamPatch) =>
      persistOrRollback(
        (d) => ({
          ...d,
          teams: d.teams.map((t) =>
            t.id === teamId
              ? {
                  ...t,
                  ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
                  ...(patch.icon !== undefined ? { icon: patch.icon, iconBg: iconBgOf(patch.icon) ?? t.iconBg } : {}),
                  ...(patch.goal !== undefined ? { goal: patch.goal.trim() } : {}),
                }
              : t,
          ),
        }),
        () => editTeam(teamId, patch),
      ),
    [persistOrRollback],
  );

  /** Saves the full member list. */
  const setMembers = useCallback(
    (teamId: string, members: string[]) =>
      persistOrRollback(
        (d) => ({
          ...d,
          teamMembers: [...d.teamMembers.filter((m) => m.teamId !== teamId), { userId: ws, teamId, members }],
        }),
        () => saveTeamMembers(teamId, members),
      ),
    [ws, persistOrRollback],
  );

  const deleteTeam = useCallback(
    async (teamId: string) => {
      const ok = await persistOrRollback(
        (d) => ({
          ...d,
          teams: d.teams.filter((t) => t.id !== teamId),
          teamMembers: d.teamMembers.filter((m) => m.teamId !== teamId),
        }),
        () => removeTeam(teamId),
      );
      if (ok && activeTeamId === teamId) setActiveTeamId(null);
      return ok;
    },
    [persistOrRollback, activeTeamId, setActiveTeamId],
  );

  return { createTeam, updateTeam, setMembers, deleteTeam };
}
