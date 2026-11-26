import "server-only";
import { agentBlock, clampScore, leadBlock, str, tierOf, type EngineAgent, type EngineLead } from "./engineTypes";
import { aiJSON, isAIConfigured } from "./gemini";
import { UNTRUSTED_RULE } from "./untrusted";

export type QualifyResult = { score: number; tier: string; reason: string };

const SCHEMA = {
  type: "OBJECT",
  properties: { score: { type: "INTEGER" }, reason: { type: "STRING" } },
  required: ["score", "reason"],
};

/** Without AI: 60 with an email, else 45. */
export function qualifyFallback(l: EngineLead): QualifyResult {
  const score = l.email ? 60 : 45;
  return { score, tier: tierOf(score), reason: l.email ? "Has an email address." : "No email address yet." };
}

/** Scores one lead 1–100 with a one-line reason. Pure. Throws on an AI error. */
export async function qualifyLead(agent: EngineAgent, lead: EngineLead, teamGoal = ""): Promise<QualifyResult> {
  if (!isAIConfigured()) return qualifyFallback(lead);
  const system = [
    agentBlock(agent, teamGoal),
    "Score how good this sales lead is for the goal, from 1 to 100. 75 or more = hot, 50-74 = warm, under 50 = cold.",
    "Judge fit with the goal, seniority, whether they can be reached (an email helps), and any research.",
    "reason: one plain sentence under 20 words.",
    UNTRUSTED_RULE,
  ].join("\n");
  const out = await aiJSON<Record<string, unknown>>(`The lead:\n${leadBlock(lead)}`, SCHEMA, {
    system,
    temperature: 0.3,
    maxTokens: 300,
  });
  const score = clampScore(out.score);
  return { score, tier: tierOf(score), reason: str(out.reason, 300) };
}
