import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { workspaces } from "@/lib/db/schema";

export type WorkspaceRow = { id: string; name: string; active: boolean };

/** The account's workspaces, oldest first, with the active one marked. */
export async function listWorkspacesFor(accountId: string, activeId: string): Promise<WorkspaceRow[]> {
  if (!db) return [];
  const rows = await db
    .select({ id: workspaces.id, name: workspaces.name })
    .from(workspaces)
    .where(eq(workspaces.ownerId, accountId))
    .orderBy(asc(workspaces.createdAt));
  return rows.map((r) => ({ ...r, active: r.id === activeId }));
}

export async function ownsWorkspace(accountId: string, workspaceId: string): Promise<boolean> {
  if (!db) return false;
  const [row] = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(and(eq(workspaces.id, workspaceId), eq(workspaces.ownerId, accountId)))
    .limit(1);
  return Boolean(row);
}

/** Every workspace id of the account. Daily limits count across all of them. */
export async function inAccountWorkspaces(accountId: string): Promise<string[]> {
  if (!db) return [];
  const rows = await db.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.ownerId, accountId));
  return rows.map((r) => r.id);
}
