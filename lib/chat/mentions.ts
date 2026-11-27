/** @mentions in chat text. Pure (client-safe). */

export type Mentionable = { id: string; name: string };

const MENTION_RE = /@[\p{L}\p{N}_'-]+/gu;

const squash = (s: string) => s.toLowerCase().replace(/\s+/g, "");
const firstName = (s: string) => s.trim().split(/\s+/)[0]?.toLowerCase() ?? "";

/** The agent a token like "@Maya" or "@MayaCruz" means: full name without spaces first, then first name. */
export function agentForToken(token: string, people: Mentionable[]): Mentionable | null {
  const t = token.replace(/^@/, "").toLowerCase();
  if (!t) return null;
  return people.find((p) => squash(p.name) === t) ?? people.find((p) => firstName(p.name) === t) ?? null;
}

/** The ids of the agents mentioned, in order, once each. "@You" and unknown names are ignored. */
export function findMentions(text: string, people: Mentionable[]): string[] {
  const out: string[] = [];
  for (const m of String(text ?? "").matchAll(MENTION_RE)) {
    const p = agentForToken(m[0], people);
    if (p && !out.includes(p.id)) out.push(p.id);
  }
  return out;
}

export type TextPart = { text: string; mention?: boolean };

/** Splits text into plain parts and @mention parts (any @word, so "@You" shows as a pill too). */
export function splitMentions(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let at = 0;
  for (const m of String(text ?? "").matchAll(MENTION_RE)) {
    const i = m.index ?? 0;
    if (i > at) parts.push({ text: text.slice(at, i) });
    parts.push({ text: m[0], mention: true });
    at = i + m[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

/** "@Maya" for an agent: the first name, so it reads naturally. */
export function mentionOf(name: string): string {
  return `@${name.trim().split(/\s+/)[0] ?? name}`;
}
