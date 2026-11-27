import "server-only";
import { EMPTY_PARAMS, INTENTS, isIntentKind, keywordIntent, type Intent } from "@/lib/chat/keywords";
import { aiJSON, isAIConfigured } from "./gemini";
import { fenceUntrusted, UNTRUSTED_RULE } from "./untrusted";

const INTENT_TIMEOUT_MS = 8_000;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    capability: { type: "STRING", enum: [...INTENTS] },
    industry: { type: "STRING" },
    titles: { type: "STRING" },
    geo: { type: "STRING" },
    target: { type: "INTEGER" },
    summary: { type: "STRING" },
  },
  required: ["capability", "industry", "titles", "geo", "target", "summary"],
};

/**
 * What a chat message asks for. With no AI, or on an error, the keyword rules decide.
 * Pure (no database).
 */
export async function detectIntent(message: string, context = ""): Promise<Intent> {
  if (!isAIConfigured()) return keywordIntent(message);
  const system = [
    "You read one message a business owner sent to their sales team chat and say what they want.",
    "capability, one of:",
    "- scrape: find new leads / people / companies on the web",
    "- assess: review new leads and accept or dismiss them",
    "- research: research leads",
    "- qualify: score or rank leads",
    "- match: match leads to products",
    "- outreach: draft or write emails or messages to leads",
    "- proposal: write proposals or quotes",
    "- book-meeting: book or schedule a meeting or call",
    "- follow-up: follow up with leads",
    "- enrich: find emails or phone numbers for leads",
    "- status: asks what the team or an agent did or is doing (for example 'any updates?')",
    "- chat: a question or small talk that needs an answer, not an action",
    "- unknown: none of these",
    "A question about the data (for example 'how many hot leads do we have?') is chat, not an action.",
    "industry, titles, geo: for scrape only, from the message, else empty. target: how many leads, else 0.",
    "summary: the request in under 12 words.",
    UNTRUSTED_RULE,
  ].join("\n");
  const prompt = `${context ? `Team context: ${context}\n\n` : ""}The message:\n${fenceUntrusted(message)}`;
  try {
    // A short wait: if the AI is slow, the keyword rules answer instead.
    const out = await aiJSON<Record<string, unknown>>(prompt, SCHEMA, { system, temperature: 0.2, maxTokens: 400, timeoutMs: INTENT_TIMEOUT_MS });
    const cap = String(out.capability ?? "");
    if (!isIntentKind(cap)) return keywordIntent(message);
    const target = Math.floor(Number(out.target));
    return {
      capability: cap,
      params: {
        ...EMPTY_PARAMS,
        industry: String(out.industry ?? "").slice(0, 120),
        titles: String(out.titles ?? "").slice(0, 120),
        geo: String(out.geo ?? "").slice(0, 120),
        target: target >= 1 ? Math.min(25, target) : null,
      },
      summary: String(out.summary ?? "").slice(0, 160),
    };
  } catch {
    return keywordIntent(message);
  }
}
