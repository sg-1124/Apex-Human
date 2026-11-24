import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { users, workspaces } from "@/lib/db/schema";
import { isUuid } from "@/lib/workspaces/uuid";
import { SESSION_COOKIE, SESSION_MAX_AGE_S, WS_COOKIE, signSession, verifySession, type SessionPayload } from "./jwt";

export type Session = {
  /** The ACTIVE WORKSPACE id. Every data query filters on this. */
  userId: string;
  /** The account (users.id). */
  accountId: string;
  email: string;
  name: string;
};

const cookieBase = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_MAX_AGE_S,
});

/**
 * Reads the session cookie, checks the token's sessionVersion against the database,
 * and picks the active workspace (the `ws` cookie only if this account owns it).
 */
export async function getSession(): Promise<Session | null> {
  const jar = cookies();
  const payload = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!payload || !db) return null;

  const [user] = await db
    .select({ version: users.sessionVersion, email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, payload.userId))
    .limit(1);
  if (!user || user.version !== payload.sessionVersion) return null;

  let active = payload.userId;
  const wsId = jar.get(WS_COOKIE)?.value;
  if (wsId && wsId !== payload.userId && isUuid(wsId)) {
    const [owned] = await db
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(and(eq(workspaces.id, wsId), eq(workspaces.ownerId, payload.userId)))
      .limit(1);
    if (owned) active = owned.id;
  }

  return { userId: active, accountId: payload.userId, email: user.email, name: user.name };
}

export async function startSession(p: SessionPayload): Promise<void> {
  const token = await signSession(p);
  const jar = cookies();
  jar.set(SESSION_COOKIE, token, cookieBase());
  jar.delete(WS_COOKIE);
}

export function clearAuthCookies(): void {
  const jar = cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(WS_COOKIE);
}

export function setWorkspaceCookie(workspaceId: string): void {
  cookies().set(WS_COOKIE, workspaceId, cookieBase());
}

/** Adds 1 to session_version, which makes every older session token stop working. */
export async function revokeSessions(accountId: string): Promise<void> {
  if (!db) return;
  await db
    .update(users)
    .set({ sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, accountId));
}
