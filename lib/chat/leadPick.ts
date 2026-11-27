/** Picking leads by name in chat, and the lead picker card's payload. Pure (client-safe). */

export type PickLead = { id: string; name: string; company: string; score: number };

export const PICKER_MAX = 50;

const EVERYONE_RE = /\b(every(one|body)|all( of)?( my| the| our)?( (open|ready|accepted))? ?(leads?|of them|people|contacts)?|the (whole|entire) book)\b/i;

export function wantsEveryone(text: string): boolean {
  return EVERYONE_RE.test(String(text ?? ""));
}

/** Leads named in the text (by full name, first name or company), once each. */
export function leadsNamedIn(text: string, leads: PickLead[]): string[] {
  const t = ` ${String(text ?? "").toLowerCase().replace(/[^\p{L}\p{N}&' -]+/gu, " ")} `;
  const has = (s: string) => s.length >= 3 && t.includes(` ${s.toLowerCase()} `);
  const out: string[] = [];
  for (const l of leads) {
    const first = l.name.trim().split(/\s+/)[0] ?? "";
    if ((has(l.name) || has(first) || (l.company && has(l.company))) && !out.includes(l.id)) out.push(l.id);
  }
  return out;
}

export function encodePicker(leads: PickLead[]): string {
  return encodeURIComponent(JSON.stringify(leads.slice(0, PICKER_MAX).map((l) => [l.id, l.name, l.company, l.score])));
}

export function decodePicker(payload: string): PickLead[] {
  try {
    const raw = JSON.parse(decodeURIComponent(payload)) as unknown;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((r): r is [string, string, string, number] => Array.isArray(r) && typeof r[0] === "string")
      .map(([id, name, company, score]) => ({ id, name: String(name ?? ""), company: String(company ?? ""), score: Number(score) || 0 }));
  } catch {
    return [];
  }
}
