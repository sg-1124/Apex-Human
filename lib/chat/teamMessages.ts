import "server-only";
import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { jobs, messages } from "@/lib/db/schema";
import { DAY_MS } from "@/lib/jobs/limits";
import { inAccountWorkspaces } from "@/lib/workspaces/scope";
import type { ThreadMsg } from "./thread";

/** A team chat's rows have agent_id = the team id. who = "me", "system" or the speaking agent's id. */

export type MessageRow = { id: number; who: string; text: string; createdAt: Date };

const cols = { id: messages.id, who: messages.who, text: messages.text, createdAt: messages.createdAt };

export async function postTeamMessage(workspaceId: string, teamId: string, who: string, text: string): Promise<MessageRow | null> {
  if (!db || !text.trim()) return null;
  const [row] = await db.insert(messages).values({ userId: workspaceId, agentId: teamId, who, text }).returning(cols);
  return row ?? null;
}

/** Posts once: when a message with this ⟦job:id⟧ marker exists already, nothing is posted. */
export async function postJobMessageOnce(
  workspaceId: string,
  teamId: string,
  who: string,
  jobId: string,
  text: string,
): Promise<MessageRow | null> {
  if (!db) return null;
  const tag = `⟦job:${jobId}⟧`;
  const [seen] = await db
    .select({ id: messages.id })
    .from(messages)
    .where(and(eq(messages.userId, workspaceId), eq(messages.agentId, teamId), sql`position(${tag} in ${messages.text}) > 0`))
    .limit(1);
  if (seen) return null;
  return postTeamMessage(workspaceId, teamId, who, `${text}${tag}`);
}

/** The thread, oldest first. With afterId, only newer rows. At most 300 rows. */
export async function listTeamMessages(workspaceId: string, teamId: string, afterId = 0): Promise<ThreadMsg[]> {
  if (!db) return [];
  if (afterId > 0) {
    return db
      .select(cols)
      .from(messages)
      .where(and(eq(messages.userId, workspaceId), eq(messages.agentId, teamId), gt(messages.id, afterId)))
      .orderBy(asc(messages.id))
      .limit(300);
  }
  const rows = await db
    .select(cols)
    .from(messages)
    .where(and(eq(messages.userId, workspaceId), eq(messages.agentId, teamId)))
    .orderBy(desc(messages.id))
    .limit(300);
  return rows.reverse();
}

/** The last n rows, oldest first (for the agent's memory of the conversation). */
export async function recentTeamMessages(workspaceId: string, teamId: string, n = 10): Promise<MessageRow[]> {
  if (!db) return [];
  const rows = await db
    .select(cols)
    .from(messages)
    .where(and(eq(messages.userId, workspaceId), eq(messages.agentId, teamId)))
    .orderBy(desc(messages.id))
    .limit(n);
  return rows.reverse();
}

/** The user's chat messages in the last 24 h, across every workspace of the account. */
export async function userMessagesToday(accountId: string): Promise<number> {
  if (!db) return 0;
  const ws = await inAccountWorkspaces(accountId);
  if (ws.length === 0) return 0;
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(messages)
    .where(and(inArray(messages.userId, ws), eq(messages.who, "me"), gt(messages.createdAt, new Date(Date.now() - DAY_MS))));
  return row?.n ?? 0;
}

/** Deletes the thread for good, and cancels the team's waiting steps. */
export async function clearTeamChat(workspaceId: string, teamId: string): Promise<void> {
  if (!db) return;
  await db.batch([
    db.delete(messages).where(and(eq(messages.userId, workspaceId), eq(messages.agentId, teamId))),
    db
      .update(jobs)
      .set({ status: "dismissed", finishedAt: new Date() })
      .where(
        and(
          eq(jobs.userId, workspaceId),
          inArray(jobs.status, ["needs_approval", "queued"]),
          sql`(${jobs.params}->>'teamId' = ${teamId} OR ${jobs.params}->>'chatTeamId' = ${teamId})`,
        ),
      ),
  ]);
}
