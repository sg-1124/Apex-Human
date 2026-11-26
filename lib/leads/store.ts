import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { activity, agentStates, agents, leads, matches, outreachDrafts, products, type LeadResearch } from "@/lib/db/schema";
import { cleanLead, isStage, nextStage, readLeadCSV, type LeadInput } from "./types";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const NO_DB = "The app's storage isn't connected.";
const GONE = "This lead was deleted or the link is wrong.";

export type LeadRow = {
  id: string;
  agentId: string;
  name: string;
  title: string;
  company: string;
  email: string;
  status: string;
  score: number;
  source: string;
  review: string;
  profileUrl: string | null;
  platform: string | null;
  fitReason: string;
  research: LeadResearch | null;
  createdAt: Date;
};

const leadCols = {
  id: leads.id,
  agentId: leads.agentId,
  name: leads.name,
  title: leads.title,
  company: leads.company,
  email: leads.email,
  status: leads.status,
  score: leads.score,
  source: leads.source,
  review: leads.review,
  profileUrl: leads.profileUrl,
  platform: leads.platform,
  fitReason: leads.fitReason,
  research: leads.research,
  createdAt: leads.createdAt,
};

/** The agent, when it exists in this workspace and is not deleted. */
async function liveAgent(workspaceId: string, agentId: string) {
  if (!db) return null;
  const [a] = await db
    .select({ id: agents.id, name: agents.name })
    .from(agents)
    .where(and(eq(agents.userId, workspaceId), eq(agents.id, agentId)))
    .limit(1);
  if (!a) return null;
  const [s] = await db
    .select({ removed: agentStates.removed })
    .from(agentStates)
    .where(and(eq(agentStates.userId, workspaceId), eq(agentStates.agentId, agentId)))
    .limit(1);
  return s?.removed ? null : a;
}

/** Lower-case emails this agent already has. */
export async function knownLeadKeys(workspaceId: string, agentId: string): Promise<Set<string>> {
  if (!db) return new Set();
  const rows = await db
    .select({ email: leads.email })
    .from(leads)
    .where(and(eq(leads.userId, workspaceId), eq(leads.agentId, agentId)));
  return new Set(rows.map((r) => r.email.toLowerCase()));
}

/** Every lead of the workspace: accepted ones (the book) and pending ones (to review). */
export async function listWorkbook(workspaceId: string): Promise<{ active: LeadRow[]; pending: LeadRow[] }> {
  if (!db) return { active: [], pending: [] };
  const rows = await db
    .select(leadCols)
    .from(leads)
    .where(and(eq(leads.userId, workspaceId), inArray(leads.review, ["accepted", "pending"])))
    .orderBy(desc(leads.createdAt));
  return { active: rows.filter((r) => r.review === "accepted"), pending: rows.filter((r) => r.review === "pending") };
}

/** Accepted leads owned by these agents (a team's book). */
export async function listLeadsForAgents(workspaceId: string, agentIds: string[]): Promise<LeadRow[]> {
  if (!db || agentIds.length === 0) return [];
  return db
    .select(leadCols)
    .from(leads)
    .where(and(eq(leads.userId, workspaceId), inArray(leads.agentId, agentIds), eq(leads.review, "accepted")))
    .orderBy(desc(leads.createdAt));
}

export async function addLead(
  workspaceId: string,
  input: Partial<LeadInput> & { agentId?: string },
): Promise<Result<{ lead: LeadRow }>> {
  if (!db) return { ok: false, error: NO_DB };
  if (!String(input?.name ?? "").trim()) return { ok: false, error: "A name is required." };
  const lead = cleanLead(input ?? {});
  if (!lead) return { ok: false, error: "Enter a valid email address." };
  const agent = await liveAgent(workspaceId, String(input?.agentId ?? ""));
  if (!agent) return { ok: false, error: "Pick an agent to own this lead." };
  if ((await knownLeadKeys(workspaceId, agent.id)).has(lead.email)) {
    return { ok: false, error: `${agent.name} already has a lead with this email.` };
  }
  const [row] = await db
    .insert(leads)
    .values({ userId: workspaceId, agentId: agent.id, ...lead, source: "manual", review: "accepted" })
    .returning(leadCols);
  await db.insert(activity).values({
    userId: workspaceId,
    agentId: agent.id,
    type: "lead_added",
    leadId: row.id,
    text: `added ${row.name}${row.company ? ` (${row.company})` : ""}`,
  });
  return { ok: true, lead: row };
}

export async function importLeads(
  workspaceId: string,
  agentId: string,
  csvText: string,
): Promise<Result<{ added: number; duplicates: number; invalid: number; tooMany: boolean; agentName: string }>> {
  if (!db) return { ok: false, error: NO_DB };
  const agent = await liveAgent(workspaceId, agentId);
  if (!agent) return { ok: false, error: "Pick an agent to own these leads." };
  const known = await knownLeadKeys(workspaceId, agent.id);
  const { leads: list, duplicates, invalid, tooMany } = readLeadCSV(String(csvText ?? ""), known);
  if (list.length === 0) {
    return duplicates > 0
      ? { ok: true, added: 0, duplicates, invalid, tooMany, agentName: agent.name }
      : { ok: false, error: "No leads found. The file needs a header row with an email column." };
  }
  const rows = await db
    .insert(leads)
    .values(list.map((l) => ({ userId: workspaceId, agentId: agent.id, ...l, source: "import", review: "accepted" })))
    .returning({ id: leads.id });
  await db.insert(activity).values({
    userId: workspaceId,
    agentId: agent.id,
    type: "lead_added",
    text: `imported ${rows.length} ${rows.length === 1 ? "lead" : "leads"}`,
  });
  return { ok: true, added: rows.length, duplicates, invalid, tooMany, agentName: agent.name };
}

async function findLead(workspaceId: string, leadId: string) {
  if (!db || !/^[0-9a-f-]{36}$/i.test(leadId)) return null;
  const [row] = await db
    .select({ id: leads.id, status: leads.status })
    .from(leads)
    .where(and(eq(leads.userId, workspaceId), eq(leads.id, leadId)))
    .limit(1);
  return row ?? null;
}

export async function setStage(workspaceId: string, leadId: string, stage: string): Promise<Result> {
  if (!db) return { ok: false, error: NO_DB };
  if (!isStage(stage)) return { ok: false, error: "That stage isn't valid." };
  if (!(await findLead(workspaceId, leadId))) return { ok: false, error: GONE };
  await db
    .update(leads)
    .set({ status: stage, updatedAt: new Date() })
    .where(and(eq(leads.userId, workspaceId), eq(leads.id, leadId)));
  return { ok: true };
}

/** Moves a lead one stage on. */
export async function advanceLead(workspaceId: string, leadId: string): Promise<Result<{ stage: string }>> {
  if (!db) return { ok: false, error: NO_DB };
  const lead = await findLead(workspaceId, leadId);
  if (!lead) return { ok: false, error: GONE };
  const next = nextStage(lead.status);
  if (!next) return { ok: false, error: "This lead is already at the last stage." };
  await db
    .update(leads)
    .set({ status: next, updatedAt: new Date() })
    .where(and(eq(leads.userId, workspaceId), eq(leads.id, leadId)));
  return { ok: true, stage: next };
}

/** Accept or dismiss leads. With `ids` = "all", every pending lead. */
export async function reviewLeads(
  workspaceId: string,
  ids: string[] | "all",
  verdict: "accepted" | "dismissed",
): Promise<Result<{ count: number }>> {
  if (!db) return { ok: false, error: NO_DB };
  if (verdict !== "accepted" && verdict !== "dismissed") return { ok: false, error: "That choice isn't valid." };
  const list = ids === "all" ? [] : (Array.isArray(ids) ? ids : []).map(String).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (ids !== "all" && list.length === 0) return { ok: true, count: 0 };
  const which =
    ids === "all"
      ? and(eq(leads.userId, workspaceId), eq(leads.review, "pending"))
      : and(eq(leads.userId, workspaceId), inArray(leads.id, list));
  const rows = await db
    .update(leads)
    .set({ review: verdict, updatedAt: new Date() })
    .where(which)
    .returning({ id: leads.id });
  return { ok: true, count: rows.length };
}

/** Hard delete. Drafts, proposals, matches and meetings go with it. */
export async function deleteLead(workspaceId: string, leadId: string): Promise<Result> {
  if (!db) return { ok: false, error: NO_DB };
  if (!(await findLead(workspaceId, leadId))) return { ok: false, error: GONE };
  await db.delete(leads).where(and(eq(leads.userId, workspaceId), eq(leads.id, leadId)));
  return { ok: true };
}

export type LeadDetail = {
  matches: { productName: string; price: string; score: number; reason: string }[];
  drafts: { id: string; subject: string; body: string; status: string }[];
};

/** Matches and live drafts for the lead details window. */
export async function leadDetail(workspaceId: string, leadId: string): Promise<LeadDetail> {
  if (!db || !(await findLead(workspaceId, leadId))) return { matches: [], drafts: [] };
  const [m, d] = await Promise.all([
    db
      .select({ productName: products.name, price: products.price, score: matches.score, reason: matches.reason })
      .from(matches)
      .innerJoin(products, eq(matches.productId, products.id))
      .where(and(eq(matches.userId, workspaceId), eq(matches.leadId, leadId)))
      .orderBy(desc(matches.score)),
    db
      .select({ id: outreachDrafts.id, subject: outreachDrafts.subject, body: outreachDrafts.body, status: outreachDrafts.status })
      .from(outreachDrafts)
      .where(
        and(eq(outreachDrafts.userId, workspaceId), eq(outreachDrafts.leadId, leadId), eq(outreachDrafts.dismissed, false)),
      )
      .orderBy(desc(outreachDrafts.createdAt)),
  ]);
  return { matches: m, drafts: d };
}
