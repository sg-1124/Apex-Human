"use server";

import { getSession } from "@/lib/auth/session";
import { loadNavCounts, loadWorkspaceData } from "./load";
import { EMPTY_WORKSPACE, type NavCounts, type WorkspaceData } from "./types";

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
