/** A small CSV reader (quotes, "" escapes, commas and new lines inside quotes, CRLF). Pure. */

export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = String(text ?? "").replace(/^﻿/, "");

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  // Drop fully empty lines.
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const norm = (h: string) => h.trim().toLowerCase().replace(/[\s_-]+/g, " ");

/**
 * Reads a CSV with a header row into objects keyed by our field names.
 * `aliases` maps a field to the header names that mean it. Other columns go into `extra`.
 */
export function readTable<F extends string>(
  text: string,
  aliases: Record<F, string[]>,
): { rows: { fields: Partial<Record<F, string>>; extra: Record<string, string> }[]; headers: string[] } {
  const [head, ...body] = parseCSV(text);
  if (!head) return { rows: [], headers: [] };
  const headers = head.map((h) => h.trim());
  const fieldOf: (F | null)[] = headers.map((h) => {
    const n = norm(h);
    for (const f of Object.keys(aliases) as F[]) if (aliases[f].some((a) => norm(a) === n)) return f;
    return null;
  });

  const rows = body.map((cells) => {
    const fields: Partial<Record<F, string>> = {};
    const extra: Record<string, string> = {};
    headers.forEach((h, i) => {
      const v = (cells[i] ?? "").trim();
      const f = fieldOf[i];
      if (f) {
        if (fields[f] === undefined || fields[f] === "") fields[f] = v;
      } else if (h && v) extra[h] = v;
    });
    return { fields, extra };
  });
  return { rows, headers };
}
