/** Lead stages, labels and the lead CSV reader. Pure. */
import { LEAD_FIELD_LIMITS, cleanField } from "@/lib/ai/untrusted";
import { readTable } from "@/lib/csv";

export const LEAD_STAGES = ["new", "contacted", "engaged", "replied", "meeting"] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export const STAGE_LABEL: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  engaged: "Engaged",
  replied: "Replied",
  meeting: "Meeting",
};

export function isStage(s: string): s is LeadStage {
  return (LEAD_STAGES as readonly string[]).includes(s);
}

/** One stage on; null at the last stage. */
export function nextStage(s: string): LeadStage | null {
  const i = LEAD_STAGES.indexOf(s as LeadStage);
  if (i === -1) return "contacted";
  return LEAD_STAGES[i + 1] ?? null;
}

export const LEAD_CSV_MAX = 500;

export const LEAD_ALIASES = {
  name: ["name", "full name", "contact", "contact name", "person"],
  email: ["email", "email address", "e-mail", "mail"],
  title: ["title", "job title", "position", "role"],
  company: ["company", "company name", "organization", "organisation", "business", "account"],
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmail(s: string): boolean {
  return EMAIL_RE.test(s);
}

export type LeadInput = { name: string; email: string; title: string; company: string };

/** Cleans one lead. The email is required; no name → the email's local part. */
export function cleanLead(raw: Partial<LeadInput>): LeadInput | null {
  const email = cleanField(raw.email, LEAD_FIELD_LIMITS.email).toLowerCase();
  if (!isEmail(email)) return null;
  const name = cleanField(raw.name, LEAD_FIELD_LIMITS.name) || email.split("@")[0];
  return {
    name,
    email,
    title: cleanField(raw.title, LEAD_FIELD_LIMITS.title),
    company: cleanField(raw.company, LEAD_FIELD_LIMITS.company),
  };
}

/**
 * Reads a lead CSV (at most 500 rows). Skips rows with no valid email and repeats of an email,
 * in the file or in `known` (this agent's existing emails, lower case).
 */
export function readLeadCSV(
  text: string,
  known: Set<string> = new Set(),
): { leads: LeadInput[]; invalid: number; duplicates: number; tooMany: boolean } {
  const { rows } = readTable(text, LEAD_ALIASES);
  const seen = new Set(known);
  const leads: LeadInput[] = [];
  let invalid = 0;
  let duplicates = 0;
  for (const r of rows.slice(0, LEAD_CSV_MAX)) {
    const lead = cleanLead(r.fields);
    if (!lead) {
      invalid++;
      continue;
    }
    if (seen.has(lead.email)) {
      duplicates++;
      continue;
    }
    seen.add(lead.email);
    leads.push(lead);
  }
  return { leads, invalid, duplicates, tooMany: rows.length > LEAD_CSV_MAX };
}
