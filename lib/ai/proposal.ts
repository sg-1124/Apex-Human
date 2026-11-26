import "server-only";
import {
  agentBlock,
  firstName,
  leadBlock,
  productsBlock,
  str,
  strList,
  type EngineAgent,
  type EngineLead,
  type EngineProduct,
} from "./engineTypes";
import { aiJSON, isAIConfigured } from "./gemini";
import { UNTRUSTED_RULE } from "./untrusted";

export type ProposalResult = { title: string; body: string; productsUsed: string[] };

const SCHEMA = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" },
    body: { type: "STRING" },
    productsUsed: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["title", "body", "productsUsed"],
};

const line = (p: EngineProduct) => `- ${p.name}${p.price ? ` (${p.price})` : ""}${p.description ? `: ${p.description}` : ""}`;

/** Without AI: a plain proposal that lists the catalog. Pure. */
export function proposalFallback(lead: EngineLead, catalog: EngineProduct[]): ProposalResult {
  const list = catalog.slice(0, 5);
  const who = lead.company || lead.name;
  return {
    title: `Proposal for ${who}`,
    body: `Dear ${firstName(lead.name)},\n\nHere are the offerings we think could help:\n\n${list.map(line).join("\n")}\n\n(Template: the AI isn't set up, so edit this before you send it.)`,
    productsUsed: list.map((p) => p.name),
  };
}

/** Keeps only names that are in the catalog (matched without case), once each. Pure. */
export function cleanProductsUsed(raw: unknown, catalog: EngineProduct[]): string[] {
  const byLower = new Map(catalog.map((p) => [p.name.toLowerCase(), p.name]));
  return Array.from(new Set(strList(raw, 10, 200).map((n) => byLower.get(n.toLowerCase())).filter((n): n is string => Boolean(n))));
}

/**
 * A 150–250 word proposal with 2–4 offerings from the catalog (name and price).
 * Never invents products or prices. Pure. Throws on an AI error.
 */
export async function writeProposal(
  agent: EngineAgent,
  lead: EngineLead,
  catalog: EngineProduct[],
  teamGoal = "",
): Promise<ProposalResult> {
  if (!isAIConfigured()) return proposalFallback(lead, catalog);
  const products = catalog.slice(0, 5);
  const system = [
    agentBlock(agent, teamGoal),
    "Write a short sales proposal for this lead: 150-250 words, plain text, formal, no emojis or exclamation marks.",
    "Recommend 2-4 offerings, only from the catalog given, each with its exact name and price as listed. Never invent products, prices or discounts.",
    `Address it to ${firstName(lead.name)} and sign it with "${agent.name}".`,
    "title: under 10 words. productsUsed: the exact names of the products you recommended.",
    UNTRUSTED_RULE,
  ].join("\n");
  const out = await aiJSON<Record<string, unknown>>(
    `The lead:\n${leadBlock(lead)}\n\nThe catalog:\n${productsBlock(products)}`,
    SCHEMA,
    { system, temperature: 0.5, maxTokens: 900 },
  );
  const body = str(out.body, 6000).replace(/!/g, ".");
  if (!body) throw new Error("proposal: empty body");
  return {
    title: str(out.title, 160) || `Proposal for ${lead.company || lead.name}`,
    body,
    productsUsed: cleanProductsUsed(out.productsUsed, products),
  };
}
