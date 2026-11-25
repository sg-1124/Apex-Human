import "server-only";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { agentConfig, agentStates, agents, leads, messages, outreachDrafts, teamMembers, teams } from "@/lib/db/schema";
import { EMPTY_WORKSPACE, type Message, type NavCounts, type WorkspaceData } from "./types";

/** Everything the app shell needs for one workspace. Every query filters on the workspace id. */
export async function loadWorkspaceData(workspaceId: string): Promise<WorkspaceData> {
  if (!db) return EMPTY_WORKSPACE;
  const [a, t, c, s, tm, m] = await Promise.all([
    db.select().from(agents).where(eq(agents.userId, workspaceId)).orderBy(asc(agents.createdAt)),
    db.select().from(teams).where(eq(teams.userId, workspaceId)).orderBy(asc(teams.createdAt)),
    db.select().from(agentConfig).where(eq(agentConfig.userId, workspaceId)),
    db.select().from(agentStates).where(eq(agentStates.userId, workspaceId)),
    db.select().from(teamMembers).where(eq(teamMembers.userId, workspaceId)),
    db.select().from(messages).where(eq(messages.userId, workspaceId)).orderBy(asc(messages.id)),
  ]);

  const chats: Record<string, Message[]> = {};
  for (const row of m) (chats[row.agentId] ??= []).push(row);

  return { agents: a, teams: t, config: c, states: s, teamMembers: tm, chats };
}

/** Sidebar badges: leads waiting for review, and drafts not yet sent. */
export async function loadNavCounts(workspaceId: string): Promise<NavCounts> {
  if (!db) return { pendingLeads: 0, unsentDrafts: 0 };
  const [[p], [d]] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(leads)
      .where(and(eq(leads.userId, workspaceId), eq(leads.review, "pending"))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(outreachDrafts)
      .where(
        and(eq(outreachDrafts.userId, workspaceId), ne(outreachDrafts.status, "sent"), eq(outreachDrafts.dismissed, false)),
      ),
  ]);
  return { pendingLeads: p?.n ?? 0, unsentDrafts: d?.n ?? 0 };
}
