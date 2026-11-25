"use server";

import {
  agentStats,
  insertAgent,
  removeAgent as removeAgentRow,
  setAgentPaused as setAgentPausedRow,
  upsertAgentConfig,
  type AgentStats,
  type ConfigPatch,
  type NewAgentInput,
} from "@/lib/agents/store";
import { AUTH_TEXT } from "@/lib/auth/messages";
import { getSession } from "@/lib/auth/session";
import { loadNavCounts, loadWorkspaceData } from "./load";
import { EMPTY_WORKSPACE, type NavCounts, type WorkspaceData } from "./types";

type Result = { ok: true } | { ok: false; error: string };

export async function loadWorkspace(): Promise<WorkspaceData> {
  const s = await getSession();
  if (!s) return EMPTY_WORKSPACE;
  return loadWorkspaceData(s.userId);
}

export async function getNavCounts(): Promise<NavCounts> {
  const s = await getSession();
  if (!s) return { pendingLeads: 0, unsentDrafts: 0 };
  return loadNavCounts(s.userId);
}

export async function getAgentStats(): Promise<AgentStats> {
  const s = await getSession();
  if (!s) return {};
  return agentStats(s.userId);
}

export async function saveAgent(input: NewAgentInput): Promise<Result> {
  const s = await getSession();
  if (!s) return { ok: false, error: AUTH_TEXT.unreachable };
  return insertAgent(s.userId, input);
}

export async function saveAgentConfig(agentId: string, patch: ConfigPatch): Promise<Result> {
  const s = await getSession();
  if (!s) return { ok: false, error: AUTH_TEXT.unreachable };
  return upsertAgentConfig(s.userId, String(agentId), patch ?? {});
}

export async function setAgentPaused(agentId: string, paused: boolean): Promise<Result> {
  const s = await getSession();
  if (!s) return { ok: false, error: AUTH_TEXT.unreachable };
  return setAgentPausedRow(s.userId, String(agentId), Boolean(paused));
}

export async function removeAgent(agentId: string): Promise<Result> {
  const s = await getSession();
  if (!s) return { ok: false, error: AUTH_TEXT.unreachable };
  return removeAgentRow(s.userId, String(agentId));
}
