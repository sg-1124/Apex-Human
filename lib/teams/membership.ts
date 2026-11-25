/** Team membership, coverage and ids. Pure. */
import { AGENT_TYPES, TEAM_TEMPLATES, capLabel, type AgentTypeId, type CapabilityId } from "@/lib/agentTypes";

export type TeamLike = { id: string; members: string[] };
export type MemberOverride = { teamId: string; members: string[] };

const asSet = (ids: Iterable<string>) => (ids instanceof Set ? ids : new Set(ids));

/** The override list in `team_members` wins over `teams.members`. Deleted agents are left out. */
export function membersOfTeam(team: TeamLike, overrides: MemberOverride[], removed: Iterable<string>): string[] {
  const gone = asSet(removed);
  const over = overrides.find((o) => o.teamId === team.id);
  const list = Array.isArray(over?.members) ? over.members : Array.isArray(team.members) ? team.members : [];
  return Array.from(new Set(list)).filter((id) => !gone.has(id));
}

/** Teams that have this agent as a member. */
export function teamsOfAgent<T extends TeamLike>(
  agentId: string,
  teams: T[],
  overrides: MemberOverride[],
  removed: Iterable<string>,
): T[] {
  const gone = asSet(removed);
  return teams.filter((t) => membersOfTeam(t, overrides, gone).includes(agentId));
}

/** Everyone who shares a team with this agent (not the agent itself). */
export function teammatesOf(agentId: string, teams: TeamLike[], overrides: MemberOverride[], removed: Iterable<string>) {
  const gone = asSet(removed);
  const out = new Set<string>();
  for (const t of teamsOfAgent(agentId, teams, overrides, gone)) {
    for (const id of membersOfTeam(t, overrides, gone)) if (id !== agentId) out.add(id);
  }
  return Array.from(out);
}

/** A team's leads are the leads owned by its members. */
export function leadPoolOf<L extends { agentId: string }>(memberIds: string[], leads: L[]): L[] {
  const ids = new Set(memberIds);
  return leads.filter((l) => ids.has(l.agentId));
}

export type CoverageRow = { cap: CapabilityId; label: string; covered: boolean; soon: boolean };

/** Template capabilities with ✓ / ○. Required ones first, then "soon" ones (listed, not required). */
export function coverageOf(templateId: string, memberCaps: string[][]): CoverageRow[] {
  const tpl = TEAM_TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) return [];
  const have = new Set(memberCaps.flat());
  return [
    ...tpl.required.map((cap) => ({ cap, label: capLabel(cap), covered: have.has(cap), soon: false })),
    ...tpl.soon.map((cap) => ({ cap, label: capLabel(cap), covered: have.has(cap), soon: true })),
  ];
}

/** Required capabilities nobody on the team has. */
export function gapsOf(templateId: string, memberCaps: string[][]): CapabilityId[] {
  return coverageOf(templateId, memberCaps)
    .filter((r) => !r.soon && !r.covered)
    .map((r) => r.cap);
}

/**
 * The agent type to create for a gap: the first non-custom type whose only capability is the gap.
 * When no such type exists (for example "proposal"), a Custom agent with just that capability.
 */
export function quickCreateType(cap: CapabilityId): { type: AgentTypeId; capabilities: CapabilityId[]; label: string } {
  const t = AGENT_TYPES.find((a) => a.id !== "custom" && a.capabilities.length === 1 && a.capabilities[0] === cap);
  if (t) return { type: t.id, capabilities: [cap], label: t.label };
  return { type: "custom", capabilities: [cap], label: "Custom" };
}

/** A new team id: "tx" + base-36 time + 3 random base-36 characters. */
export function newTeamId(now = Date.now(), rand = Math.random): string {
  let tail = "";
  for (let i = 0; i < 3; i++) tail += Math.floor(rand() * 36).toString(36);
  return `tx${now.toString(36)}${tail}`;
}

export const TEAM_ID_RE = /^tx[0-9a-z]{6,16}$/;

/** The 6 team icons and the tint behind each one. */
export const TEAM_ICONS = [
  { icon: "🚀", bg: "#ece6ff" },
  { icon: "🌎", bg: "#e3f1ff" },
  { icon: "🏛", bg: "#f1eee8" },
  { icon: "📣", bg: "#ffe9e3" },
  { icon: "🎯", bg: "#ffe6ec" },
  { icon: "💎", bg: "#e2f6f3" },
] as const;

export function iconBgOf(icon: string): string | null {
  return TEAM_ICONS.find((i) => i.icon === icon)?.bg ?? null;
}

export function templateLabel(id: string): string {
  return TEAM_TEMPLATES.find((t) => t.id === id)?.label ?? "Custom";
}

/** "{template} team · N agents" */
export function teamSubtitle(templateId: string, memberCount: number): string {
  return `${templateLabel(templateId)} team · ${memberCount} ${memberCount === 1 ? "agent" : "agents"}`;
}
