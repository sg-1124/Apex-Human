/** Derived agent facts. Status is derived from live jobs, never read from `agents.status`. Pure. */
import { capLabel } from "@/lib/agentTypes";
import type { LiveStatus } from "@/lib/visuals";

export type AgentLike = {
  id: string;
  name: string;
  role: string;
  goal: string;
  type: string;
  capabilities: string[];
  char: number | null;
};

export type ConfigLike = {
  agentId: string;
  role: string | null;
  goal: string | null;
  settings: Record<string, Record<string, unknown>> | null;
} | null;

export type LiveJob = { agentId: string; kind: string; status: string; leadCount?: number };

/** Edits in agent_config win over the base values. */
export function effectiveAgent<A extends AgentLike>(agent: A, config: ConfigLike) {
  return {
    ...agent,
    role: config?.role ?? agent.role,
    goal: config?.goal ?? agent.goal,
    settings: (config?.settings ?? {}) as Record<string, Record<string, unknown>>,
  };
}

/** Ask/Auto lives in settings[cap].mode. Only "auto" is Auto; anything else (or missing) is Ask. */
export function capMode(settings: Record<string, Record<string, unknown>> | null | undefined, cap: string) {
  return settings?.[cap]?.mode === "auto" ? "auto" : "ask";
}

/** A live job → working "{capability} · N leads"; paused → waiting "Paused"; else idle "Idle". */
export function agentNow(agentId: string, paused: boolean, jobs: LiveJob[]): { status: LiveStatus; task: string } {
  const live = jobs.find((j) => j.agentId === agentId && (j.status === "running" || j.status === "queued"));
  if (live) {
    const n = live.leadCount ?? 0;
    return { status: "working", task: `${capLabel(live.kind)} · ${n} ${n === 1 ? "lead" : "leads"}` };
  }
  if (paused) return { status: "waiting", task: "Paused" };
  return { status: "idle", task: "Idle" };
}

export function liveAgentCount(agentIds: string[], jobs: LiveJob[]): number {
  return agentIds.filter((id) => jobs.some((j) => j.agentId === id && (j.status === "running" || j.status === "queued")))
    .length;
}

export type KpiLead = { status: string; score: number; review: string };
export type TeamKpis = { meetings: number; pipeline: number; leads: number; avgScore: number | null };

const PIPELINE = new Set(["contacted", "engaged", "replied"]);

/**
 * Team numbers from the members' leads. Only accepted leads count.
 * In pipeline = contacted, engaged or replied. Avg lead score is null with no leads.
 */
export function teamKpis(leads: KpiLead[], meetings: number): TeamKpis {
  const accepted = leads.filter((l) => l.review === "accepted");
  const total = accepted.reduce((sum, l) => sum + (Number.isFinite(l.score) ? l.score : 0), 0);
  return {
    meetings: Math.max(0, meetings | 0),
    pipeline: accepted.filter((l) => PIPELINE.has(l.status)).length,
    leads: accepted.length,
    avgScore: accepted.length ? Math.round(total / accepted.length) : null,
  };
}

export type MeetingSettings = {
  type: string;
  duration: number;
  windowStart: number;
  windowEnd: number;
  weekdaysOnly: boolean;
};

/** book-meeting settings with defaults. weekdaysOnly is on unless explicitly false. */
export function meetingSettings(raw: Record<string, unknown> | undefined): MeetingSettings {
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return {
    type: typeof raw?.type === "string" && raw.type.trim() ? raw.type : "Meeting",
    duration: num(raw?.duration, 30),
    windowStart: num(raw?.windowStart, 9),
    windowEnd: num(raw?.windowEnd, 17),
    weekdaysOnly: raw?.weekdaysOnly !== false,
  };
}
