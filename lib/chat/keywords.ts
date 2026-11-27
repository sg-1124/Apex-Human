/** What a chat message asks for, by keywords (used when the AI can't answer). Pure. */

export const INTENTS = [
  "scrape",
  "research",
  "outreach",
  "follow-up",
  "book-meeting",
  "qualify",
  "proposal",
  "enrich",
  "match",
  "assess",
  "status",
  "chat",
  "unknown",
] as const;
export type IntentKind = (typeof INTENTS)[number];

export type IntentParams = { industry: string; titles: string; geo: string; target: number | null };
export type Intent = { capability: IntentKind; params: IntentParams; summary: string };

export const EMPTY_PARAMS: IntentParams = { industry: "", titles: "", geo: "", target: null };

const STATUS_RE =
  /\b(any (updates?|news|progress)|status|what('?s| is| are) (happening|going on|you (doing|working on))|how('?s| is) it going|what did you (do|find)|where are we)\b/i;
const QUESTION_RE = /\?\s*$|^\s*(what|how|why|who|when|which|where|do|does|did|can|could|is|are|was|were|should|would|will)\b/i;
const SEARCH_START_RE = /^\s*(please\s+)?(find|search|look for|get me|source|prospect)\b/i;

/** In order: the first rule that matches wins. */
const RULES: [IntentKind, RegExp][] = [
  ["book-meeting", /\b(book|schedule|set up|arrange)\b.*\b(meetings?|calls?|demos?)\b|\bmeetings?\b/i],
  ["follow-up", /\bfollow[- ]?ups?\b/i],
  ["proposal", /\b(proposals?|quotes?|quotations?)\b/i],
  ["qualify", /\b(qualify|score|scoring|rank|prioriti[sz]e)\b/i],
  ["enrich", /\b(enrich|find (their |the )?(emails?|phone numbers?|contacts?))\b/i],
  ["match", /\b(match|matching|matchmak)/i],
  ["assess", /\b(assess|review|vet|screen)\b/i],
  ["research", /\b(research|look into|background)\b/i],
  ["outreach", /\b(draft|write|emails?|reach out|outreach|message them)\b/i],
  ["scrape", /\b(find|search|look for|get|source|prospect)\b.*\b(leads?|prospects?|people|companies|customers|clients|buyers|managers|owners|directors)\b/i],
];

/** A number of leads in the text, 1–25. */
export function targetIn(text: string): number | null {
  const m = String(text ?? "").match(/\b(\d{1,3})\b/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 ? Math.min(25, n) : null;
}

/** status → question → search start → the rules in order → unknown. */
export function keywordIntent(text: string): Intent {
  const t = String(text ?? "").replace(/@[\p{L}\p{N}_'-]+/gu, " ").trim();
  const make = (capability: IntentKind): Intent => ({
    capability,
    params: { ...EMPTY_PARAMS, target: capability === "scrape" ? targetIn(t) : null },
    summary: t.slice(0, 120),
  });
  if (!t) return make("unknown");
  if (STATUS_RE.test(t)) return make("status");
  if (QUESTION_RE.test(t)) return make("chat");
  if (SEARCH_START_RE.test(t)) return make("scrape");
  for (const [cap, re] of RULES) if (re.test(t)) return make(cap);
  return make("unknown");
}

export function isIntentKind(s: string): s is IntentKind {
  return (INTENTS as readonly string[]).includes(s);
}
