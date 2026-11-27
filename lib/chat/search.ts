import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { capMode } from "@/lib/agents/derive";
import { db } from "@/lib/db";
import { jobs, leads, products } from "@/lib/db/schema";
import { enqueueJob } from "@/lib/jobs/store";
import type { ActResult } from "./act";
import {
  ANY_PRODUCT,
  askText,
  decodeBrief,
  encodeCard,
  instructionOf,
  missing,
  readyText,
  withDefaults,
  type Brief,
} from "./scrapeBrief";
import type { TeamContext } from "./team";
import { marker } from "./thread";

export const NO_CATALOG =
  "You have no products in your catalog yet. Add them on the Products page, and I will look for people who need them.";
export const SEARCH_START = "Okay, starting the search now. I will post the results here.";

async function catalogOf(workspaceId: string) {
  if (!db) return [];
  return db
    .select({ name: products.name, description: products.description })
    .from(products)
    .where(eq(products.userId, workspaceId))
    .orderBy(asc(products.createdAt))
    .limit(200);
}

/**
 * One step of a chat search: ask for what is missing (a questions card), or, with a full brief,
 * ask Proceed (Ask) or start at once (Auto).
 */
export async function searchStep(opts: {
  workspaceId: string;
  accountId: string;
  ctx: TeamContext;
  agentId: string;
  brief: Brief;
  poolTeamId?: string;
  /** The user's words: a product named in them is used. */
  message?: string;
}): Promise<ActResult> {
  const { workspaceId, accountId, ctx, agentId } = opts;
  const catalog = await catalogOf(workspaceId);
  if (catalog.length === 0) return { lines: [{ who: agentId, text: NO_CATALOG }] };

  let b: Brief = { ...opts.brief };
  if (!b.product && opts.message) {
    const said = opts.message.toLowerCase();
    const named = catalog.find((c) => c.name.length >= 3 && said.includes(c.name.toLowerCase()));
    if (named) {
      b = { ...b, product: named.name, productDesc: named.description };
      // Keep the product name out of "who to look for".
      const cut = b.what.toLowerCase().indexOf(named.name.toLowerCase());
      if (cut >= 0) b.what = b.what.slice(0, cut).replace(/\s+(for|to sell|selling)\s*$/i, "").trim();
    }
  }
  if (catalog.length === 1 && !b.product) b = { ...b, product: catalog[0].name, productDesc: catalog[0].description };
  if (b.product && b.product !== ANY_PRODUCT && !b.productDesc) {
    const p = catalog.find((c) => c.name.toLowerCase() === b.product.toLowerCase());
    if (p) b = { ...b, product: p.name, productDesc: p.description };
  }
  b = withDefaults(b);
  const need = missing(b, catalog.length);
  if (need.length) {
    const next = { ...b, asks: b.asks + 1 };
    const card = encodeCard({ b: next, p: need.includes("product") ? catalog.slice(0, 6).map((c) => c.name) : [] });
    return { lines: [{ who: agentId, text: `${askText(need, b.asks === 0)}${marker("scrape", card)}` }] };
  }

  const agent = ctx.members.find((m) => m.id === agentId) ?? ctx.others.find((o) => o.id === agentId);
  const settings = agent && "settings" in agent ? (agent as { settings: Record<string, Record<string, unknown>> }).settings : {};
  const auto = capMode(settings, "scrape") === "auto";
  const res = await enqueueJob(workspaceId, accountId, {
    agentId,
    kind: "scrape",
    instruction: instructionOf(b),
    target: b.count ?? 10,
    teamId: opts.poolTeamId ?? ctx.team.id,
    ask: !auto,
    extra: { chatTeamId: ctx.team.id, runId: randomUUID(), brief: b, pod: true },
  });
  if (!res.ok) return { lines: [{ who: agentId, text: res.error }] };
  if (!auto) return { lines: [{ who: agentId, text: `${readyText(b)}${marker("approve", res.jobId)}` }] };
  return { lines: [{ who: agentId, text: `${SEARCH_START}${marker("run", res.jobId)}` }], follow: res.jobId };
}

/** The team's leads for the /lead picker: accepted and waiting ones, best score first. */
export async function teamLeadOptions(workspaceId: string, agentIds: string[]) {
  if (!db || agentIds.length === 0) return [];
  return db
    .select({ id: leads.id, name: leads.name, company: leads.company, review: leads.review })
    .from(leads)
    .where(and(eq(leads.userId, workspaceId), inArray(leads.agentId, agentIds), inArray(leads.review, ["accepted", "pending"])))
    .orderBy(desc(leads.score), desc(leads.createdAt))
    .limit(300);
}

/** Leads for the new leads card, in the order given. */
export async function chatLeads(workspaceId: string, ids: string[]) {
  if (!db || ids.length === 0) return [];
  const rows = await db
    .select({
      id: leads.id,
      name: leads.name,
      title: leads.title,
      company: leads.company,
      fitReason: leads.fitReason,
      platform: leads.platform,
      profileUrl: leads.profileUrl,
      review: leads.review,
      email: leads.email,
      research: leads.research,
      createdAt: leads.createdAt,
    })
    .from(leads)
    .where(and(eq(leads.userId, workspaceId), inArray(leads.id, ids)));
  return ids.map((id) => rows.find((r) => r.id === id)).filter((r): r is (typeof rows)[number] => Boolean(r));
}

/** The brief of this team's last chat search, for "look for more". */
export async function lastBrief(workspaceId: string, teamId: string): Promise<Brief | null> {
  if (!db) return null;
  const [j] = await db
    .select({ params: jobs.params })
    .from(jobs)
    .where(and(eq(jobs.userId, workspaceId), eq(jobs.kind, "scrape"), sql`${jobs.params}->>'chatTeamId' = ${teamId}`))
    .orderBy(desc(jobs.createdAt))
    .limit(1);
  const raw = j?.params?.brief;
  return raw ? decodeBrief(encodeURIComponent(JSON.stringify(raw))) : null;
}
