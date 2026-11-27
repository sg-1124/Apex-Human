/** The chain (pod): which step comes next, and what agents say at each hand-off (docs/01-prd.md §7.2). Pure. */
import { CAP_NOUN, type ChatAgent } from "@/lib/chat/orchestrate";
import { mentionOf } from "@/lib/chat/mentions";
import { jobSummary } from "@/lib/jobs/summary";

export const POD_ORDER = ["scrape", "assess", "research", "qualify", "match", "outreach", "proposal"] as const;
export type PodStage = (typeof POD_ORDER)[number];
export { POD_BATCH } from "@/lib/jobs/limits";

export type NextStep =
  | { type: "next"; kind: PodStage; agentId: string }
  | { type: "end" }
  | { type: "manualReview" }
  | { type: "noCatalog" };

const can = (a: ChatAgent, cap: string) => !a.paused && a.capabilities.includes(cap);

/**
 * The next step a team member covers. Steps nobody covers are skipped. Paused agents get no steps.
 * An empty catalog skips matching and stops before proposals. After a search with no Assessor,
 * the owner reviews the new leads by hand.
 */
export function nextStep(kind: string, members: ChatAgent[], currentAgentId: string, catalogEmpty: boolean): NextStep {
  const i = POD_ORDER.indexOf(kind as PodStage);
  if (i < 0) return { type: "end" };
  for (const k of POD_ORDER.slice(i + 1)) {
    if (k === "match" && catalogEmpty) continue;
    const self = members.find((m) => m.id === currentAgentId && can(m, k));
    const who = self ?? members.find((m) => can(m, k));
    if (!who) continue;
    if (kind === "scrape" && k !== "assess") return { type: "manualReview" };
    if (k === "proposal" && catalogEmpty) return { type: "noCatalog" };
    return { type: "next", kind: k, agentId: who.id };
  }
  if (kind === "scrape") return { type: "manualReview" };
  return { type: "end" };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const lowerFirst = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);

/** What the finishing agent did, in one line. */
export function doneLine(kind: string, result: Record<string, unknown> | null, passCount: number): string {
  if (kind === "scrape") return `I found ${plural(passCount, "new lead", "new leads")}.`;
  if (kind === "assess") {
    const r = result ?? {};
    const acc = typeof r.accepted === "number" ? r.accepted : passCount;
    const dis = typeof r.dismissed === "number" ? r.dismissed : 0;
    return `I reviewed the new leads: ${acc} accepted, ${dis} dismissed.`;
  }
  return `I'm done: ${lowerFirst(jobSummary(kind, result))}.`;
}

/** Same agent: "Next, I'll do the {noun}." Another agent: "@{Next}, please do the {noun}." */
export function handoffLine(nextKind: string, sameAgent: boolean, nextName: string): string {
  const noun = CAP_NOUN[nextKind] ?? nextKind;
  return sameAgent ? `Next, I'll do the ${noun}.` : `${mentionOf(nextName)}, please do the ${noun}.`;
}

export const NO_MATCHES = "I found no listings that match these leads, so I'll pass them on without matches.";
export const STOPPED_BY_USER = "…but you stopped the run, so I didn't pass it on.";
export const NO_FIT = "I reviewed the new leads, but none of them were a good fit.";
export const MANUAL_REVIEW =
  "@You, there is no Assessor on this team, so please review the new leads yourself: accept the good ones in the Pending tab of Leads.";
export const NO_CATALOG_STOP = "I stopped before the proposals because your catalog is empty. Add products on the Products page.";

export function failedStop(n: number): string {
  return `@You, I couldn't finish ${plural(n, "lead", "leads")} because of an error. I stopped the chain here.`;
}

/** The last agent tells the owner what to do now. */
export function finalLine(kind: string, result: Record<string, unknown> | null): string {
  const r = result ?? {};
  if (kind === "proposal" && Number(r.proposalsCreated) > 0) return "@You, the proposals are ready for you to review and send.";
  if (kind === "outreach" && Number(r.draftsCreated) > 0) return "@You, the drafts are ready for you to review and send.";
  return "That was the last step this team covers.";
}
