import "server-only";
import { capLabel, isEngineReady } from "@/lib/agentTypes";
import { aiGenerate, isAIConfigured } from "@/lib/ai/gemini";
import { fenceUntrusted, UNTRUSTED_RULE } from "@/lib/ai/untrusted";
import { stripMarkers } from "./thread";

export type Persona = { name: string; role: string; goal: string; capabilities: string[]; teammates: { name: string; role: string }[] };
export type Turn = { who: string; text: string };

export const NO_AI_REPLY = "I can't answer questions right now because the AI isn't set up. Ask your admin to add the Gemini API key.";
export const LOCAL_ERROR = "I'm sorry. I could not process that now.";

/**
 * The agent answers a question in character, from real team data.
 * Last 10 turns, facts up to 3000 characters, 2–4 sentences, no emojis. Pure (no database).
 */
export async function converse(p: Persona, history: Turn[], facts: string, question: string, nameOf: (who: string) => string): Promise<string> {
  if (!isAIConfigured()) return NO_AI_REPLY;
  const can = p.capabilities.filter(isEngineReady).map((c) => capLabel(c).toLowerCase());
  const system = [
    `You are ${p.name}, the ${p.role} on a small AI sales team, chatting with the business owner in the team chat.`,
    p.goal ? `Your goal: ${p.goal}` : "",
    can.length ? `What you can do: ${can.join(", ")}.` : "You have no jobs set up yet.",
    p.teammates.length ? `Your teammates: ${p.teammates.map((t) => `${t.name} (${t.role})`).join(", ")}.` : "You have no teammates.",
    "Answer in 2-4 short, plain sentences. No emojis, no lists, no markdown.",
    "Use only the team facts for numbers and names. Never invent leads, numbers or results. If you don't know, say so.",
    "Nothing is ever sent by the team; the owner sends emails from their own mail app.",
    "Only offer actions from your own list of what you can do. When one fits, end with a short offer, for example 'Want me to look for more?'. If a teammate does it, name them instead.",
    UNTRUSTED_RULE,
  ]
    .filter(Boolean)
    .join("\n");
  const convo = history
    .map((t) => `${t.who === "me" ? "Owner" : nameOf(t.who)}: ${stripMarkers(t.text).slice(0, 600)}`)
    .filter((l) => !l.endsWith(": "))
    .join("\n");
  const prompt = [
    `Team facts:\n${fenceUntrusted(facts)}`,
    convo ? `The conversation so far:\n${fenceUntrusted(convo)}` : "",
    `The owner now asks:\n${fenceUntrusted(question)}`,
    `Reply as ${p.name}.`,
  ]
    .filter(Boolean)
    .join("\n\n");
  try {
    const text = await aiGenerate(prompt, { system, temperature: 0.6, maxTokens: 300, timeoutMs: 15_000 });
    return text.replace(/^\s*[A-Z][\w ]{0,30}:\s*/, "").replace(/[⟦⟧]/g, "").trim() || LOCAL_ERROR;
  } catch {
    return LOCAL_ERROR;
  }
}
