import { SEARCH_TARGET_DEFAULT, SEARCH_TARGET_MAX, SEARCH_TARGET_MIN } from "./limits";

/** How many leads a search looks for: 1–25, default 10. Pure. */
export function targetOf(raw: unknown): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n)) return SEARCH_TARGET_DEFAULT;
  return Math.max(SEARCH_TARGET_MIN, Math.min(SEARCH_TARGET_MAX, n));
}
