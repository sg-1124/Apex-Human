/** Capabilities, agent types and team templates (docs/01-prd.md §7.1). Pure. */

export type CapabilityId =
  | "scrape"
  | "research"
  | "outreach"
  | "follow-up"
  | "book-meeting"
  | "qualify"
  | "proposal"
  | "enrich"
  | "match"
  | "assess";

export type Capability = { id: CapabilityId; label: string; runs: boolean };

/** `jobKind` = `id`. Two are "soon": they can be picked but do not run. */
export const CAPABILITIES: Capability[] = [
  { id: "scrape", label: "Lead scraping", runs: true },
  { id: "research", label: "Lead research", runs: true },
  { id: "outreach", label: "Email drafting", runs: true },
  { id: "follow-up", label: "Follow-ups", runs: false },
  { id: "book-meeting", label: "Meeting booking", runs: true },
  { id: "qualify", label: "Lead qualification", runs: true },
  { id: "proposal", label: "Proposal drafting", runs: true },
  { id: "enrich", label: "Contact enrichment", runs: false },
  { id: "match", label: "Matchmaking", runs: true },
  { id: "assess", label: "Lead assessment", runs: true },
];

const CAP_BY_ID = new Map(CAPABILITIES.map((c) => [c.id, c]));

export function capability(id: string): Capability | undefined {
  return CAP_BY_ID.get(id as CapabilityId);
}

export function capLabel(id: string): string {
  return capability(id)?.label ?? id;
}

/** True when the capability has a working engine (not "soon"). */
export function isEngineReady(id: string): boolean {
  return capability(id)?.runs ?? false;
}

export function isCapabilityId(id: string): id is CapabilityId {
  return CAP_BY_ID.has(id as CapabilityId);
}

export type AgentTypeId =
  | "sdr"
  | "bdr"
  | "ae"
  | "csm"
  | "recruiter"
  | "manager"
  | "scout"
  | "researcher"
  | "writer"
  | "followup"
  | "qualifier"
  | "closer"
  | "matchmaker"
  | "assessor"
  | "meeting"
  | "custom";

export type AgentType = { id: AgentTypeId; label: string; capabilities: CapabilityId[] };

export const AGENT_TYPES: AgentType[] = [
  { id: "sdr", label: "SDR", capabilities: ["research", "scrape", "outreach", "follow-up", "qualify"] },
  { id: "bdr", label: "BDR", capabilities: ["outreach", "follow-up"] },
  { id: "ae", label: "Account Executive", capabilities: ["outreach", "book-meeting", "proposal"] },
  { id: "csm", label: "Customer Success", capabilities: ["follow-up"] },
  { id: "recruiter", label: "Recruiter", capabilities: ["scrape", "outreach"] },
  { id: "manager", label: "Sales Manager", capabilities: [] },
  { id: "scout", label: "Lead Scout", capabilities: ["scrape"] },
  { id: "researcher", label: "Research Agent", capabilities: ["research"] },
  { id: "writer", label: "Outreach Writer", capabilities: ["outreach"] },
  { id: "followup", label: "Follow-up Agent", capabilities: ["follow-up"] },
  { id: "qualifier", label: "Lead Qualifier", capabilities: ["qualify"] },
  { id: "closer", label: "Closer", capabilities: ["research", "qualify", "proposal", "match"] },
  { id: "matchmaker", label: "Matchmaker", capabilities: ["match"] },
  { id: "assessor", label: "Assessor", capabilities: ["assess"] },
  { id: "meeting", label: "Meeting Booker", capabilities: ["book-meeting"] },
  { id: "custom", label: "Custom", capabilities: [] },
];

const TYPE_BY_ID = new Map(AGENT_TYPES.map((t) => [t.id, t]));

export function agentType(id: string): AgentType | undefined {
  return TYPE_BY_ID.get(id as AgentTypeId);
}

export type TeamTemplateId =
  | "outbound"
  | "leadgen"
  | "enterprise"
  | "fullcycle"
  | "nurture"
  | "meetings"
  | "recruitment"
  | "success"
  | "revenue"
  | "custom";

export type TeamTemplate = { id: TeamTemplateId; label: string; required: CapabilityId[]; soon: CapabilityId[] };

/** `required` = the runnable capabilities of the template; "soon" ones are listed but not required. */
export const TEAM_TEMPLATES: TeamTemplate[] = [
  { id: "outbound", label: "Outbound", required: ["scrape", "outreach"], soon: ["follow-up"] },
  { id: "leadgen", label: "Lead-Gen / Research", required: ["scrape"], soon: [] },
  { id: "enterprise", label: "Enterprise / Named Accounts", required: ["outreach", "book-meeting"], soon: [] },
  { id: "fullcycle", label: "Full-Cycle Pod", required: ["scrape", "outreach", "book-meeting"], soon: ["follow-up"] },
  { id: "nurture", label: "Nurture / Re-engagement", required: ["outreach"], soon: ["follow-up"] },
  { id: "meetings", label: "Meeting-Booking / SDR→AE", required: ["outreach", "book-meeting"], soon: [] },
  { id: "recruitment", label: "Recruitment", required: ["scrape", "outreach"], soon: [] },
  { id: "success", label: "Customer Success", required: [], soon: ["follow-up"] },
  { id: "revenue", label: "Qualify → Propose", required: ["qualify", "proposal"], soon: [] },
  { id: "custom", label: "Custom", required: [], soon: [] },
];

/**
 * Reads a meeting length like "30", "45 min", "1 hour", "1.5 hours", "1h 30m" or "90 minutes".
 * Returns whole minutes between 5 and 480 (8 h), or null when it can't be read or is out of range.
 */
export function parseMeetingMinutes(raw: string): number | null {
  const text = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (!text) return null;

  let minutes = 0;
  let matched = false;
  const re = /(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (!m[0].trim()) {
      re.lastIndex += 1;
      continue;
    }
    const n = Number(m[1]);
    const unit = m[2] ?? "m";
    minutes += unit.startsWith("h") ? n * 60 : n;
    matched = true;
  }
  // Anything left besides numbers, units, spaces and "and" means we couldn't read it.
  const leftover = text.replace(re, "").replace(/\band\b/g, "").replace(/[\s,]/g, "");
  if (!matched || leftover) return null;

  const rounded = Math.round(minutes);
  if (rounded < 5 || rounded > 480) return null;
  return rounded;
}

export const MEETING_LENGTH_ERROR = "Enter a length between 5 minutes and 8 hours, like 30 min or 1 hour.";

/** Only the first sentence of the goal is saved. */
export function firstSentence(raw: string): string {
  const text = String(raw ?? "").trim();
  const idx = text.indexOf(".");
  if (idx === -1) return text;
  return text.slice(0, idx + 1).trim();
}
