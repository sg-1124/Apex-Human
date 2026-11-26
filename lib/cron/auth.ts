import "server-only";
import { timingSafeEqual } from "node:crypto";

/** True only when CRON_SECRET is set and the request has "Authorization: Bearer <CRON_SECRET>". */
export function isCronRequest(authHeader: string | null): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const got = Buffer.from(String(authHeader ?? ""));
  if (got.length !== expected.length) return false;
  return timingSafeEqual(got, expected);
}
