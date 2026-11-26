import "server-only";
import { and, eq, sql } from "drizzle-orm";
import type { AssessResult } from "@/lib/ai/assess";
import { tierOf } from "@/lib/ai/engineTypes";
import type { MatchHit } from "@/lib/ai/match";
import type { OutreachResult } from "@/lib/ai/outreach";
import type { ProposalResult } from "@/lib/ai/proposal";
import type { QualifyResult } from "@/lib/ai/qualify";
import { db } from "@/lib/db";
import { activity, leads, matches, proposals, type LeadResearch } from "@/lib/db/schema";
import { ensureFitReason } from "@/lib/leads/fit";
import type { WorkLead } from "./pool";

/** Writes the engines' results. Multi-step writes run as one batch (one transaction on Neon HTTP). */

type Ctx = { workspaceId: string; agentId: string };

const leadWhere = (c: Ctx, leadId: string) => and(eq(leads.userId, c.workspaceId), eq(leads.id, leadId));

export async function applyResearchResult(c: Ctx, lead: WorkLead, r: LeadResearch): Promise<void> {
  if (!db) return;
  await db.batch([
    db.update(leads).set({ research: r, updatedAt: new Date() }).where(leadWhere(c, lead.id)),
    db.insert(activity).values({
      userId: c.workspaceId,
      agentId: c.agentId,
      type: "lead_researched",
      leadId: lead.id,
      text: `researched ${lead.name}${lead.company ? ` (${lead.company})` : ""}`,
    }),
  ]);
}

export async function applyQualifyResult(c: Ctx, lead: WorkLead, r: QualifyResult): Promise<void> {
  if (!db) return;
  const fit = ensureFitReason(lead.fitReason, r.reason);
  await db.batch([
    db
      .update(leads)
      .set({ score: r.score, qualifiedAt: new Date(), updatedAt: new Date(), ...(fit ? { fitReason: fit } : {}) })
      .where(leadWhere(c, lead.id)),
    db.insert(activity).values({
      userId: c.workspaceId,
      agentId: c.agentId,
      type: "lead_qualified",
      leadId: lead.id,
      text: `scored ${lead.name} ${r.score} (${tierOf(r.score)})`,
    }),
  ]);
}

/** Fail-open results accept at 50 and keep the old fit reason. */
export async function applyAssessResult(c: Ctx, lead: WorkLead, r: AssessResult): Promise<void> {
  if (!db) return;
  const review = r.accept ? "accepted" : "dismissed";
  const fit = !r.failedOpen && r.reason ? { fitReason: r.reason.slice(0, 300) } : {};
  await db.batch([
    db
      .update(leads)
      .set({ review, score: r.score, updatedAt: new Date(), ...fit })
      .where(and(leadWhere(c, lead.id), eq(leads.review, "pending"))),
    db.insert(activity).values({
      userId: c.workspaceId,
      agentId: c.agentId,
      type: "lead_assessed",
      leadId: lead.id,
      text: `${r.accept ? "accepted" : "dismissed"} ${lead.name}${r.reason ? `: ${r.reason}` : ""}`,
    }),
  ]);
}

/** Replaces the lead's matches and sets matched_at. */
export async function applyMatchResult(c: Ctx, lead: WorkLead, hits: MatchHit[]): Promise<void> {
  if (!db) return;
  const del = db.delete(matches).where(and(eq(matches.userId, c.workspaceId), eq(matches.leadId, lead.id)));
  const mark = db.update(leads).set({ matchedAt: new Date(), updatedAt: new Date() }).where(leadWhere(c, lead.id));
  if (hits.length === 0) {
    await db.batch([del, mark]);
    return;
  }
  await db.batch([
    del,
    db.insert(matches).values(
      hits.map((h) => ({ userId: c.workspaceId, agentId: c.agentId, leadId: lead.id, productId: h.productId, score: h.score, reason: h.reason })),
    ),
    mark,
  ]);
}

/**
 * Saves the draft, the lead's score and the activity in one statement.
 * When the lead already has a live draft (another run got there first), nothing is written.
 * Does not change the lead's stage. Returns true when a draft was saved.
 */
export async function applyOutreachResult(c: Ctx, lead: WorkLead, r: OutreachResult): Promise<boolean> {
  if (!db) return false;
  const text = `drafted "${r.subject}" for ${lead.name}`;
  const res = await db.execute(sql`
    WITH d AS (
      INSERT INTO outreach_drafts (user_id, agent_id, lead_id, subject, body, rationale)
      VALUES (${c.workspaceId}, ${c.agentId}, ${lead.id}, ${r.subject}, ${r.body}, ${r.rationale})
      ON CONFLICT DO NOTHING
      RETURNING id, lead_id
    ),
    u AS (
      UPDATE leads SET score = ${r.score}, updated_at = now()
      WHERE user_id = ${c.workspaceId} AND id IN (SELECT lead_id FROM d)
      RETURNING id
    )
    INSERT INTO activity (user_id, agent_id, type, lead_id, text)
    SELECT ${c.workspaceId}, ${c.agentId}, 'email_drafted', lead_id, ${text} FROM d
    RETURNING id
  `);
  return (res.rows?.length ?? 0) > 0;
}

/** Saves the proposal unless the lead already has one. Returns true when saved. */
export async function applyProposalResult(c: Ctx, lead: WorkLead, r: ProposalResult): Promise<boolean> {
  if (!db) return false;
  const rows = await db
    .insert(proposals)
    .values({ userId: c.workspaceId, agentId: c.agentId, leadId: lead.id, title: r.title, body: r.body, products: r.productsUsed })
    .onConflictDoNothing()
    .returning({ id: proposals.id });
  return rows.length > 0;
}
