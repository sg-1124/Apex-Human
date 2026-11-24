"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { passwordResetTokens, users, workspaces } from "@/lib/db/schema";
import { isValidEmail, normalizeEmail } from "@/lib/landing/email";
import { checkWorkspaceName } from "@/lib/workspaces/uuid";
import { AUTH_TEXT, type ActionResult } from "./messages";
import { clearLimit, emailKey, limitAuth, sha256 } from "./rateLimit";
import { clearAuthCookies, getSession, revokeSessions, startSession } from "./session";

const BCRYPT_COST = 10;
const MAX_PASSWORD = 200;
const MAX_NAME = 120;

// Compared against when the email has no account, so a miss takes as long as a wrong password.
let dummyHash: string | null = null;
async function getDummyHash() {
  dummyHash ??= await bcrypt.hash("no-account-placeholder", BCRYPT_COST);
  return dummyHash;
}

/** The first workspace has the account's id. Re-created here if it is ever missing. */
async function ensureFirstWorkspace(userId: string, name: string) {
  if (!db) return;
  await db.insert(workspaces).values({ id: userId, ownerId: userId, name }).onConflictDoNothing();
}

export async function signUp(input: { name: string; email: string; password: string }): Promise<ActionResult> {
  const name = String(input?.name ?? "").trim().slice(0, MAX_NAME);
  const email = normalizeEmail(String(input?.email ?? ""));
  const password = String(input?.password ?? "");

  if (!name) return { ok: false, error: AUTH_TEXT.noName };
  if (!isValidEmail(email)) return { ok: false, error: AUTH_TEXT.badEmail };
  if (password.length < 8) return { ok: false, error: AUTH_TEXT.shortPassword };
  if (password.length > MAX_PASSWORD) return { ok: false, error: AUTH_TEXT.longPassword };
  if (!db) return { ok: false, error: AUTH_TEXT.noDb };

  const limited = await limitAuth("signup", email);
  if (limited) return { ok: false, error: limited };

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  // No lookup first: ON CONFLICT DO NOTHING never reveals whether an email is registered.
  const [user] = await db
    .insert(users)
    .values({ name, email, passwordHash })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id, sessionVersion: users.sessionVersion, workspaceName: users.workspaceName });
  if (!user) return { ok: false, error: AUTH_TEXT.refused };

  await ensureFirstWorkspace(user.id, user.workspaceName);
  await startSession({ userId: user.id, email, name, sessionVersion: user.sessionVersion });
  return { ok: true };
}

export async function signIn(input: { email: string; password: string }): Promise<ActionResult> {
  const email = normalizeEmail(String(input?.email ?? ""));
  const password = String(input?.password ?? "");
  if (!db) return { ok: false, error: AUTH_TEXT.noDb };

  // Rate-limit BEFORE the lookup.
  const limited = await limitAuth("signin", email || undefined);
  if (limited) return { ok: false, error: limited };

  if (!isValidEmail(email) || !password || password.length > MAX_PASSWORD) {
    return { ok: false, error: AUTH_TEXT.badLogin };
  }

  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      hash: users.passwordHash,
      sessionVersion: users.sessionVersion,
      workspaceName: users.workspaceName,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  const ok = await bcrypt.compare(password, user?.hash ?? (await getDummyHash()));
  if (!user || !ok) return { ok: false, error: AUTH_TEXT.badLogin };

  await clearLimit(emailKey("signin", email));
  await ensureFirstWorkspace(user.id, user.workspaceName);
  // startSession also deletes the `ws` cookie, so sign-in always lands in the first workspace.
  await startSession({ userId: user.id, email, name: user.name, sessionVersion: user.sessionVersion });
  return { ok: true };
}

/** Logs out everywhere: bumps session_version, then clears the cookies. */
export async function signOut(): Promise<ActionResult> {
  try {
    const s = await getSession();
    if (s) await revokeSessions(s.accountId);
  } finally {
    clearAuthCookies();
  }
  return { ok: true };
}

/** Self-serve reset is off: this validates and rate-limits only. It writes nothing and sends nothing. */
export async function requestPasswordReset(input: { email: string }): Promise<ActionResult> {
  const email = normalizeEmail(String(input?.email ?? ""));
  if (!isValidEmail(email)) return { ok: false, error: AUTH_TEXT.badEmail };
  const limited = await limitAuth("reset", email);
  if (limited) return { ok: false, error: limited };
  return { ok: true };
}

async function findToken(token: string) {
  if (!db || !token) return null;
  const [row] = await db
    .select({ userId: passwordResetTokens.userId, expiresAt: passwordResetTokens.expiresAt })
    .from(passwordResetTokens)
    .where(eq(passwordResetTokens.token, sha256(token)))
    .limit(1);
  if (!row || row.expiresAt.getTime() <= Date.now()) return null;
  return row;
}

export async function validateResetToken(token: string): Promise<{ valid: boolean }> {
  return { valid: (await findToken(String(token ?? ""))) !== null };
}

export async function resetPassword(input: { token: string; password: string }): Promise<ActionResult> {
  const password = String(input?.password ?? "");
  if (password.length < 8) return { ok: false, error: AUTH_TEXT.shortPassword };
  if (password.length > MAX_PASSWORD) return { ok: false, error: AUTH_TEXT.longPassword };
  if (!db) return { ok: false, error: AUTH_TEXT.noDb };

  const row = await findToken(String(input?.token ?? ""));
  if (!row) return { ok: false, error: AUTH_TEXT.resetInvalid };

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const [user] = await db.select({ v: users.sessionVersion }).from(users).where(eq(users.id, row.userId)).limit(1);
  // One batch = one transaction on the Neon HTTP driver.
  await db.batch([
    db
      .update(users)
      .set({ passwordHash, sessionVersion: (user?.v ?? 0) + 1 })
      .where(eq(users.id, row.userId)),
    db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, row.userId)),
  ]);
  return { ok: true };
}

export type CurrentUser = {
  accountId: string;
  workspaceId: string;
  email: string;
  name: string;
  workspaceName: string;
};

function isDynamicUsage(err: unknown) {
  return typeof err === "object" && err !== null && (err as { digest?: string }).digest === "DYNAMIC_SERVER_USAGE";
}

/** The signed-in user and active workspace, or null. Never throws (except Next's dynamic-usage signal). */
export async function currentUser(): Promise<CurrentUser | null> {
  try {
    const s = await getSession();
    if (!s || !db) return null;
    const [w] = await db.select({ name: workspaces.name }).from(workspaces).where(eq(workspaces.id, s.userId)).limit(1);
    return {
      accountId: s.accountId,
      workspaceId: s.userId,
      email: s.email,
      name: s.name,
      workspaceName: w?.name ?? "My Workspace",
    };
  } catch (err) {
    if (isDynamicUsage(err)) throw err;
    console.error("[currentUser]", err);
    return null;
  }
}

/** Settings page: renames the active workspace and/or the user. */
export async function updateSettings(input: { workspaceName?: string; name?: string }): Promise<ActionResult> {
  const s = await getSession();
  if (!s || !db) return { ok: false, error: AUTH_TEXT.unreachable };

  if (input.workspaceName !== undefined) {
    const { name, error } = checkWorkspaceName(input.workspaceName);
    if (error) return { ok: false, error };
    await db.update(workspaces).set({ name }).where(eq(workspaces.id, s.userId));
  }
  if (input.name !== undefined) {
    const name = String(input.name).trim().slice(0, MAX_NAME);
    if (!name) return { ok: false, error: AUTH_TEXT.noName };
    await db.update(users).set({ name }).where(eq(users.id, s.accountId));
  }
  return { ok: true };
}
