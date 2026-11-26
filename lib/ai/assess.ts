import "server-only";
import { agentBlock, clampScore, leadBlock, str, type EngineAgent, type EngineLead } from "./engineTypes";
import { aiJSON, isAIConfigured } from "./gemini";
import { UNTRUSTED_RULE } from "./untrusted";

export type AssessResult = { accept: boolean; score: number; reason: string; failedOpen: boolean };

const SCHEMA = {
  type: "OBJECT",
  properties: { accept: { type: "BOOLEAN" }, score: { type: "INTEGER" }, reason: { type: "STRING" } },
  required: ["accept", "score", "reason"],
};

/** Fails open: with no AI or on an error, the lead is accepted at 50. */
export const ASSESS_OPEN: AssessResult = { accept: true, score: 50, reason: "", failedOpen: true };

/** Accepts or dismisses one new lead against the agent's and team's goal. Never throws. Pure. */
export async function assessLead(agent: EngineAgent, lead: EngineLead, teamGoal = ""): Promise<AssessResult> {
  if (!isAIConfigured()) return ASSESS_OPEN;
  const system = [
    agentBlock(agent, teamGoal),
    "Decide if this new lead is a real potential buyer for the goal. Dismiss sellers, competitors, job seekers, recruiters, directories and articles.",
    "accept: true or false. score: 1-100. reason: one plain sentence under 20 words that says why.",
    UNTRUSTED_RULE,
  ].join("\n");
  try {
    const out = await aiJSON<Record<string, unknown>>(`The lead:\n${leadBlock(lead)}`, SCHEMA, {
      system,
      temperature: 0.2,
      maxTokens: 300,
    });
    if (typeof out.accept !== "boolean") return ASSESS_OPEN;
    return { accept: out.accept, score: clampScore(out.score), reason: str(out.reason, 300), failedOpen: false };
  } catch {
    return ASSESS_OPEN;
  }
}
