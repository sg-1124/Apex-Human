/**
 * Chat threads and their hidden markers (docs/04-erd.md §3.3). Cards and buttons live in the message
 * text as ⟦kind:payload⟧ markers; there are no extra columns. Pure (client-safe).
 */

export type Marker = { kind: string; payload: string };

const MARKER_RE = /⟦([a-z]+):([^⟧]*)⟧/g;

export function readMarkers(text: string): Marker[] {
  const out: Marker[] = [];
  for (const m of String(text ?? "").matchAll(MARKER_RE)) out.push({ kind: m[1], payload: m[2] });
  return out;
}

export function marker(kind: string, payload: string): string {
  return `⟦${kind}:${String(payload).replace(/[⟦⟧]/g, "")}⟧`;
}

/** The text without markers, trimmed. */
export function stripMarkers(text: string): string {
  return String(text ?? "")
    .replace(MARKER_RE, "")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

/** Removes any marker characters a user typed, so a message can never fake a card. */
export function cleanUserText(text: string): string {
  return String(text ?? "").replace(/[⟦⟧]/g, "").trim();
}

export type ThreadMsg = {
  id: number;
  who: string;
  text: string;
  createdAt: string | Date;
  /** A message shown before the server stored it. */
  local?: boolean;
};

/**
 * Merges stored rows into the thread: one row per id, sorted by id, local rows last.
 * A stored "me" row replaces the first local "me" row with the same text.
 */
export function mergeThread(current: ThreadMsg[], incoming: ThreadMsg[]): ThreadMsg[] {
  const byId = new Map<number, ThreadMsg>();
  let locals = current.filter((m) => m.local);
  for (const m of current) if (!m.local) byId.set(m.id, m);
  for (const m of incoming) {
    if (m.local) continue;
    byId.set(m.id, m);
    if (m.who === "me") {
      const i = locals.findIndex((l) => l.who === "me" && l.text.trim() === m.text.trim());
      if (i >= 0) locals = locals.filter((_, j) => j !== i);
    }
  }
  const stored = Array.from(byId.values()).sort((a, b) => a.id - b.id);
  return [...stored, ...locals];
}

/** The highest stored id (the poll cursor). */
export function lastId(list: ThreadMsg[]): number {
  return list.reduce((max, m) => (!m.local && m.id > max ? m.id : max), 0);
}
