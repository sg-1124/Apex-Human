import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { AI_NOT_SET_UP, isAIConfigured } from "@/lib/ai/gemini";
import { postJobResult } from "@/lib/chat/jobPosts";
import { db } from "@/lib/db";
import { activity, leads, products } from "@/lib/db/schema";
import { extractProspects, isSearchConfigured, planSearch, runSearches } from "@/lib/scrape/firecrawl";
import { gateSources } from "@/lib/scrape/gate";
import { buildSearches, type Prospect } from "@/lib/scrape/plan";
import { createStepLog } from "@/lib/scrape/steps";
import { UserFacingError } from "./errors";
import { ERROR_TEXT } from "./limits";
import { targetOf } from "./targets";
import { loadAgent, poolOf } from "./pool";
import { withDeadline } from "./runtime";
import { reapAndReport } from "./reap";
import { failJob, finishJob, writeJobResult } from "./store";

export const SCRAPE_DEADLINE_MS = 45_000;
const SHOW_SOURCES = 6;
const SHOW_DROPPED = 3;
const SHOW_ITEMS = 8;

export type ClaimedScrape = { id: string; userId: string; agentId: string; params: Record<string, unknown> };

export { targetOf };

/** Takes one queued search, atomically: a given job of this workspace, or the oldest of any workspace. */
export async function claimScrape(opts: { workspaceId?: string; jobId?: string }): Promise<ClaimedScrape | null> {
  if (!db) return null;
  const pick = opts.jobId
    ? sql`id = ${opts.jobId} AND user_id = ${opts.workspaceId ?? ""} AND kind = 'scrape' AND status = 'queued'`
    : sql`id = (SELECT id FROM jobs WHERE status = 'queued' AND kind = 'scrape' ORDER BY created_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED) AND status = 'queued'`;
  const res = await db.execute(sql`
    UPDATE jobs SET status = 'running', started_at = now() WHERE ${pick}
    RETURNING id, user_id, agent_id, params
  `);
  const r = res.rows?.[0] as Record<string, unknown> | undefined;
  if (!r) return null;
  return { id: String(r.id), userId: String(r.user_id), agentId: String(r.agent_id), params: (r.params ?? {}) as Record<string, unknown> };
}

/** Who owns new leads: the Scout that ran the search. */
export function leadOwnerForTeam(job: ClaimedScrape): string {
  return job.agentId;
}

/**
 * Saves new leads as pending. Skips anyone whose profile URL or email is already in the team's pool.
 * Stops at the target. Returns the new lead ids.
 */
export async function addScrapedLeads(
  workspaceId: string,
  ownerId: string,
  poolAgentIds: string[],
  prospects: Prospect[],
  target: number,
): Promise<{ id: string; name: string; fitReason: string; company: string }[]> {
  if (!db || prospects.length === 0) return [];
  const existing = await db
    .select({ url: leads.profileUrl, email: leads.email })
    .from(leads)
    .where(and(eq(leads.userId, workspaceId), inArray(leads.agentId, poolAgentIds)));
  const urls = new Set(existing.map((e) => (e.url ?? "").replace(/\/$/, "").toLowerCase()).filter(Boolean));
  const emails = new Set(existing.map((e) => e.email.toLowerCase()).filter(Boolean));
  const fresh: Prospect[] = [];
  for (const p of prospects) {
    if (fresh.length >= target) break;
    const u = p.profileUrl.replace(/\/$/, "").toLowerCase();
    if (urls.has(u) || (p.email && emails.has(p.email))) continue;
    urls.add(u);
    if (p.email) emails.add(p.email);
    fresh.push(p);
  }
  if (fresh.length === 0) return [];
  const rows = await db
    .insert(leads)
    .values(
      fresh.map((p) => ({
        userId: workspaceId,
        agentId: ownerId,
        name: p.name,
        title: p.title,
        company: p.company,
        email: p.email,
        status: "new",
        score: 0,
        source: "scrape",
        review: "pending",
        profileUrl: p.profileUrl,
        platform: p.platform,
        fitReason: p.fitReason,
      })),
    )
    .returning({ id: leads.id, name: leads.name, fitReason: leads.fitReason, company: leads.company });
  await db.insert(activity).values({
    userId: workspaceId,
    agentId: ownerId,
    type: "lead_added",
    text: `found ${rows.length} new ${rows.length === 1 ? "lead" : "leads"} to review`,
  });
  return rows;
}

/** A short line on what the workspace sells, so sellers of the same thing can be dropped. */
async function sellingLine(workspaceId: string): Promise<string> {
  if (!db) return "";
  const rows = await db
    .select({ name: products.name, category: products.category })
    .from(products)
    .where(eq(products.userId, workspaceId))
    .limit(8);
  return rows.map((r) => (r.category ? `${r.name} (${r.category})` : r.name)).join(", ");
}

/** Runs one claimed search to the end, within 45 s. Never throws. */
export async function runScrape(job: ClaimedScrape): Promise<void> {
  const counts = { leadsFound: 0, sources: 0, dropped: 0 };
  const leadIds: string[] = [];
  let summary = "";
  const log = createStepLog((steps) => writeJobResult(job.id, { ...counts, leadIds, summary, steps }));
  const result = () => ({ ...counts, leadIds, summary, steps: log.steps() });

  const work = async () => {
    const agent = await loadAgent(job.userId, job.agentId);
    if (!agent || agent.paused || agent.removed) throw new UserFacingError(ERROR_TEXT.pausedOrGone);
    if (!isAIConfigured()) throw new UserFacingError(AI_NOT_SET_UP);
    if (!isSearchConfigured()) throw new UserFacingError(ERROR_TEXT.searchNotSetUp);
    const p = job.params ?? {};
    const instruction = String(p.instruction ?? "").trim();
    const target = targetOf(p.target);
    const teamId = typeof p.teamId === "string" ? p.teamId : null;

    log.start("plan", "Planning the search");
    const plan = await planSearch(instruction);
    const specs = buildSearches(plan, target);
    const where = plan.mode === "fit" ? "LinkedIn" : plan.platform ? plan.platform[0].toUpperCase() + plan.platform.slice(1) : "Facebook and Reddit";
    log.done("plan", `Planned ${specs.length} ${specs.length === 1 ? "search" : "searches"} on ${where}`, plan.queries.join(" · "));

    log.start("search", "Searching the web");
    const found = await runSearches(specs);
    if (found.failed) console.error("[scrape] searches failed:", found.errors.join(" | ").slice(0, 600));
    if (found.failed === specs.length) {
      throw new UserFacingError(
        /HTTP 40[13]/.test(found.errors.join(" "))
          ? "Lead search couldn't sign in to Firecrawl. Check the Firecrawl API key."
          : /HTTP 402/.test(found.errors.join(" "))
            ? "Firecrawl says the account is out of credits. Add credits on firecrawl.dev, then try again."
            : ERROR_TEXT.searchFailed,
      );
    }
    counts.sources = found.sources.length;
    for (const s of found.sources.slice(0, SHOW_SOURCES)) log.item("search", { title: s.title || s.url, meta: s.description.slice(0, 120), url: s.url, kind: "source" });
    if (found.sources.length > SHOW_SOURCES) {
      const st = log.steps().find((x) => x.id === "search");
      if (st) st.more = found.sources.length - SHOW_SOURCES;
    }
    log.done("search", `Found ${found.sources.length} ${found.sources.length === 1 ? "source" : "sources"}`);

    log.start("gate", "Checking each source");
    const gate = await gateSources(found.sources, plan.mode, instruction, await sellingLine(job.userId));
    counts.dropped = gate.dropped.length;
    for (const d of gate.dropped.slice(0, SHOW_DROPPED)) log.item("gate", { title: d.source.title || d.source.url, meta: d.why, url: d.source.url, kind: "dropped" });
    if (gate.dropped.length > SHOW_DROPPED) {
      const st = log.steps().find((x) => x.id === "gate");
      if (st) st.more = gate.dropped.length - SHOW_DROPPED;
    }
    log.done("gate", `Kept ${gate.kept.length}, dropped ${gate.dropped.length}`, "Sellers, competitors and job seekers are dropped.");

    log.start("extract", "Picking out leads");
    const prospects = await extractProspects(instruction, plan, gate.kept, target);
    for (const pr of prospects.slice(0, SHOW_ITEMS)) log.item("extract", { title: pr.name, meta: pr.fitReason, url: pr.profileUrl, kind: "source" });
    log.done("extract", `Picked ${prospects.length} possible ${prospects.length === 1 ? "lead" : "leads"}`);

    log.start("save", "Saving new leads");
    const { agentIds } = await poolOf(job.userId, agent.id, teamId);
    const saved = await addScrapedLeads(job.userId, leadOwnerForTeam(job), agentIds, prospects, target);
    counts.leadsFound = saved.length;
    for (const s of saved) leadIds.push(s.id);
    for (const s of saved.slice(0, SHOW_ITEMS)) log.item("save", { title: s.name, meta: s.fitReason || s.company, kind: "done" });
    const short =
      saved.length < target
        ? saved.length === 0
          ? "I found no new leads for that search. Try again with more detail, for example the industry, the company size or the location."
          : `You asked for ${target}. This search found no more new people who fit. Try a wider search for more.`
        : undefined;
    log.done("save", `${saved.length} new ${saved.length === 1 ? "lead" : "leads"} saved`, short);
    summary = `${counts.sources} sources · ${counts.dropped} dropped · ${counts.leadsFound} leads`;
  };

  try {
    await withDeadline(work(), SCRAPE_DEADLINE_MS);
    await log.flush();
    await finishJob(job.id, result());
  } catch (err) {
    console.error(`[scrape] job ${job.id} failed:`, err instanceof Error ? err.message : err);
    await log.flush();
    const msg = err instanceof UserFacingError ? err.message : ERROR_TEXT.searchFailed;
    await failJob(job.id, msg, result());
  }
  // A search started from a team chat reports back there.
  if (typeof job.params?.chatTeamId === "string") await postJobResult(job.id);
}

/** Cron: one queued search from any workspace (up to 3 tries to claim one). */
export async function drainScrape(): Promise<{ ran: number; reaped: number }> {
  const reaped = await reapAndReport();
  for (let i = 0; i < 3; i++) {
    const job = await claimScrape({});
    if (!job) continue;
    await runScrape(job);
    return { ran: 1, reaped };
  }
  return { ran: 0, reaped };
}
