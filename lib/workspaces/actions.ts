"use server";

import { count, eq } from "drizzle-orm";
import { getSession, setWorkspaceCookie } from "@/lib/auth/session";
import { AUTH_TEXT } from "@/lib/auth/messages";
import { db } from "@/lib/db";
import { workspaces } from "@/lib/db/schema";
import { listWorkspacesFor, ownsWorkspace, type WorkspaceRow } from "./scope";
import { MAX_WORKSPACES, checkWorkspaceName, isUuid } from "./uuid";

export async function listWorkspaces(): Promise<WorkspaceRow[]> {
  const s = await getSession();
  if (!s) return [];
  return listWorkspacesFor(s.accountId, s.userId);
}

export async function createWorkspace(rawName: string): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const s = await getSession();
  if (!s || !db) return { ok: false, error: AUTH_TEXT.unreachable };

  const { name, error } = checkWorkspaceName(rawName);
  if (error) return { ok: false, error };

  const [{ n }] = await db.select({ n: count() }).from(workspaces).where(eq(workspaces.ownerId, s.accountId));
  if (n >= MAX_WORKSPACES) return { ok: false, error: "You can have up to 10 workspaces." };

  const [row] = await db.insert(workspaces).values({ ownerId: s.accountId, name }).returning({ id: workspaces.id });
  setWorkspaceCookie(row.id);
  return { ok: true, id: row.id };
}

export async function switchWorkspace(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const s = await getSession();
  if (!s) return { ok: false, error: AUTH_TEXT.unreachable };
  if (!isUuid(id) || !(await ownsWorkspace(s.accountId, id))) {
    return { ok: false, error: "That workspace isn't available." };
  }
  setWorkspaceCookie(id);
  return { ok: true };
}
