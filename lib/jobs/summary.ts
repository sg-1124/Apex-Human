/** One plain line about a job, for toasts and the Tasks list. Pure (client-safe). */

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const plural = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

export const BUSY_LABEL: Record<string, string> = {
  scrape: "Finding…",
  qualify: "Qualifying…",
  research: "Researching…",
  outreach: "Running…",
  proposal: "Drafting…",
  match: "Matching…",
  assess: "Reviewing…",
};

export const STATUS_LABEL: Record<string, string> = {
  needs_approval: "Waiting for you",
  queued: "Waiting to start",
  running: "Working",
  done: "Done",
  failed: "Failed",
  dismissed: "Cancelled",
};

/** What a finished job did, for example "Drafted 3 emails · 1 failed". */
export function jobSummary(kind: string, result: Record<string, unknown> | null | undefined): string {
  const r = result ?? {};
  let main: string;
  switch (kind) {
    case "scrape":
      main = `Found ${plural(n(r.leadsFound), "new lead", "new leads")}`;
      if (typeof r.summary === "string" && r.summary) main += ` (${r.summary})`;
      break;
    case "research":
      main = `Researched ${plural(n(r.researched), "lead", "leads")}`;
      break;
    case "qualify":
      main = `Scored ${plural(n(r.qualified), "lead", "leads")}`;
      break;
    case "assess":
      main = `Reviewed ${plural(n(r.assessed), "lead", "leads")}: ${n(r.accepted)} accepted, ${n(r.dismissed)} dismissed`;
      break;
    case "match":
      main = `Matched ${plural(n(r.matched), "lead", "leads")} (${plural(n(r.matches), "match", "matches")})`;
      break;
    case "outreach":
      main = `Drafted ${plural(n(r.draftsCreated), "email", "emails")}`;
      if (n(r.alreadyDrafted)) main += ` · ${n(r.alreadyDrafted)} already had one`;
      break;
    case "proposal":
      main = `Wrote ${plural(n(r.proposalsCreated), "proposal", "proposals")}`;
      if (n(r.alreadyProposed)) main += ` · ${n(r.alreadyProposed)} already had one`;
      break;
    default:
      main = "Finished";
  }
  const extra = [n(r.failed) && `${n(r.failed)} failed`, n(r.skipped) && `${n(r.skipped)} left for the next run`].filter(Boolean);
  return [main, ...extra].join(" · ");
}

/** The toast after a run from the agent page. */
export function runToast(job: { kind: string; status: string; result: Record<string, unknown> | null; error: string | null } | null): {
  text: string;
  kind: "success" | "error";
} {
  if (!job) return { text: "Something went wrong. Please try again.", kind: "error" };
  if (job.status === "failed") return { text: job.error || "That run didn't complete. Please check the agent's page.", kind: "error" };
  if (job.status === "queued" || job.status === "running") {
    return { text: "Still working on it in the background. The result will appear here when it's done.", kind: "success" };
  }
  const text = jobSummary(job.kind, job.result);
  const failedAll = n(job.result?.failed) > 0 && !/^(Drafted|Researched|Scored|Wrote|Matched|Reviewed) [1-9]/.test(text);
  const tail = job.kind === "outreach" && n(job.result?.draftsCreated) > 0 ? ". Open them in Emails." : "";
  return { text: text + tail, kind: failedAll ? "error" : "success" };
}
