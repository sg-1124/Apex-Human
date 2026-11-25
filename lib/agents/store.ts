import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { agentType, firstSentence, isCapabilityId } from "@/lib/agentTypes";
import { db } from "@/lib/db";
import { agentConfig, agentStates, agents, leads, outreachDrafts } from "@/lib/db/schema";
import { AGENT_COLOR, AGENT_ID_RE } from "@/lib/visuals";

export type NewAgentInput = {
  id: string;
  name: string;
  type: string;
  capabilities: string[];
  char: number | null;
  goal: string;
};

export type ConfigPatch = {
  role?: string | null;
  goal?: string | null;
  settings?: Record<string, Record<string, unknown>> | null;
};

type Result = { ok: true } | { ok: false; error: string };

const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

/** Checks and cleans a new agent. Returns the row to insert, or an error. */
export function cleanNewAgent(input: NewAgentInput): { row: typeof agents.$inferInsert } | { error: string } {
  const name = String(input?.name ?? "").trim().slice(0, 60);
  if (!name) return { error: "A name is required." };
  if (!AGENT_ID_RE.test(String(input?.id ?? ""))) return { error: "That agent id isn't valid." };
  const type = agentType(String(input?.type ?? ""));
  if (!type) return { error: "Pick an agent type." };

  const caps =
    type.id === "custom"
      ? Array.from(new Set((input.capabilities ?? []).filter((c) => isCapabilityId(c))))
      : [...type.capabilities];
  const char = typeof input.char === "number" && input.char >= 0 && input.char <= 3 ? Math.floor(input.char) : null;

  return {
    row: {
      userId: "", // set by the caller
      id: input.id,
      name,
      initials: initialsOf(name),
      role: type.label,
      color: AGENT_COLOR,
      status: "idle",
      task: "Ready for work",
      score: 0,
      goal: firstSentence(String(input.goal ?? "")).slice(0, 300),
      char,
      type: type.id,
      capabilities: caps,
    },
  };
}

export async function insertAgent(workspaceId: string, input: NewAgentInput): Promise<Result> {
  if (!db) return { ok: false, error: "The app's storage isn't connected." };
  const cleaned = cleanNewAgent(input);
  if ("error" in cleaned) return { ok: false, error: cleaned.error };
  await db.insert(agents).values({ ...cleaned.row, userId: workspaceId });
  return { ok: true };
}

async function agentExists(workspaceId: string, agentId: string) {
  if (!db) return false;
  const [row] = await db
    .select({ id: agents.id })
    .from(agents)
    .where(and(eq(agents.userId, workspaceId), eq(agents.id, agentId)))
    .limit(1);
  return Boolean(row);
}

/** Partial upsert: only the fields given are written; the rest keep their stored values. */
export async function upsertAgentConfig(workspaceId: string, agentId: string, patch: ConfigPatch): Promise<Result> {
  if (!db) return { ok: false, error: "The app's storage isn't connected." };
  if (!(await agentExists(workspaceId, agentId))) return { ok: false, error: "This agent was deleted or the link is wrong." };

  const values: Partial<typeof agentConfig.$inferInsert> = {};
  if (patch.role !== undefined) values.role = patch.role === null ? null : String(patch.role).trim().slice(0, 80) || null;
  if (patch.goal !== undefined) values.goal = patch.goal === null ? null : firstSentence(String(patch.goal)).slice(0, 300);
  if (patch.settings !== undefined) values.settings = patch.settings;
  if (Object.keys(values).length === 0) return { ok: true };

  await db
    .insert(agentConfig)
    .values({ userId: workspaceId, agentId, ...values })
    .onConflictDoUpdate({ target: [agentConfig.userId, agentConfig.agentId], set: values });
  return { ok: true };
}

export async function setAgentPaused(workspaceId: string, agentId: string, paused: boolean): Promise<Result> {
  if (!db) return { ok: false, error: "The app's storage isn't connected." };
  if (!(await agentExists(workspaceId, agentId))) return { ok: false, error: "This agent was deleted or the link is wrong." };
  await db
    .insert(agentStates)
    .values({ userId: workspaceId, agentId, paused })
    .onConflictDoUpdate({ target: [agentStates.userId, agentStates.agentId], set: { paused } });
  return { ok: true };
}

/** Soft delete: agent_states.removed = true. The agents row stays. */
export async function removeAgent(workspaceId: string, agentId: string): Promise<Result> {
  if (!db) return { ok: false, error: "The app's storage isn't connected." };
  if (!(await agentExists(workspaceId, agentId))) return { ok: false, error: "This agent was deleted or the link is wrong." };
  await db
    .insert(agentStates)
    .values({ userId: workspaceId, agentId, removed: true })
    .onConflictDoUpdate({ target: [agentStates.userId, agentStates.agentId], set: { removed: true } });
  return { ok: true };
}

export type AgentStats = Record<string, { leads: number; sent: number; researched: number }>;

/** Real counts per agent: leads owned, drafts marked sent, leads researched. */
export async function agentStats(workspaceId: string): Promise<AgentStats> {
  if (!db) return {};
  const [l, d] = await Promise.all([
    db
      .select({
        agentId: leads.agentId,
        n: sql<number>`count(*)::int`,
        researched: sql<number>`count(${leads.research})::int`,
      })
      .from(leads)
      .where(eq(leads.userId, workspaceId))
      .groupBy(leads.agentId),
    db
      .select({ agentId: outreachDrafts.agentId, n: sql<number>`count(*)::int` })
      .from(outreachDrafts)
      .where(and(eq(outreachDrafts.userId, workspaceId), eq(outreachDrafts.status, "sent")))
      .groupBy(outreachDrafts.agentId),
  ]);
  const out: AgentStats = {};
  for (const r of l) out[r.agentId] = { leads: r.n, sent: 0, researched: r.researched };
  for (const r of d) out[r.agentId] = { ...(out[r.agentId] ?? { leads: 0, researched: 0 }), sent: r.n };
  return out;
}
