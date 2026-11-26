import "server-only";
import { agentBlock, clampScore, leadBlock, productsBlock, str, type EngineAgent, type EngineLead, type EngineProduct } from "./engineTypes";
import { aiJSON, isAIConfigured } from "./gemini";
import { UNTRUSTED_RULE } from "./untrusted";

export type MatchHit = { productId: string; score: number; reason: string };

const SCHEMA = {
  type: "OBJECT",
  properties: {
    matches: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { productId: { type: "STRING" }, score: { type: "INTEGER" }, reason: { type: "STRING" } },
        required: ["productId", "score", "reason"],
      },
    },
  },
  required: ["matches"],
};

/** Keeps only products that were offered, once each, best first. Pure. */
export function cleanMatches(raw: unknown, offered: EngineProduct[]): MatchHit[] {
  const ids = new Set(offered.map((p) => p.id));
  const seen = new Set<string>();
  const out: MatchHit[] = [];
  for (const m of Array.isArray(raw) ? raw : []) {
    const id = str((m as Record<string, unknown>)?.productId, 64);
    if (!ids.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ productId: id, score: clampScore((m as Record<string, unknown>).score), reason: str((m as Record<string, unknown>).reason, 300) });
  }
  return out.sort((a, b) => b.score - a.score);
}

/**
 * Picks the products that really fit one lead. Never forced: an empty list is a fine answer.
 * Returns null with no AI (the lead is retried later). Throws on an AI error. Pure.
 */
export async function matchLead(
  agent: EngineAgent,
  lead: EngineLead,
  catalog: EngineProduct[],
  teamGoal = "",
): Promise<MatchHit[] | null> {
  if (!isAIConfigured()) return null;
  if (catalog.length === 0) return [];
  const system = [
    agentBlock(agent, teamGoal),
    "Match this lead to products from the catalog list. Only include real fits. Never force a match; an empty list is fine.",
    "Use the product id exactly as given. score: 1-100. reason: one plain sentence under 20 words.",
    UNTRUSTED_RULE,
  ].join("\n");
  const out = await aiJSON<Record<string, unknown>>(
    `The lead:\n${leadBlock(lead)}\n\nThe catalog:\n${productsBlock(catalog)}`,
    SCHEMA,
    { system, temperature: 0.3, maxTokens: 900 },
  );
  return cleanMatches(out.matches, catalog);
}
