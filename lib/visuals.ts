/** Agent looks and status pills. Pure. */

export const AGENT_CHARS = [
  { name: "Theo", img: "/agents/theo.jpg" },
  { name: "Pat", img: "/agents/pat.jpg" },
  { name: "Maya", img: "/agents/maya.jpg" },
  { name: "Sam", img: "/agents/sam.jpg" },
] as const;

export const DEFAULT_CHAR = 2; // Maya

/** Stored in `agents.color`. The design uses one brand violet for every agent. */
export const AGENT_COLOR = "#5e05c4";

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** The explicit look (char % 4), else a stable pick from the agent id. */
export function agentCharIndex(agent: { id: string; char: number | null }): number {
  if (typeof agent.char === "number" && Number.isFinite(agent.char)) return ((agent.char % 4) + 4) % 4;
  return hash(agent.id) % 4;
}

export function agentImage(agent: { id: string; char: number | null }): string {
  return AGENT_CHARS[agentCharIndex(agent)].img;
}

export type LiveStatus = "working" | "waiting" | "idle";

export function statusPill(status: LiveStatus): { label: string; className: string } {
  if (status === "working") return { label: "Working", className: "pill is-working" };
  if (status === "waiting") return { label: "Paused", className: "pill is-paused" };
  return { label: "Idle", className: "pill" };
}

/** A new agent id: "x" + base-36 time + 3 random base-36 characters. */
export function newAgentId(now = Date.now(), rand = Math.random): string {
  let tail = "";
  for (let i = 0; i < 3; i++) tail += Math.floor(rand() * 36).toString(36);
  return `x${now.toString(36)}${tail}`;
}

export const AGENT_ID_RE = /^x[0-9a-z]{6,16}$/;
