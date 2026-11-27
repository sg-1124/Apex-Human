/**
 * The search brief asked before every chat search (docs/01-prd.md §7.4): product (only with more than one),
 * what (the buyer, never guessed), where, how many (≤ 25). After 2 asks the rest get defaults. Pure.
 */

export type Brief = {
  what: string;
  where: string;
  count: number | null;
  product: string;
  productDesc: string;
  /** How many times the agent has asked. */
  asks: number;
};

export type BriefField = "product" | "what" | "where" | "count";

export const ANY_PRODUCT = "Any product";
export const ANYWHERE = "anywhere";
export const DEFAULT_COUNT = 10;
export const MAX_ASKS = 2;
export const COUNT_CHOICES = [5, 10, 15, 25];

export const EMPTY_BRIEF: Brief = { what: "", where: "", count: null, product: "", productDesc: "", asks: 0 };

const clean = (s: unknown, max: number) => String(s ?? "").replace(/[⟦⟧]/g, "").replace(/\s+/g, " ").trim().slice(0, max);

export function clampCount(n: unknown): number | null {
  const v = Math.floor(Number(n));
  if (!Number.isFinite(v) || v < 1) return null;
  return Math.min(25, v);
}

/** The fields still missing, in order. Product is only asked when the catalog has more than one. */
export function missing(b: Brief, productCount: number): BriefField[] {
  const out: BriefField[] = [];
  if (productCount > 1 && !b.product) out.push("product");
  if (!b.what) out.push("what");
  if (!b.where) out.push("where");
  if (!b.count) out.push("count");
  return out;
}

/** After 2 asks: where = anywhere, count = 10, product = Any product. "What" is never filled in. */
export function withDefaults(b: Brief): Brief {
  if (b.asks < MAX_ASKS) return b;
  return {
    ...b,
    where: b.where || ANYWHERE,
    count: b.count ?? DEFAULT_COUNT,
    product: b.product || ANY_PRODUCT,
  };
}

/** Fills the brief from a typed answer: a number is the count; text fills "what", then "where". */
export function readTypedAnswer(text: string, b: Brief, need: BriefField[]): Brief {
  const t = clean(text, 300);
  if (!t) return b;
  const next = { ...b };
  const num = t.match(/^\s*(\d{1,3})\s*(leads?)?\s*$/i);
  if (num && need.includes("count")) return { ...next, count: clampCount(num[1]) };
  if (/^(any ?where|any place|everywhere|worldwide|global)$/i.test(t) && need.includes("where")) return { ...next, where: ANYWHERE };
  if (need[0] === "what" || (need.includes("what") && !need.includes("where"))) next.what = t;
  else if (need.includes("where")) next.where = t;
  else if (need.includes("what")) next.what = t;
  const n = t.match(/\b(\d{1,3})\b/);
  if (n && need.includes("count") && next.what !== t) next.count = clampCount(n[1]);
  return next;
}

/** "{what}. Selling: {product (desc)}. Location: {where}." */
export function instructionOf(b: Brief): string {
  const selling = b.product && b.product !== ANY_PRODUCT ? `${b.product}${b.productDesc ? ` (${b.productDesc.slice(0, 160)})` : ""}` : "";
  const where = b.where && b.where !== ANYWHERE ? b.where : "anywhere";
  return [clean(b.what, 200), selling ? `Selling: ${selling}` : "", `Location: ${where}`].filter(Boolean).join(". ") + ".";
}

/** "I'm ready to search: • For … • Looking for … • Where … • How many: N leads. Proceed?" */
export function readyText(b: Brief): string {
  const lines = [
    "I'm ready to search:",
    `• For: ${b.product || ANY_PRODUCT}`,
    `• Looking for: ${b.what}`,
    `• Where: ${b.where === ANYWHERE ? "Anywhere" : b.where}`,
    `• How many: ${b.count ?? DEFAULT_COUNT} leads`,
  ];
  return `${lines.join("\n")}\nProceed?`;
}

export function askText(need: BriefField[], first: boolean): string {
  const lead = first ? "Before I start, I need" : "I still need";
  const one = need.length === 1;
  const names: Record<BriefField, string> = {
    product: "which product to find buyers for",
    what: "who to look for",
    where: "where to look",
    count: "how many leads you want",
  };
  if (one && need[0] === "what") return `${first ? "Before I start, I need one detail." : "I still need one detail."} Who should I look for? For example, "HR managers at hospitals".`;
  const list = need.map((f) => names[f]);
  const text = list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0];
  return `${lead} ${one ? "one detail" : "a few details"}: ${text}.`;
}

/** A wider search: the last part of the place, then anywhere; when already anywhere, double the count (max 25). */
export function widen(b: Brief): { brief: Brief; label: string } | null {
  const where = b.where && b.where !== ANYWHERE ? b.where : "";
  if (where) {
    const parts = where.split(/,/).map((s) => s.trim()).filter(Boolean);
    if (parts.length > 1) {
      const last = parts[parts.length - 1];
      return { brief: { ...b, where: last }, label: `in all of ${last}` };
    }
    return { brief: { ...b, where: ANYWHERE }, label: "anywhere" };
  }
  const count = b.count ?? DEFAULT_COUNT;
  if (count >= 25) return null;
  const more = Math.min(25, count * 2);
  return { brief: { ...b, where: ANYWHERE, count: more }, label: `anywhere, for up to ${more} leads` };
}

export function encodeBrief(b: Brief): string {
  return encodeURIComponent(JSON.stringify(b));
}

export function decodeBrief(payload: string): Brief | null {
  try {
    const o = JSON.parse(decodeURIComponent(payload)) as Partial<Brief>;
    return {
      what: clean(o.what, 200),
      where: clean(o.where, 120),
      count: clampCount(o.count),
      product: clean(o.product, 120),
      productDesc: clean(o.productDesc, 300),
      asks: Math.max(0, Math.min(5, Math.floor(Number(o.asks)) || 0)),
    };
  } catch {
    return null;
  }
}

/** The questions card: the brief so far and up to 6 product names to pick from. */
export type BriefCard = { b: Brief; p: string[] };

export function encodeCard(c: BriefCard): string {
  return encodeURIComponent(JSON.stringify({ b: c.b, p: c.p.slice(0, 6) }));
}

export function decodeCard(payload: string): BriefCard | null {
  try {
    const o = JSON.parse(decodeURIComponent(payload)) as { b?: unknown; p?: unknown };
    const b = decodeBrief(encodeURIComponent(JSON.stringify(o.b ?? {})));
    if (!b) return null;
    const p = (Array.isArray(o.p) ? o.p : []).map((x) => clean(x, 120)).filter(Boolean).slice(0, 6);
    return { b, p };
  } catch {
    return null;
  }
}

/**
 * A first brief from the request and what the AI read from it (titles, industry, place, count).
 * With nothing useful ("find leads"), "what" stays empty and is asked.
 */
export function briefFromMessage(message: string, params: { titles: string; industry: string; geo: string; target: number | null }): Brief {
  const raw = clean(message.replace(/@[\p{L}\p{N}_'-]+/gu, " "), 300);
  let where = clean(params.geo, 120);
  let what = "";
  const titles = clean(params.titles, 120);
  const industry = clean(params.industry, 120);
  if (titles && industry) what = /\b(at|in|for)\b/i.test(titles) ? titles : `${titles} at ${industry}`;
  else what = titles || industry;
  if (!what) {
    let t = raw
      .replace(/^\s*(please\s+)?(can you\s+)?(find|search( for)?|look for|get( me)?|source|prospect)\s+(me\s+)?/i, "")
      .replace(/\b\d{1,3}\b\s*/g, "")
      .trim();
    const inPlace = t.match(/\s+(?:in|near|around|from)\s+([^,.;]+(?:,\s*[^,.;]+)?)\s*[.!?]?$/i);
    if (inPlace) {
      if (!where) where = clean(inPlace[1], 120);
      t = t.slice(0, inPlace.index).trim();
    }
    t = t.replace(/[.!?]+$/, "").trim();
    // Only generic words left ("leads", "new leads", "some prospects") → the buyer is unknown.
    what = /^(some |more |new |good |the |my )*(leads?|prospects?|people|customers|clients|buyers)?$/i.test(t) ? "" : t;
  }
  return { ...EMPTY_BRIEF, what: clean(what, 200), where, count: clampCount(params.target) };
}

export const LOOK_FOR_MORE_RE = /\b(look|search|find|get)\b.{0,12}\bmore\b|\bmore leads\b/i;
