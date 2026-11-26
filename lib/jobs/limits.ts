/** Limits and fixed messages (docs/01-prd.md §7.8). Pure. */

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Per account, per rolling 24 hours, across every workspace of the account. */
export const RUNS_PER_DAY = 100;
export const SEARCHES_PER_DAY = 20;
export const MESSAGES_PER_DAY = 300;

export const MAX_LEADS_PER_RUN = 25;
export const POD_BATCH = 20;
export const DEFAULT_BATCH = 5;

export const SEARCH_TARGET_MIN = 1;
export const SEARCH_TARGET_MAX = 25;
export const SEARCH_TARGET_DEFAULT = 10;

export const INSTRUCTION_MAX = 500;
export const CHAT_MESSAGE_MAX = 2000;

export const LIMIT_TEXT = {
  runs: `You've reached today's limit of ${RUNS_PER_DAY} runs. Try again tomorrow.`,
  searches: `You've reached today's limit of ${SEARCHES_PER_DAY} lead searches. Try again tomorrow.`,
  messages: `You've reached today's limit of ${MESSAGES_PER_DAY} messages. Try again tomorrow.`,
  tooManyLeads: `Pick at most ${MAX_LEADS_PER_RUN} leads at a time.`,
  instruction: `Keep the search request under ${INSTRUCTION_MAX} characters.`,
  chatTooLong: `That message is too long. Keep it under ${CHAT_MESSAGE_MAX} characters.`,
} as const;

export const ERROR_TEXT = {
  searchFailed: "That search didn't complete. Please try again.",
  runFailed: "That run didn't complete. Please check the agent's page.",
  searchNotSetUp: "Lead search isn't set up on this server yet. Ask your admin to add the Firecrawl and Gemini API keys.",
  pausedOrGone: "This agent is paused or no longer exists.",
  timedOut: "Timed out: the run was stopped before it finished.",
} as const;

/** Job kinds that have a runner here (scrape has its own; book-meeting books on Proceed). */
export const RUN_KINDS = ["assess", "research", "qualify", "match", "outreach", "proposal"] as const;
export type RunKind = (typeof RUN_KINDS)[number];
export const JOB_KINDS = ["scrape", ...RUN_KINDS, "book-meeting"] as const;
/** Kinds that need the Gemini key. */
export const AI_KINDS = new Set<string>(["scrape", ...RUN_KINDS]);

export function isRunKind(k: string): k is RunKind {
  return (RUN_KINDS as readonly string[]).includes(k);
}

/** Which daily limit a job kind counts against. */
export function quotaOf(kind: string): "searches" | "runs" {
  return kind === "scrape" ? "searches" : "runs";
}

/** The refusal text when `used` jobs of this kind already ran in the last 24 h; null when one more is allowed. */
export function quotaError(kind: string, used: number): string | null {
  const q = quotaOf(kind);
  const cap = q === "searches" ? SEARCHES_PER_DAY : RUNS_PER_DAY;
  return used >= cap ? LIMIT_TEXT[q] : null;
}

/** How many leads one run picks: the given batch, else the default, never more than 25. */
export function batchOf(raw: unknown): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n) || n < 1) return DEFAULT_BATCH;
  return Math.min(MAX_LEADS_PER_RUN, n);
}
