import "server-only";
import type { LeadResearch } from "@/lib/db/schema";
import { agentBlock, leadBlock, str, strList, type EngineAgent, type EngineLead } from "./engineTypes";
import { aiJSON, isAIConfigured } from "./gemini";
import { UNTRUSTED_RULE } from "./untrusted";

const SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING" },
    priorities: { type: "ARRAY", items: { type: "STRING" } },
    hooks: { type: "ARRAY", items: { type: "STRING" } },
    angle: { type: "STRING" },
  },
  required: ["summary", "priorities", "hooks", "angle"],
};

export const RESEARCH_PLACEHOLDER = "(Placeholder: the AI isn't set up, so this brief was not researched.)";

export function researchFallback(l: EngineLead): LeadResearch {
  const who = [l.title, l.company].filter(Boolean).join(" at ") || "this lead";
  return {
    summary: `${RESEARCH_PLACEHOLDER} ${l.name} is ${who}.`,
    priorities: [],
    hooks: [],
    angle: "",
  };
}

/** A short research brief on one lead. Pure (no database). Throws on an AI error. */
export async function researchLead(agent: EngineAgent, lead: EngineLead, teamGoal = ""): Promise<LeadResearch> {
  if (!isAIConfigured()) return researchFallback(lead);
  const system = [
    agentBlock(agent, teamGoal),
    "Write a short research brief about a sales lead, using only the details given and well-known public facts about the company or role.",
    "Never invent facts you are not sure of. When unsure, say what is likely and keep it general.",
    "summary: 2-3 sentences. priorities: 2-4 likely business priorities. hooks: 2-3 specific openers for a first email. angle: one sentence on how to approach them.",
    UNTRUSTED_RULE,
  ].join("\n");
  const out = await aiJSON<Record<string, unknown>>(`The lead:\n${leadBlock(lead)}`, SCHEMA, {
    system,
    temperature: 0.6,
    maxTokens: 700,
  });
  const summary = str(out.summary, 800);
  if (!summary) throw new Error("research: empty summary");
  return {
    summary,
    priorities: strList(out.priorities, 4),
    hooks: strList(out.hooks, 3),
    angle: str(out.angle, 400),
  };
}
