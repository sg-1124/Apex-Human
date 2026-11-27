import "server-only";
import { assessLead } from "@/lib/ai/assess";
import type { EngineAgent, EngineProduct } from "@/lib/ai/engineTypes";
import { AI_NOT_SET_UP, isAIConfigured } from "@/lib/ai/gemini";
import { matchLead } from "@/lib/ai/match";
import { writeOutreach } from "@/lib/ai/outreach";
import { writeProposal } from "@/lib/ai/proposal";
import { qualifyLead } from "@/lib/ai/qualify";
import { researchLead } from "@/lib/ai/research";
import { postJobResult } from "@/lib/chat/jobPosts";
import { searchProducts } from "@/lib/products/store";
import { createStepLog } from "@/lib/scrape/steps";
import {
  applyAssessResult,
  applyMatchResult,
  applyOutreachResult,
  applyProposalResult,
  applyQualifyResult,
  applyResearchResult,
} from "./apply";
import { UserFacingError, userMessageOf } from "./errors";
import { AI_KINDS, ERROR_TEXT, batchOf, type RunKind } from "./limits";
import { loadAgent, pickLeads, poolOf, type WorkLead } from "./pool";
import { CLAIM_BUDGET_MS, LEADS_AT_ONCE, LEAD_BUDGET_MS, PER_LEAD_MS, RETRIEVE_K, withDeadline } from "./runtime";
import { reapAndReport } from "./reap";
import { claimJob, failJob, finishJob, writeJobResult, type ClaimedJob } from "./store";

const WORK_LABEL: Record<RunKind, [active: string, done: (n: number) => string]> = {
  assess: ["Reviewing leads", (n) => `Reviewed ${n} ${n === 1 ? "lead" : "leads"}`],
  research: ["Researching leads", (n) => `Researched ${n} ${n === 1 ? "lead" : "leads"}`],
  qualify: ["Scoring leads", (n) => `Scored ${n} ${n === 1 ? "lead" : "leads"}`],
  match: ["Matching leads to products", (n) => `Matched ${n} ${n === 1 ? "lead" : "leads"}`],
  outreach: ["Writing drafts", (n) => `Wrote ${n} ${n === 1 ? "draft" : "drafts"}`],
  proposal: ["Writing proposals", (n) => `Wrote ${n} ${n === 1 ? "proposal" : "proposals"}`],
};

/** Products that fit one lead, by meaning then keyword. */
async function productsFor(workspaceId: string, lead: WorkLead, k: number): Promise<EngineProduct[]> {
  const query = [lead.title, lead.company, lead.research?.summary, lead.fitReason].filter(Boolean).join(". ") || lead.name;
  const hits = await searchProducts(workspaceId, query, k);
  return hits.map((h) => ({
    id: h.id,
    name: h.name,
    description: h.description,
    price: h.price,
    category: h.category,
    attributes: h.attributes ?? {},
  }));
}

type Counts = Record<string, number>;

/**
 * Does one lead. Returns a short note for the timeline, or throws (the lead counts as failed).
 * `counts` gets the kind's numbers.
 */
async function workOne(
  kind: RunKind,
  ctx: { workspaceId: string; agentId: string },
  agent: EngineAgent,
  teamGoal: string,
  lead: WorkLead,
  counts: Counts,
  passIds: string[],
): Promise<string> {
  switch (kind) {
    case "research": {
      const r = await researchLead(agent, lead, teamGoal);
      await applyResearchResult(ctx, lead, r);
      counts.researched++;
      return r.angle || "Brief saved";
    }
    case "qualify": {
      const r = await qualifyLead(agent, lead, teamGoal);
      await applyQualifyResult(ctx, lead, r);
      counts.qualified++;
      return `${r.score} · ${r.tier}`;
    }
    case "assess": {
      const r = await assessLead(agent, lead, teamGoal);
      await applyAssessResult(ctx, lead, r);
      counts.assessed++;
      counts[r.accept ? "accepted" : "dismissed"]++;
      // Only accepted leads go on to the next step.
      if (r.accept) passIds.push(lead.id);
      return r.accept ? `Accepted · ${r.score}` : "Dismissed";
    }
    case "match": {
      const catalog = await productsFor(ctx.workspaceId, lead, RETRIEVE_K.match);
      const hits = await matchLead(agent, lead, catalog, teamGoal);
      if (hits === null) throw new UserFacingError(AI_NOT_SET_UP);
      await applyMatchResult(ctx, lead, hits);
      counts.matched++;
      counts.matches += hits.length;
      return hits.length ? `${hits.length} ${hits.length === 1 ? "match" : "matches"}` : "No real fit";
    }
    case "outreach": {
      const catalog = await productsFor(ctx.workspaceId, lead, RETRIEVE_K.outreach);
      const r = await writeOutreach(agent, lead, catalog, teamGoal);
      const saved = await applyOutreachResult(ctx, lead, r);
      if (saved) counts.draftsCreated++;
      else counts.alreadyDrafted++;
      return saved ? r.subject : "Already had a draft";
    }
    case "proposal": {
      const catalog = await productsFor(ctx.workspaceId, lead, RETRIEVE_K.proposal);
      if (catalog.length === 0) throw new UserFacingError("Your catalog is empty. Add products on the Products page first.");
      const r = await writeProposal(agent, lead, catalog, teamGoal);
      const saved = await applyProposalResult(ctx, lead, r);
      if (saved) counts.proposalsCreated++;
      else counts.alreadyProposed++;
      return saved ? r.title : "Already had a proposal";
    }
  }
}

const START_COUNTS: Record<RunKind, Counts> = {
  research: { researched: 0 },
  qualify: { qualified: 0 },
  assess: { assessed: 0, accepted: 0, dismissed: 0 },
  match: { matched: 0, matches: 0 },
  outreach: { draftsCreated: 0, alreadyDrafted: 0 },
  proposal: { proposalsCreated: 0, alreadyProposed: 0 },
};

/** Runs one claimed job to the end. Never throws. */
export async function runJob(job: ClaimedJob, runStart = Date.now()): Promise<void> {
  const counts: Counts = { ...START_COUNTS[job.kind], failed: 0, skipped: 0 };
  const leadIds: string[] = [];
  /** The leads the next step of a chain gets: the ones this step finished (accepted ones after a review). */
  const passIds: string[] = [];
  const log = createStepLog((steps) => writeJobResult(job.id, { ...counts, leadIds, passIds, steps }));
  const result = () => ({ ...counts, leadIds, passIds, steps: log.steps() });

  try {
    const agent = await loadAgent(job.userId, job.agentId);
    if (!agent || agent.paused || agent.removed) throw new UserFacingError(ERROR_TEXT.pausedOrGone);
    if (AI_KINDS.has(job.kind) && !isAIConfigured()) throw new UserFacingError(AI_NOT_SET_UP);

    const p = job.params ?? {};
    const given = Array.isArray(p.leadIds) ? (p.leadIds as unknown[]).map(String) : undefined;
    const teamId = typeof p.teamId === "string" ? p.teamId : null;
    const { agentIds, teamGoal } = await poolOf(job.userId, agent.id, teamId);

    log.start("pick", "Picking leads");
    const list = await pickLeads(job.userId, job.kind, agentIds, given, batchOf(p.batchSize));
    for (const l of list) {
      leadIds.push(l.id);
      log.item("pick", { title: l.name, meta: l.company || l.title || l.email, kind: "source" });
    }
    log.done("pick", list.length ? `Picked ${list.length} ${list.length === 1 ? "lead" : "leads"}` : "No leads need this right now");

    if (list.length > 0) {
      const [active, doneLabel] = WORK_LABEL[job.kind];
      log.start("work", active);
      const engineAgent = { name: agent.name, role: agent.role, goal: agent.goal };
      const ctx = { workspaceId: job.userId, agentId: agent.id };
      const doLead = async (lead: WorkLead) => {
        if (Date.now() - runStart > LEAD_BUDGET_MS) {
          counts.skipped++;
          return;
        }
        try {
          const note = await withDeadline(workOne(job.kind, ctx, engineAgent, teamGoal, lead, counts, passIds), PER_LEAD_MS);
          if (job.kind !== "assess") passIds.push(lead.id);
          log.item("work", { title: lead.name, meta: note, kind: "done" });
        } catch (err) {
          counts.failed++;
          console.error(`[jobs] ${job.kind} lead ${lead.id}:`, err instanceof Error ? err.message : err);
          log.item("work", { title: lead.name, meta: userMessageOf(err, job.kind), kind: "failed" });
        }
      };
      // A few leads at a time; each one still has its own 75 s limit.
      let next = 0;
      const worker = async () => {
        while (next < list.length) await doLead(list[next++]);
      };
      await Promise.all(Array.from({ length: Math.min(LEADS_AT_ONCE, list.length) }, worker));
      const okCount =
        job.kind === "outreach"
          ? counts.draftsCreated
          : job.kind === "proposal"
            ? counts.proposalsCreated
            : list.length - counts.failed - counts.skipped;
      const extra = [counts.failed && `${counts.failed} failed`, counts.skipped && `${counts.skipped} left for the next run`]
        .filter(Boolean)
        .join(" · ");
      log.done("work", doneLabel(okCount), extra || undefined);
    }

    await log.flush();
    await finishJob(job.id, result());
  } catch (err) {
    console.error(`[jobs] job ${job.id} (${job.kind}) failed:`, err instanceof Error ? err.message : err);
    await log.flush();
    await failJob(job.id, userMessageOf(err, job.kind), result());
  }
  // A job started from a team chat reports back there.
  if (typeof job.params?.chatTeamId === "string") await postJobResult(job.id);
}

/**
 * Runs queued jobs one after another until `max` are done, the queue is empty,
 * or the claim budget (120 s) is used up. Stale jobs are failed first.
 */
export async function drainJobs(opts: { workspaceId?: string; max: number }): Promise<{ ran: number; reaped: number }> {
  const start = Date.now();
  const reaped = await reapAndReport(opts.workspaceId);
  let ran = 0;
  while (ran < opts.max && Date.now() - start < CLAIM_BUDGET_MS) {
    const job = await claimJob(opts.workspaceId);
    if (!job) break;
    await runJob(job, Date.now());
    ran++;
  }
  return { ran, reaped };
}
