import "server-only";
import { aiJSON, gateModel, isAIConfigured } from "@/lib/ai/gemini";
import { fenceUntrusted, UNTRUSTED_RULE } from "@/lib/ai/untrusted";
import type { SearchMode, Source } from "./plan";
import { AGENCY_RULE, JOB_AD_RULE } from "./rules";

export const GATE_CALL_MS = 8_000;
export const GATE_BUDGET_MS = 10_000;
export const GATE_CONCURRENCY = 16;

export type GateVerdict = { role: "buyer" | "seller" | "job_seeker" | "other"; competitor: boolean };
export type GateResult = { kept: Source[]; dropped: { source: Source; why: string }[] };

const SCHEMA = {
  type: "OBJECT",
  properties: {
    role: { type: "STRING", enum: ["buyer", "seller", "job_seeker", "other"] },
    competitor: { type: "BOOLEAN" },
  },
  required: ["role", "competitor"],
};

/** Intent mode drops sellers and job seekers; fit mode drops competitors. Pure. */
export function dropReason(mode: SearchMode, v: GateVerdict | null): string | null {
  if (!v) return null; // fail open
  if (mode === "intent") {
    if (v.role === "seller") return "Seller";
    if (v.role === "job_seeker") return "Job seeker";
    return null;
  }
  return v.competitor ? "Competitor" : null;
}

async function judge(source: Source, request: string, selling: string): Promise<GateVerdict | null> {
  const system = [
    "Classify one web search result for a sales team.",
    `role: "buyer" if the author or business could buy what the user sells; "seller" if they offer or advertise it; "job_seeker" if a person is looking for a job; else "other".`,
    "competitor: true if this is a business that sells the same thing as the user.",
    JOB_AD_RULE,
    AGENCY_RULE,
    UNTRUSTED_RULE,
  ].join("\n");
  const prompt = `The user's request: ${fenceUntrusted(request)}\nWhat the user sells: ${fenceUntrusted(selling || "not stated")}\n\nThe result:\n${fenceUntrusted(
    `URL: ${source.url}\nTitle: ${source.title}\nSnippet: ${source.description}`,
  )}`;
  try {
    const v = await aiJSON<Record<string, unknown>>(prompt, SCHEMA, {
      system,
      temperature: 0,
      maxTokens: 60,
      model: gateModel(),
      timeoutMs: GATE_CALL_MS,
    });
    const role = ["buyer", "seller", "job_seeker", "other"].includes(String(v.role)) ? (v.role as GateVerdict["role"]) : "other";
    return { role, competitor: v.competitor === true };
  } catch {
    return null;
  }
}

/**
 * Checks every source with the quick model, 16 at a time, within 10 s in all.
 * Fails open: a source with no answer (error or out of time) is kept.
 */
export async function gateSources(sources: Source[], mode: SearchMode, request: string, selling: string): Promise<GateResult> {
  if (!isAIConfigured() || sources.length === 0) return { kept: sources, dropped: [] };
  const verdicts: (GateVerdict | null)[] = sources.map(() => null);
  let next = 0;
  const worker = async () => {
    while (next < sources.length) {
      const i = next++;
      verdicts[i] = await judge(sources[i], request, selling);
    }
  };
  const all = Promise.all(Array.from({ length: Math.min(GATE_CONCURRENCY, sources.length) }, worker));
  await Promise.race([all, new Promise((r) => setTimeout(r, GATE_BUDGET_MS))]);
  const kept: Source[] = [];
  const dropped: GateResult["dropped"] = [];
  sources.forEach((s, i) => {
    const why = dropReason(mode, verdicts[i]);
    if (why) dropped.push({ source: s, why });
    else kept.push(s);
  });
  return { kept, dropped };
}
