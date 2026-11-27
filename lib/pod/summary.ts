/** What agents say when they ask, start, finish and stop (docs/01-prd.md §7.2, §7.5). Pure. */
import { capLabel } from "@/lib/agentTypes";
import { CAP_NOUN, CAP_VERB } from "@/lib/chat/orchestrate";
import { jobSummary } from "@/lib/jobs/summary";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const lowerFirst = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);

/** What the step does to the leads, for "I'm ready to …". */
const ASK_VERB: Record<string, string> = {
  research: "research",
  qualify: "score",
  match: "match to your products",
  outreach: "write emails to",
  proposal: "write proposals for",
  assess: "review",
};

/** "I'm ready to research 5 leads. Proceed?" */
export function askText(kind: string, leadCount: number, who = ""): string {
  const verb = ASK_VERB[kind] ?? `run ${capLabel(kind).toLowerCase()} on`;
  const target = who || plural(leadCount, "lead", "leads");
  return `I'm ready to ${verb} ${target}. Proceed?`;
}

/** Auto mode, or right after Proceed. */
export function startText(kind: string, leadCount: number, summary = ""): string {
  const verb = CAP_VERB[kind] ?? `working on ${capLabel(kind).toLowerCase()}`;
  const what = lowerFirst(summary.trim().replace(/[.!?\s]+$/, "")) || plural(leadCount, "lead", "leads");
  return `Understood. I'm ${verb} now (${what}).`;
}

export const PROCEED_TEXT = "Okay, starting now.";

/** The line an agent posts when its step ends. */
export function resultText(
  kind: string,
  status: string,
  result: Record<string, unknown> | null,
  error: string | null,
): string {
  const r = result ?? {};
  const n = (k: string) => (typeof r[k] === "number" ? (r[k] as number) : 0);
  if (status === "failed") return error || "That run didn't complete. Please check the agent's page.";
  const picked = Array.isArray(r.leadIds) ? r.leadIds.length : 0;
  if (picked === 0 && kind !== "scrape") return `There was nothing to do: no leads needed ${CAP_NOUN[kind] ?? "this"} right now.`;
  const main = `I'm done: ${lowerFirst(jobSummary(kind, r))}.`;
  if (n("failed") > 0) {
    return `${main} @You, I couldn't finish ${plural(n("failed"), "lead", "leads")} because of an error. You can try again from my page.`;
  }
  if (kind === "outreach" && n("draftsCreated") > 0) return `${main} @You, the drafts are ready for you to review and send.`;
  if (kind === "proposal" && n("proposalsCreated") > 0) return `${main} @You, the proposals are ready for you to review and send.`;
  return main;
}

export type RunLine = { agentName: string; kind: string; status: string; result: Record<string, unknown> | null };

/** One line per step of the run, for the cancel summary. */
export function summaryLine(j: RunLine): string | null {
  const first = j.agentName.trim().split(/\s+/)[0] || j.agentName;
  const noun = CAP_NOUN[j.kind] ?? capLabel(j.kind).toLowerCase();
  if (j.status === "done") {
    if (j.kind === "scrape") {
      const k = typeof j.result?.leadsFound === "number" ? (j.result.leadsFound as number) : 0;
      return `• ${first} found ${plural(k, "lead", "leads")}`;
    }
    return `• ${first}: ${lowerFirst(jobSummary(j.kind, j.result))}`;
  }
  if (j.status === "failed") return `• ${first}'s ${noun} didn't finish`;
  if (j.status === "running") return `• ${first} was still ${CAP_VERB[j.kind] ?? `doing the ${noun}`}. That step will finish, but nothing runs after it`;
  return null;
}

export function cancelSummary(lines: RunLine[]): string {
  const out = lines.map(summaryLine).filter((l): l is string => Boolean(l));
  if (out.length === 0) return "Okay, stopping now. We hadn't done anything yet, so nothing changed.";
  return `Okay, stopping now. Here's a summary of what we did:\n${out.join("\n")}`;
}
