/** Pure parts of the lead search: plans, search strings, sources and prospect cleaning (docs/01-prd.md §7.3). */
import { cleanField, LEAD_FIELD_LIMITS } from "@/lib/ai/untrusted";
import { safeUrl } from "@/lib/url/safeUrl";

export type SearchMode = "fit" | "intent";
export type Platform = "linkedin" | "facebook" | "reddit";
export type SearchPlan = { mode: SearchMode; queries: string[]; roles: string[]; platform: Platform | null };
export type SearchSpec = { query: string; limit: number; tbs?: string };
export type Source = { url: string; title: string; description: string };
export type Prospect = {
  name: string;
  title: string;
  company: string;
  email: string;
  profileUrl: string;
  platform: string;
  fitReason: string;
};

export const MAX_SEARCHES = 6;
export const CORPUS_MAX = 40_000;
export const FIT_MAX = 300;

const PLATFORMS: Platform[] = ["linkedin", "facebook", "reddit"];

/** Which platform the user named, if any. */
export function namedPlatform(text: string): Platform | null {
  const t = String(text ?? "").toLowerCase();
  if (/linked\s?in/.test(t)) return "linkedin";
  if (/facebook|\bfb\b/.test(t)) return "facebook";
  if (/reddit/.test(t)) return "reddit";
  return null;
}

const ROLE_WORDS =
  /\b(manager|managers|director|directors|head|heads|chief|ceo|cfo|coo|cto|cio|vp|vice president|founder|founders|owner|owners|officer|officers|lead|leads|controller|controllers|partner|partners|president)\b/i;

/**
 * With no AI answer. A job role "at" a kind of company → fit mode on LinkedIn (role + place).
 * Anything else → intent mode, one query "<goal> looking to buy recommendations".
 */
export function fallbackPlan(instruction: string): SearchPlan {
  const goal =
    String(instruction ?? "")
      .split(".")[0]
      .replace(/^\s*(please\s+)?(find|look for|search for|get)\s+(me\s+)?(\d+\s+)?/i, "")
      .trim()
      .slice(0, 120) || "small business";
  const platform = namedPlatform(instruction);
  const at = goal.match(/^(.+?)\s+(?:at|in|from)\s+(.+)$/i);
  if (platform === "linkedin" || (at && ROLE_WORDS.test(at[1]))) {
    const role = at && ROLE_WORDS.test(at[1]) ? at[1].replace(/\bon linked\s?in\b/i, "").trim() : "";
    const rest = at ? at[2].replace(/\bon linked\s?in\b/i, "").trim() : goal;
    return { mode: "fit", queries: [rest], roles: role ? [role] : [], platform: "linkedin" };
  }
  return { mode: "intent", queries: [`${goal} looking to buy recommendations`], roles: [], platform };
}

/** Cleans what the planner returned. LinkedIn named → fit mode. Never more than 3 queries. */
export function cleanPlan(raw: Record<string, unknown> | null | undefined, instruction: string): SearchPlan {
  const named = namedPlatform(instruction);
  const rawPlatform = String(raw?.platform ?? "").toLowerCase();
  const platform: Platform | null = named ?? (PLATFORMS.includes(rawPlatform as Platform) ? (rawPlatform as Platform) : null);
  const list = (v: unknown, n: number) =>
    (Array.isArray(v) ? v : [])
      .map((x) => cleanField(x, 120).replace(/["]/g, ""))
      .filter(Boolean)
      .slice(0, n);
  const queries = list(raw?.queries, 3);
  if (queries.length === 0) return fallbackPlan(instruction);
  let mode: SearchMode = raw?.mode === "fit" ? "fit" : "intent";
  if (platform === "linkedin") mode = "fit";
  if (mode === "fit" && platform && platform !== "linkedin") mode = "intent";
  return { mode, queries, roles: list(raw?.roles, 3), platform };
}

/** Results per search: max(4, min(target, 8)). */
export function perSearchLimit(target: number): number {
  return Math.max(4, Math.min(Math.floor(target) || 10, 8));
}

/**
 * The web searches to run (at most 6).
 * fit: LinkedIn companies and people with a role. intent: Facebook and Reddit (or the one named), past month.
 */
export function buildSearches(plan: SearchPlan, target: number): SearchSpec[] {
  const limit = perSearchLimit(target);
  const out: SearchSpec[] = [];
  if (plan.mode === "fit") {
    const roles = plan.roles.length ? plan.roles : [""];
    plan.queries.forEach((q, i) => {
      const role = roles[i % roles.length];
      if (role) out.push({ query: `site:linkedin.com/in "${role}" ${q}`, limit });
      out.push({ query: `site:linkedin.com/company ${q}`, limit });
    });
  } else {
    const sites = plan.platform && plan.platform !== "linkedin" ? [plan.platform] : (["facebook", "reddit"] as const);
    for (const q of plan.queries) for (const s of sites) out.push({ query: `site:${s}.com ${q}`, limit, tbs: "qdr:m" });
  }
  const seen = new Set<string>();
  return out.filter((s) => !seen.has(s.query) && seen.add(s.query)).slice(0, MAX_SEARCHES);
}

/** http(s) sources only, once per URL (ignoring a trailing slash and the #part). */
export function dedupeSources(list: Source[]): Source[] {
  const seen = new Set<string>();
  const out: Source[] = [];
  for (const s of list) {
    const url = safeUrl(s?.url);
    if (!url) continue;
    const key = url.replace(/#.*$/, "").replace(/\/$/, "").toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ url, title: cleanField(s.title, 300), description: cleanField(s.description, 1000) });
  }
  return out;
}

export function platformOf(url: string): string {
  const host = (() => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  })();
  if (host.endsWith("linkedin.com")) return "LinkedIn";
  if (host.endsWith("facebook.com")) return "Facebook";
  if (host.endsWith("reddit.com")) return "Reddit";
  return host || "Web";
}

/** Employers that are not real employers for a LinkedIn person. */
export const PLATFORM_EMPLOYERS = [
  "shopify",
  "amazon",
  "etsy",
  "ebay",
  "upwork",
  "fiverr",
  "freelancer",
  "freelance",
  "self-employed",
  "self employed",
  "confidential",
  "stealth",
  "n/a",
  "none",
];

/** A LinkedIn person with no real employer (empty, freelance, self-employed, a marketplace…). */
export function lacksEmployer(p: { profileUrl: string; company: string }): boolean {
  if (!/linkedin\.com\/in\//i.test(p.profileUrl)) return false;
  const c = p.company.trim().toLowerCase();
  return !c || PLATFORM_EMPLOYERS.includes(c);
}

/**
 * Keeps prospects that have a name and a URL from the search results.
 * An email is kept only when it appears in the source text. Fit is one line.
 */
export function normalizeProspects(raw: unknown, sources: Source[], corpus: string): Prospect[] {
  const byUrl = new Map(sources.map((s) => [s.url.replace(/\/$/, "").toLowerCase(), s.url]));
  const text = corpus.toLowerCase();
  const out: Prospect[] = [];
  const seen = new Set<string>();
  for (const r of Array.isArray(raw) ? raw : []) {
    const o = (r ?? {}) as Record<string, unknown>;
    const url = byUrl.get(String(o.profileUrl ?? "").trim().replace(/\/$/, "").toLowerCase());
    const name = cleanField(o.name, LEAD_FIELD_LIMITS.name);
    if (!url || !name || seen.has(url)) continue;
    const email = cleanField(o.email, LEAD_FIELD_LIMITS.email).toLowerCase();
    const p: Prospect = {
      name,
      title: cleanField(o.title, LEAD_FIELD_LIMITS.title),
      company: cleanField(o.company, LEAD_FIELD_LIMITS.company),
      email: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && text.includes(email) ? email : "",
      profileUrl: url,
      platform: platformOf(url),
      fitReason: cleanField(o.fit, FIT_MAX),
    };
    if (lacksEmployer(p)) continue;
    seen.add(url);
    out.push(p);
  }
  return out;
}

/** The sources as numbered untrusted blocks, cut to 40 000 characters in all. */
export function buildCorpus(sources: Source[], fence: (s: string) => string): string {
  let out = "";
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i];
    const block = `[${i + 1}] URL: ${s.url}\n${fence(`Title: ${s.title}\nSnippet: ${s.description}`)}\n\n`;
    if (out.length + block.length > CORPUS_MAX) break;
    out += block;
  }
  return out;
}
