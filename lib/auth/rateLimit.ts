import "server-only";
import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { authRateLimits } from "@/lib/db/schema";
import { AUTH_LIMITS, retryMinutes, tooManyMessage, type AuthAction, type LimitRule } from "./limits";

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** First x-forwarded-for hop, else x-real-ip. */
export function clientIp(): string {
  const h = headers();
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim() || "unknown";
  return h.get("x-real-ip")?.trim() || "unknown";
}

export function ipKey(action: AuthAction, ip: string) {
  return `${action}:ip:${ip}`;
}

export function emailKey(action: AuthAction, email: string) {
  return `${action}:email:${sha256(email)}`;
}

/**
 * Counts one attempt in a fixed window (atomic upsert).
 * Returns the minutes to wait when over the limit, else null.
 * Fails open: a database error never blocks sign-in.
 */
async function hit(key: string, rule: LimitRule): Promise<number | null> {
  if (!db) return null;
  try {
    const secs = Math.round(rule.windowMs / 1000);
    const res = await db.execute(sql`
      INSERT INTO auth_rate_limits (key, count, window_start)
      VALUES (${key}, 1, now())
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN auth_rate_limits.window_start <= now() - make_interval(secs => ${secs}::int)
                     THEN 1 ELSE auth_rate_limits.count + 1 END,
        window_start = CASE WHEN auth_rate_limits.window_start <= now() - make_interval(secs => ${secs}::int)
                     THEN now() ELSE auth_rate_limits.window_start END
      RETURNING count, window_start`);
    const row = res.rows[0] as { count: number | string; window_start: string | Date } | undefined;
    if (!row) return null;
    if (Number(row.count) <= rule.max) return null;
    return retryMinutes(new Date(row.window_start), rule.windowMs, Date.now());
  } catch (err) {
    console.error("[rateLimit] failing open:", err);
    return null;
  }
}

/** Checks the IP and (when given) the email limits. Returns the user-facing message, or null. */
export async function limitAuth(action: AuthAction, email?: string): Promise<string | null> {
  const rules = AUTH_LIMITS[action];
  const byIp = await hit(ipKey(action, clientIp()), rules.ip);
  if (byIp) return tooManyMessage(byIp);
  if (email) {
    const byEmail = await hit(emailKey(action, email), rules.email);
    if (byEmail) return tooManyMessage(byEmail);
  }
  return null;
}

export async function clearLimit(key: string): Promise<void> {
  if (!db) return;
  try {
    await db.delete(authRateLimits).where(eq(authRateLimits.key, key));
  } catch (err) {
    console.error("[rateLimit] clear failed:", err);
  }
}
