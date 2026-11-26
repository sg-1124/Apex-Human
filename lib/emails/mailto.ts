/** Helpers for opening a draft in the user's own mail app. Pure. */

/** A mailto: link with the subject and body filled in. Empty when there is no email. */
export function mailtoLink(email: string, subject: string, body: string): string {
  const to = String(email ?? "").trim();
  if (!to) return "";
  const q = `subject=${encodeURIComponent(subject ?? "")}&body=${encodeURIComponent(body ?? "")}`;
  return `mailto:${encodeURIComponent(to).replace(/%40/g, "@")}?${q}`;
}

/** The text that "Copy message" puts on the clipboard. */
export function copyText(subject: string, body: string, isEmail: boolean): string {
  return isEmail && subject ? `Subject: ${subject}\n\n${body}` : body;
}

/** "To Ana Cruz · Acme · ana@acme.com", or "· LinkedIn DM" when there is no email. */
export function toLine(d: { leadName: string; company: string; email: string; platform: string | null }): string {
  const parts = [`To ${d.leadName}`];
  if (d.company) parts.push(d.company);
  parts.push(d.email || `${d.platform || "Profile"} DM`);
  return parts.join(" · ");
}

/** Text search over a draft: lead, company and text. */
export function draftMatches(
  d: { leadName: string; company: string; email: string; subject: string; body: string },
  query: string,
): boolean {
  const q = String(query ?? "").trim().toLowerCase();
  if (!q) return true;
  return [d.leadName, d.company, d.email, d.subject, d.body].some((s) => String(s ?? "").toLowerCase().includes(q));
}
