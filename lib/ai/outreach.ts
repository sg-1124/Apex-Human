import "server-only";
import {
  agentBlock,
  clampScore,
  firstName,
  leadBlock,
  productsBlock,
  str,
  type EngineAgent,
  type EngineLead,
  type EngineProduct,
} from "./engineTypes";
import { aiJSON, isAIConfigured } from "./gemini";
import { UNTRUSTED_RULE } from "./untrusted";

export type OutreachResult = { score: number; subject: string; body: string; rationale: string };

const SCHEMA = {
  type: "OBJECT",
  properties: {
    score: { type: "INTEGER" },
    subject: { type: "STRING" },
    body: { type: "STRING" },
    rationale: { type: "STRING" },
  },
  required: ["score", "subject", "body", "rationale"],
};

export const TEMPLATE_MARK = "(Template: the AI isn't set up, so edit this before you send it.)";

/** A plain template draft, clearly marked. Pure. */
export function outreachFallback(agent: EngineAgent, lead: EngineLead): OutreachResult {
  const first = firstName(lead.name);
  const at = lead.company ? ` at ${lead.company}` : "";
  const body = lead.email
    ? `Dear ${first},\n\nI am reaching out to see whether we could help you and the team${at}. If it would be useful, I would be glad to share a short overview of what we offer.\n\nKind regards,\n${agent.name}\n\n${TEMPLATE_MARK}`
    : `Hi ${first}, I came across your profile and thought we might be able to help${at}. Would you be open to a short chat? ${TEMPLATE_MARK}`;
  return { score: lead.email ? 60 : 45, subject: `A quick note for ${first}`, body, rationale: TEMPLATE_MARK };
}

/** Plain text, no exclamation marks, signed by the agent (emails only). Pure. */
export function tidyDraft(body: string, agentName: string, isEmail: boolean): string {
  let text = String(body ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/!/g, ".")
    .replace(/\.{2,}/g, ".")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (isEmail && agentName && !text.slice(-80).includes(agentName)) text += `\n\nKind regards,\n${agentName}`;
  return text;
}

/**
 * A first email (formal, 90–140 words) or, with no email address, a short DM (2–4 sentences).
 * Never sends anything. Does not change the lead's stage. Pure. Throws on an AI error.
 */
export async function writeOutreach(
  agent: EngineAgent,
  lead: EngineLead,
  products: EngineProduct[],
  teamGoal = "",
): Promise<OutreachResult> {
  if (!isAIConfigured()) return outreachFallback(agent, lead);
  const isEmail = Boolean(lead.email);
  const first = firstName(lead.name);
  const format = isEmail
    ? [
        `Write a first sales email. Formal, plain text, 90-140 words. Start with "Dear ${first}," and sign it with "${agent.name}".`,
        "End with a low-pressure call to action, like offering a short call or more details.",
      ]
    : [
        `The lead has no email, so write a short direct message (DM) for ${lead.platform || "their profile"}: 2-4 sentences, friendly but professional, no greeting line, no signature.`,
      ];
  const system = [
    agentBlock(agent, teamGoal),
    ...format,
    "Use the research and hooks to make it personal. Mention at most the products given, by name, only if they fit.",
    "No slang, no emojis, no exclamation marks, no placeholders like [Name] or [Company]. Never invent facts, prices or products.",
    "subject: under 9 words. score: 1-100, how likely this lead is to be interested. rationale: one sentence on why this angle.",
    UNTRUSTED_RULE,
  ].join("\n");
  const out = await aiJSON<Record<string, unknown>>(
    `The lead:\n${leadBlock(lead)}\n\nProducts you may mention:\n${productsBlock(products.slice(0, 3))}`,
    SCHEMA,
    { system, temperature: 0.6, maxTokens: 700 },
  );
  const body = tidyDraft(str(out.body, 4000), agent.name, isEmail);
  if (!body) throw new Error("outreach: empty body");
  if (/\[[A-Za-z ]{2,30}\]/.test(body)) throw new Error("outreach: placeholder left in the draft");
  return {
    score: clampScore(out.score),
    subject: str(out.subject, 160).replace(/!/g, "") || `A quick note for ${first}`,
    body,
    rationale: str(out.rationale, 400),
  };
}
