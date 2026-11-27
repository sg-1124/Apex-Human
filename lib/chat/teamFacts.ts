import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { tierOf } from "@/lib/ai/engineTypes";
import { db } from "@/lib/db";
import { leads, meetings, outreachDrafts, proposals } from "@/lib/db/schema";
import { STAGE_LABEL } from "@/lib/leads/types";

export const FACTS_MAX = 3000;

/**
 * Real numbers about the team's book, for answering questions: counts by review and tier,
 * drafts, proposals, meetings, the top 8 leads and any lead named in the question. At most 3000 characters.
 */
export async function teamFacts(workspaceId: string, agentIds: string[], question: string): Promise<string> {
  if (!db || agentIds.length === 0) return "The team has no agents, so it has no leads yet.";
  const inTeam = and(eq(leads.userId, workspaceId), inArray(leads.agentId, agentIds));
  const [all, drafts, props, meets] = await Promise.all([
    db
      .select({ name: leads.name, company: leads.company, title: leads.title, score: leads.score, status: leads.status, review: leads.review, fitReason: leads.fitReason, research: leads.research })
      .from(leads)
      .where(inTeam)
      .orderBy(desc(leads.score), desc(leads.createdAt))
      .limit(500),
    db
      .select({ status: outreachDrafts.status, dismissed: outreachDrafts.dismissed, n: sql<number>`count(*)::int` })
      .from(outreachDrafts)
      .where(and(eq(outreachDrafts.userId, workspaceId), inArray(outreachDrafts.agentId, agentIds)))
      .groupBy(outreachDrafts.status, outreachDrafts.dismissed),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(proposals)
      .where(and(eq(proposals.userId, workspaceId), inArray(proposals.agentId, agentIds))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(meetings)
      .where(and(eq(meetings.userId, workspaceId), inArray(meetings.agentId, agentIds))),
  ]);
  const accepted = all.filter((l) => l.review === "accepted");
  const pending = all.filter((l) => l.review === "pending").length;
  const dismissed = all.filter((l) => l.review === "dismissed").length;
  const tiers = { Hot: 0, Warm: 0, Cold: 0, "Not scored": 0 } as Record<string, number>;
  for (const l of accepted) tiers[tierOf(l.score)]++;
  const toSend = drafts.filter((d) => d.status !== "sent" && !d.dismissed).reduce((s, d) => s + d.n, 0);
  const sent = drafts.filter((d) => d.status === "sent").reduce((s, d) => s + d.n, 0);
  const line = (l: (typeof all)[number]) =>
    `- ${l.name}${l.title ? `, ${l.title}` : ""}${l.company ? ` at ${l.company}` : ""}: ${l.score ? `${l.score} (${tierOf(l.score)})` : "not scored"}, ${STAGE_LABEL[l.status] ?? l.status}${l.fitReason ? `. Fit: ${l.fitReason}` : ""}`;

  const q = question.toLowerCase();
  const named = all.filter((l) => {
    const parts = [l.name, l.company].filter(Boolean).map((s) => s.toLowerCase());
    return parts.some((p) => p.length >= 3 && q.includes(p.split(/\s+/)[0]));
  });

  const out = [
    `Accepted leads (the book): ${accepted.length}. Hot ${tiers.Hot}, warm ${tiers.Warm}, cold ${tiers.Cold}, not scored ${tiers["Not scored"]}.`,
    `Waiting for review: ${pending}. Dismissed: ${dismissed}.`,
    `Researched: ${accepted.filter((l) => l.research).length}.`,
    `Email drafts to send: ${toSend}. Sent: ${sent}. Proposals: ${props[0]?.n ?? 0}. Meetings booked: ${meets[0]?.n ?? 0}.`,
    accepted.length ? `Top leads:\n${accepted.slice(0, 8).map(line).join("\n")}` : "",
    named.length
      ? `Leads named in the question:\n${named
          .slice(0, 4)
          .map((l) => `${line(l)}${l.research?.summary ? `. Research: ${l.research.summary}` : ""}`)
          .join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
  return out.slice(0, FACTS_MAX);
}
