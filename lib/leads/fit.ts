/** The lead's one-line fit reason. Pure. */

const MAX_WORDS = 19;

/** One line under 20 words, from the first sentence of the text. Empty when there is nothing to use. */
export function oneLineFit(raw: string): string {
  const flat = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!flat) return "";
  const sentence = flat.split(/(?<=[.?!])\s/)[0] ?? flat;
  const words = sentence.split(" ").filter(Boolean);
  const cut = words.slice(0, MAX_WORDS).join(" ");
  return (words.length > MAX_WORDS ? cut.replace(/[,;:]$/, "") + "…" : cut).slice(0, 300);
}

/** The fit reason to write, only where the lead has none; null when it should be left alone. */
export function ensureFitReason(current: string | null | undefined, candidate: string): string | null {
  if (String(current ?? "").trim()) return null;
  const line = oneLineFit(candidate);
  return line || null;
}
