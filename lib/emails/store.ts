import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { leads, outreachDrafts } from "@/lib/db/schema";

type Result = { ok: true } | { ok: false; error: string };

const NO_DB = "The app's storage isn't connected.";
const GONE = "This draft was deleted. Refresh the page.";
const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

export type DraftRow = {
  id: string;
  agentId: string;
  leadId: string;
  leadName: string;
  company: string;
  email: string;
  profileUrl: string | null;
  platform: string | null;
  subject: string;
  body: string;
  rationale: string;
  status: string;
  createdAt: Date;
  sentAt: Date | null;
};

/** Every draft that is not discarded, newest first. */
export async function listDrafts(workspaceId: string): Promise<DraftRow[]> {
  if (!db) return [];
  return db
    .select({
      id: outreachDrafts.id,
      agentId: outreachDrafts.agentId,
      leadId: outreachDrafts.leadId,
      leadName: leads.name,
      company: leads.company,
      email: leads.email,
      profileUrl: leads.profileUrl,
      platform: leads.platform,
      subject: outreachDrafts.subject,
      body: outreachDrafts.body,
      rationale: outreachDrafts.rationale,
      status: outreachDrafts.status,
      createdAt: outreachDrafts.createdAt,
      sentAt: outreachDrafts.sentAt,
    })
    .from(outreachDrafts)
    .innerJoin(leads, eq(outreachDrafts.leadId, leads.id))
    .where(and(eq(outreachDrafts.userId, workspaceId), eq(outreachDrafts.dismissed, false)))
    .orderBy(desc(outreachDrafts.createdAt))
    .limit(500);
}

/**
 * In one statement: the draft becomes sent, the lead moves from new to contacted
 * (other stages stay), and the activity "Sent "{subject}"" is saved.
 */
export async function markDraftSent(workspaceId: string, draftId: string): Promise<Result> {
  if (!db) return { ok: false, error: NO_DB };
  if (!isId(draftId)) return { ok: false, error: GONE };
  const res = await db.execute(sql`
    WITH d AS (
      UPDATE outreach_drafts SET status = 'sent', sent_at = now()
      WHERE user_id = ${workspaceId} AND id = ${draftId} AND status <> 'sent' AND dismissed = false
      RETURNING lead_id, agent_id, subject
    ),
    l AS (
      UPDATE leads SET status = 'contacted', updated_at = now()
      WHERE user_id = ${workspaceId} AND id IN (SELECT lead_id FROM d) AND status = 'new'
      RETURNING id
    )
    INSERT INTO activity (user_id, agent_id, type, lead_id, text)
    SELECT ${workspaceId}, agent_id, 'email_sent', lead_id, 'Sent "' || subject || '"' FROM d
    RETURNING id
  `);
  if ((res.rows?.length ?? 0) > 0) return { ok: true };
  return { ok: false, error: "This draft was already sent or discarded. Refresh the page." };
}

/** Hides the draft. Counts still include it, and the lead can be drafted again. */
export async function discardDraft(workspaceId: string, draftId: string): Promise<Result> {
  if (!db) return { ok: false, error: NO_DB };
  if (!isId(draftId)) return { ok: false, error: GONE };
  const rows = await db
    .update(outreachDrafts)
    .set({ dismissed: true })
    .where(and(eq(outreachDrafts.userId, workspaceId), eq(outreachDrafts.id, draftId)))
    .returning({ id: outreachDrafts.id });
  return rows.length ? { ok: true } : { ok: false, error: GONE };
}

/** Hides every sent draft from the list. */
export async function clearSentDrafts(workspaceId: string): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  if (!db) return { ok: false, error: NO_DB };
  const rows = await db
    .update(outreachDrafts)
    .set({ dismissed: true })
    .where(and(eq(outreachDrafts.userId, workspaceId), eq(outreachDrafts.status, "sent"), eq(outreachDrafts.dismissed, false)))
    .returning({ id: outreachDrafts.id });
  return { ok: true, count: rows.length };
}
