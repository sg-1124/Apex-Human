import "server-only";
import { aiJSON, isAIConfigured } from "@/lib/ai/gemini";
import { fenceUntrusted, UNTRUSTED_RULE } from "@/lib/ai/untrusted";
import {
  buildCorpus,
  cleanPlan,
  dedupeSources,
  fallbackPlan,
  normalizeProspects,
  type Prospect,
  type SearchPlan,
  type SearchSpec,
  type Source,
} from "./plan";
import { AGENCY_RULE, BUYER_DIRECTION_RULE, EMAIL_RULE, EXCLUDE_RULE, JOB_AD_RULE } from "./rules";

const FIRECRAWL_URL = "https://api.firecrawl.dev/v2/search";
const SEARCH_TIMEOUT_MS = 15_000;

const firecrawlKey = () => process.env.FIRECRAWL_API_KEY?.trim() ?? "";

/** Lead search needs both the Firecrawl key and the Gemini key. */
export function isSearchConfigured(): boolean {
  return firecrawlKey().length > 0 && isAIConfigured();
}

const PLAN_SCHEMA = {
  type: "OBJECT",
  properties: {
    mode: { type: "STRING", enum: ["fit", "intent"] },
    queries: { type: "ARRAY", items: { type: "STRING" } },
    roles: { type: "ARRAY", items: { type: "STRING" } },
    platform: { type: "STRING", enum: ["linkedin", "facebook", "reddit", "none"] },
  },
  required: ["mode", "queries", "roles", "platform"],
};

/** Turns the request into a search plan. Falls back to a simple intent search with no AI or on an error. */
export async function planSearch(instruction: string): Promise<SearchPlan> {
  if (!isAIConfigured()) return fallbackPlan(instruction);
  const system = [
    "You plan a web search for sales leads. Pick a mode:",
    '- "fit": the request describes a company type or a job role (for example "HR managers at hospitals in Manila"), or names LinkedIn. Queries describe the companies, with the place. roles: 1-3 job titles to look for.',
    '- "intent": the request is about people who need something now (for example "people looking for a virtual assistant in Texas"). Queries are short phrases in the buyer\'s own voice, like a post asking for help or recommendations, with the place.',
    "Write exactly 3 short search queries (under 8 words each), no site: operators, no quotes.",
    'platform: "linkedin", "facebook" or "reddit" only if the request names it, else "none".',
    "Expand common abbreviations in the queries where it helps (for example GCC = global capability center, F&A = finance and accounting).",
    UNTRUSTED_RULE,
  ].join("\n");
  try {
    const out = await aiJSON<Record<string, unknown>>(`The request:\n${fenceUntrusted(instruction)}`, PLAN_SCHEMA, {
      system,
      temperature: 0.15,
      maxTokens: 400,
    });
    return cleanPlan(out, instruction);
  } catch {
    return fallbackPlan(instruction);
  }
}

type FirecrawlHit = { url?: string; title?: string; description?: string };

/** One Firecrawl search. Reads only the result title, description and URL; never opens the pages. */
export async function firecrawlSearch(spec: SearchSpec): Promise<Source[]> {
  const res = await fetch(FIRECRAWL_URL, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${firecrawlKey()}` },
    body: JSON.stringify({ query: spec.query, limit: spec.limit, ...(spec.tbs ? { tbs: spec.tbs } : {}) }),
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`firecrawl HTTP ${res.status} ${text.slice(0, 300)}`);
  }
  const json = (await res.json()) as { data?: { web?: FirecrawlHit[] } | FirecrawlHit[] };
  const list = Array.isArray(json.data) ? json.data : (json.data?.web ?? []);
  return list.map((h) => ({ url: String(h.url ?? ""), title: String(h.title ?? ""), description: String(h.description ?? "") }));
}

/** Runs every search at once. Failed searches are counted; the rest are merged without repeats. */
export async function runSearches(specs: SearchSpec[]): Promise<{ sources: Source[]; failed: number; errors: string[] }> {
  const settled = await Promise.allSettled(specs.map(firecrawlSearch));
  const all: Source[] = [];
  const errors: string[] = [];
  for (const s of settled) {
    if (s.status === "fulfilled") all.push(...s.value);
    else errors.push(s.reason instanceof Error ? s.reason.message : String(s.reason));
  }
  return { sources: dedupeSources(all), failed: errors.length, errors };
}

const EXTRACT_SCHEMA = {
  type: "OBJECT",
  properties: {
    leads: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          title: { type: "STRING" },
          company: { type: "STRING" },
          email: { type: "STRING" },
          profileUrl: { type: "STRING" },
          fit: { type: "STRING" },
        },
        required: ["name", "title", "company", "email", "profileUrl", "fit"],
      },
    },
  },
  required: ["leads"],
};

/** Picks up to target + 5 leads from the sources, each with a one-line fit reason. */
export async function extractProspects(
  instruction: string,
  plan: SearchPlan,
  sources: Source[],
  target: number,
): Promise<Prospect[]> {
  if (sources.length === 0) return [];
  const corpus = buildCorpus(sources, fenceUntrusted);
  const system = [
    "You pick sales leads out of web search results. Each result has a number, a URL and an untrusted title and snippet.",
    plan.mode === "fit"
      ? "These are LinkedIn results. Pick real people (or companies) who match the request. A person needs a real employer: skip Self-employed, Freelance, Confidential, or marketplaces like Shopify, Amazon or Etsy."
      : "These are posts from the past month. Pick people or businesses who are asking for, or clearly need, what the user sells right now.",
    BUYER_DIRECTION_RULE,
    JOB_AD_RULE,
    AGENCY_RULE,
    EXCLUDE_RULE,
    EMAIL_RULE,
    "name: the person's name (or the business name when no person is named). profileUrl: copy the result's URL exactly. company and title: from the text, or empty.",
    "fit: one plain line under 20 words on why this lead fits the request.",
    `Return at most ${target + 5} leads, best first. Return an empty list if none fit.`,
    UNTRUSTED_RULE,
  ].join("\n");
  const out = await aiJSON<{ leads?: unknown }>(`The request:\n${fenceUntrusted(instruction)}\n\nThe results:\n${corpus}`, EXTRACT_SCHEMA, {
    system,
    temperature: 0.3,
    maxTokens: 4000,
  });
  return normalizeProspects(out?.leads, sources, corpus);
}
