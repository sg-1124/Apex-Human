import "server-only";
import { randomUUID } from "node:crypto";
import { capMode } from "@/lib/agents/derive";
import { POD_BATCH } from "@/lib/jobs/limits";
import { pickLeads, poolOf } from "@/lib/jobs/pool";
import { enqueueJob, NOTHING_TO_DO } from "@/lib/jobs/store";
import { askText, startText } from "@/lib/pod/summary";
import { encodePicker, type PickLead } from "./leadPick";
import type { Line } from "./orchestrate";
import type { TeamContext } from "./team";
import { marker } from "./thread";

export type ActResult = { lines: Line[]; follow?: string };

export const WRITE_WHO =
  "Who would you like me to write to? You can name the leads, or tell me to reach everyone in the book.";

/** Accepted leads in the agent's pool with no live draft, best score first (for the outreach picker). */
export async function openLeadsFor(workspaceId: string, agentId: string, teamId: string): Promise<PickLead[]> {
  const { agentIds } = await poolOf(workspaceId, agentId, teamId);
  const rows = await pickLeads(workspaceId, "outreach", agentIds, undefined, 200);
  return rows
    .sort((a, b) => b.score - a.score)
    .slice(0, 50)
    .map((l) => ({ id: l.id, name: l.name, company: l.company, score: l.score }));
}

/**
 * Starts a step for an agent from the chat. Ask → the agent asks Proceed (⟦approve⟧).
 * Auto → it starts at once (⟦run⟧) and the client runs it.
 * For outreach with no leads named, the agent first asks who to write to (⟦writepick⟧).
 */
export async function startAct(opts: {
  workspaceId: string;
  accountId: string;
  ctx: TeamContext;
  agentId: string;
  cap: string;
  /** The team whose book the step works on (another team's agent works on its own team's book). */
  poolTeamId?: string;
  /** undefined = not decided; "all" = the whole book; ids = these leads. */
  leads?: string[] | "all";
  whoLabel?: string;
  summary?: string;
}): Promise<ActResult> {
  const { workspaceId, accountId, ctx, agentId, cap } = opts;
  const agent = ctx.members.find((m) => m.id === agentId) ?? ctx.others.find((o) => o.id === agentId);
  if (!agent) return { lines: [{ who: "system", text: "That agent is no longer on a team." }] };
  const poolTeam = opts.poolTeamId ?? ctx.team.id;

  if (cap === "book-meeting") {
    return { lines: [{ who: agentId, text: "Booking meetings comes in a later step of the build." }] };
  }

  if (cap === "outreach" && opts.leads === undefined) {
    const open = await openLeadsFor(workspaceId, agentId, poolTeam);
    if (open.length === 0) return { lines: [{ who: agentId, text: NOTHING_TO_DO.outreach }] };
    return { lines: [{ who: agentId, text: `${WRITE_WHO}${marker("writepick", encodePicker(open))}` }] };
  }

  const settings = "settings" in agent ? (agent as { settings: Record<string, Record<string, unknown>> }).settings : {};
  const auto = capMode(settings, cap) === "auto";
  const leadIds = Array.isArray(opts.leads) ? opts.leads.slice(0, 25) : undefined;
  const res = await enqueueJob(workspaceId, accountId, {
    agentId,
    kind: cap,
    leadIds,
    batchSize: POD_BATCH,
    teamId: poolTeam,
    ask: !auto,
    // pod: when this step ends, the next team member takes over (the chain).
    extra: { chatTeamId: ctx.team.id, runId: randomUUID(), pod: true },
  });
  if (!res.ok) return { lines: [{ who: agentId, text: res.error }] };
  if (!auto) return { lines: [{ who: agentId, text: `${askText(cap, res.leadCount, opts.whoLabel)}${marker("approve", res.jobId)}` }] };
  return {
    lines: [{ who: agentId, text: `${startText(cap, res.leadCount, opts.summary)}${marker("run", res.jobId)}` }],
    follow: res.jobId,
  };
}
