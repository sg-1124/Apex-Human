"use client";

import { useCallback } from "react";
import { agentType, firstSentence } from "@/lib/agentTypes";
import { useApp } from "@/lib/store";
import { AGENT_COLOR } from "@/lib/visuals";
import { removeAgent, saveAgent, saveAgentConfig, setAgentPaused } from "@/lib/workspace/actions";
import type { Agent, AgentConfig, AgentState } from "@/lib/workspace/types";
import type { ConfigPatch, NewAgentInput } from "./store";

const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

function upsertState(states: AgentState[], userId: string, agentId: string, patch: Partial<AgentState>): AgentState[] {
  const found = states.find((s) => s.agentId === agentId);
  if (found) return states.map((s) => (s.agentId === agentId ? { ...s, ...patch } : s));
  return [...states, { userId, agentId, removed: false, paused: false, ...patch }];
}

/** Agent changes: applied at once in the browser, saved on the server, undone if the save fails. */
export function useAgentOps() {
  const { user, persistOrRollback } = useApp();
  const ws = user?.workspaceId ?? "";

  const createAgent = useCallback(
    async (input: NewAgentInput, settings: Record<string, Record<string, unknown>> | null) => {
      const type = agentType(input.type);
      const local: Agent = {
        userId: ws,
        id: input.id,
        name: input.name.trim(),
        initials: initialsOf(input.name),
        role: type?.label ?? "Custom",
        color: AGENT_COLOR,
        status: "idle",
        task: "Ready for work",
        score: 0,
        goal: firstSentence(input.goal),
        char: input.char,
        type: input.type,
        capabilities: type?.id === "custom" ? input.capabilities : [...(type?.capabilities ?? [])],
        createdAt: new Date(),
      };
      const ok = await persistOrRollback(
        (d) => ({ ...d, agents: [...d.agents, local] }),
        () => saveAgent(input),
      );
      if (!ok) return false;
      if (settings && Object.keys(settings).length > 0) {
        await persistOrRollback(
          (d) => ({
            ...d,
            config: [
              ...d.config.filter((c) => c.agentId !== input.id),
              { userId: ws, agentId: input.id, role: null, goal: null, permissions: null, settings },
            ],
          }),
          () => saveAgentConfig(input.id, { settings }),
        );
      }
      return true;
    },
    [ws, persistOrRollback],
  );

  const saveConfig = useCallback(
    (agentId: string, patch: ConfigPatch) =>
      persistOrRollback(
        (d) => {
          const found = d.config.find((c) => c.agentId === agentId);
          const base: AgentConfig = found ?? { userId: ws, agentId, role: null, goal: null, permissions: null, settings: null };
          const next: AgentConfig = {
            ...base,
            ...(patch.role !== undefined ? { role: patch.role } : {}),
            ...(patch.goal !== undefined ? { goal: patch.goal === null ? null : firstSentence(patch.goal) } : {}),
            ...(patch.settings !== undefined ? { settings: patch.settings } : {}),
          };
          return { ...d, config: [...d.config.filter((c) => c.agentId !== agentId), next] };
        },
        () => saveAgentConfig(agentId, patch),
      ),
    [ws, persistOrRollback],
  );

  const setPaused = useCallback(
    (agentId: string, paused: boolean) =>
      persistOrRollback(
        (d) => ({ ...d, states: upsertState(d.states, ws, agentId, { paused }) }),
        () => setAgentPaused(agentId, paused),
      ),
    [ws, persistOrRollback],
  );

  const remove = useCallback(
    (agentId: string) =>
      persistOrRollback(
        (d) => ({ ...d, states: upsertState(d.states, ws, agentId, { removed: true }) }),
        () => removeAgent(agentId),
      ),
    [ws, persistOrRollback],
  );

  return { createAgent, saveConfig, setPaused, remove };
}
