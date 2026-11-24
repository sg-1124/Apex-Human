/** Auth rate limits (docs/01-prd.md §7.8). Pure: no database here. */

export type AuthAction = "signin" | "signup" | "reset";
export type LimitRule = { max: number; windowMs: number };

const MIN = 60_000;
const HOUR = 60 * MIN;

export const AUTH_LIMITS: Record<AuthAction, { ip: LimitRule; email: LimitRule }> = {
  signin: { ip: { max: 20, windowMs: 15 * MIN }, email: { max: 5, windowMs: 15 * MIN } },
  signup: { ip: { max: 5, windowMs: HOUR }, email: { max: 5, windowMs: HOUR } },
  reset: { ip: { max: 5, windowMs: HOUR }, email: { max: 3, windowMs: HOUR } },
};

/** Whole minutes until a fixed window ends (at least 1). */
export function retryMinutes(windowStart: Date, windowMs: number, now: number): number {
  const left = windowStart.getTime() + windowMs - now;
  return Math.max(1, Math.ceil(left / MIN));
}

export function tooManyMessage(minutes: number): string {
  return `Too many attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}
