import "server-only";
import { aiJSON, gateModel, isAIConfigured } from "@/lib/ai/gemini";
import { fenceUntrusted, UNTRUSTED_RULE } from "@/lib/ai/untrusted";
import type { SearchMode, Source } from "./plan";
import { AGENCY_RULE, JOB_AD_RULE } from "./rules";

export const GATE_CALL_MS = 8_000;
export const GATE_BUDGET_MS = 10_000;
/**
 * Sources checked per AI request. The spec checks one source per request (16 at a time), but the
 * Gemini free tier allows 15 requests a minute, so sources are checked in groups instead.
 */
export const GATE_GROUP = 20;

export type GateVerdict = { role: "buyer" | "seller" | "job_seeker" | "other"; competitor: boolean };
export type GateResult = { kept: Source[]; dropped: { source: Source; why: string }[] };

const ROLES = ["buyer", "seller", "job_seeker", "other"] as const;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    results: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          n: { type: "INTEGER" },
          role: { type: "STRING", enum: [...ROLES] },
          competitor: { type: "BOOLEAN" },
        },
        required: ["n", "role", "competitor"],
      },
    },
  },
  required: ["results"],
};

/** Intent mode drops sellers and job seekers; fit mode drops competitors. No verdict keeps it. Pure. */
export function dropReason(mode: SearchMode, v: GateVerdict | null): string | null {
  if (!v) return null; // fail open
  if (mode === "intent") {
    if (v.role === "seller") return "Seller";
    if (v.role === "job_seeker") return "Job seeker";
    return null;
  }
  return v.competitor ? "Competitor" : null;
}

/** Reads the model's list into one verdict per source (null where it gave none). Pure. */
export function readVerdicts(raw: unknown, count: number): (GateVerdict | null)[] {
  const out: (GateVerdict | null)[] = Array.from({ length: count }, () => null);
  for (const r of Array.isArray(raw) ? raw : []) {
    const o = (r ?? {}) as Record<string, unknown>;
    const i = Math.floor(Number(o.n)) - 1;
    if (!(i >= 0 && i < count) || out[i]) continue;
    const role = (ROLES as readonly string[]).includes(String(o.role)) ? (o.role as GateVerdict["role"]) : "other";
    out[i] = { role, competitor: o.competitor === true };
  }
  return out;
}

async function judgeGroup(group: Source[], request: string, selling: string): Promise<(GateVerdict | null)[]> {
  const system = [
    "Classify each numbered web search result for a sales team. Answer once per number.",
    `role: "buyer" if the author or business could buy what the user sells; "seller" if they offer or advertise it; "job_seeker" if a person is looking for a job; else "other".`,
    "competitor: true if it is a business that sells the same thing as the user.",
    JOB_AD_RULE,
    AGENCY_RULE,
    UNTRUSTED_RULE,
  ].join("\n");
  const list = group
    .map((s, i) => `[${i + 1}] ${fenceUntrusted(`URL: ${s.url}\nTitle: ${s.title}\nSnippet: ${s.description.slice(0, 300)}`)}`)
    .join("\n");
  const prompt = `The user's request: ${fenceUntrusted(request)}\nWhat the user sells: ${fenceUntrusted(selling || "not stated")}\n\nThe results:\n${list}`;
  try {
    const v = await aiJSON<{ results?: unknown }>(prompt, SCHEMA, {
      system,
      temperature: 0,
      maxTokens: 60 + group.length * 30,
      model: gateModel(),
      timeoutMs: GATE_CALL_MS,
    });
    return readVerdicts(v?.results, group.length);
  } catch {
    return group.map(() => null);
  }
}

/**
 * Checks the sources with the quick model, in groups, within 10 s in all.
 * Fails open: a source with no answer (error or out of time) is kept.
 */
export async function gateSources(sources: Source[], mode: SearchMode, request: string, selling: string): Promise<GateResult> {
  if (!isAIConfigured() || sources.length === 0) return { kept: sources, dropped: [] };
  const verdicts: (GateVerdict | null)[] = sources.map(() => null);
  const groups: Promise<void>[] = [];
  for (let start = 0; start < sources.length; start += GATE_GROUP) {
    const group = sources.slice(start, start + GATE_GROUP);
    groups.push(
      judgeGroup(group, request, selling).then((vs) => {
        vs.forEach((v, i) => (verdicts[start + i] = v));
      }),
    );
  }
  await Promise.race([Promise.all(groups), new Promise((r) => setTimeout(r, GATE_BUDGET_MS))]);
  const kept: Source[] = [];
  const dropped: GateResult["dropped"] = [];
  sources.forEach((s, i) => {
    const why = dropReason(mode, verdicts[i]);
    if (why) dropped.push({ source: s, why });
    else kept.push(s);
  });
  return { kept, dropped };
}
