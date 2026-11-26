/** Time limits for runs (docs/01-prd.md §7.5). Pure, except reapStaleJobs which lives in the store. */

export const RUN_MAX_DURATION_S = 300;
export const SCRAPE_MAX_DURATION_S = 60;
export const STALE_GRACE_MS = 60_000;

/** A running job older than this is failed (360 s for a run, 120 s for a search). */
export const STALE_RUN_MS = RUN_MAX_DURATION_S * 1000 + STALE_GRACE_MS;
export const STALE_SCRAPE_MS = SCRAPE_MAX_DURATION_S * 1000 + STALE_GRACE_MS;

/** Per-run budgets. */
export const CLAIM_BUDGET_MS = 120_000;
export const LEAD_BUDGET_MS = 180_000;
export const PER_LEAD_MS = 75_000;
/** Leads worked on at the same time in one run. */
export const LEADS_AT_ONCE = 3;

/** Products retrieved per lead. */
export const RETRIEVE_K = { outreach: 3, proposal: 5, match: 8 } as const;

export class DeadlineError extends Error {
  constructor(ms: number) {
    super(`deadline of ${ms} ms passed`);
    this.name = "DeadlineError";
  }
}

/** Resolves with the promise, or rejects with DeadlineError after `ms`. */
export function withDeadline<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new DeadlineError(ms)), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}
