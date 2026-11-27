/** Who answers a chat message, and the routing lines (docs/01-prd.md §7.4). Pure. */
import { capLabel, isEngineReady } from "@/lib/agentTypes";
import type { IntentKind } from "./keywords";
import { mentionOf } from "./mentions";

export type ChatAgent = { id: string; name: string; capabilities: string[]; paused: boolean };
export type OtherAgent = ChatAgent & { teamId: string; teamName: string };

/** What each capability is doing, for "I'm {verb} now". */
export const CAP_VERB: Record<string, string> = {
  scrape: "searching for leads",
  research: "researching the leads",
  outreach: "drafting the emails",
  qualify: "scoring the leads",
  proposal: "writing the proposals",
  match: "matching the leads to your products",
  assess: "reviewing the new leads",
  "book-meeting": "booking the meeting",
};

/** The noun for each capability, for "please do the {noun}". */
export const CAP_NOUN: Record<string, string> = {
  scrape: "lead search",
  research: "research",
  outreach: "email drafts",
  qualify: "scoring",
  proposal: "proposals",
  match: "matching",
  assess: "lead review",
  "book-meeting": "meeting booking",
};

export type Line = { who: string; text: string };

export type Route =
  | { type: "status"; agentId: string }
  | { type: "chat"; agentId: string }
  | { type: "act"; agentId: string; cap: string; lines: Line[]; teamId?: string }
  | { type: "say"; lines: Line[] };

const firstOf = (name: string) => name.trim().split(/\s+/)[0] ?? name;
const canDo = (a: ChatAgent, cap: string) => !a.paused && a.capabilities.includes(cap);

/**
 * Routes one message:
 * status / chat → the mentioned agent, else the last speaker, else the first member.
 * A capability → the mentioned agent if it can, else a teammate, else another team's agent, else nobody.
 */
export function resolve(input: {
  intent: IntentKind;
  mentioned: string[];
  lastSpeaker: string | null;
  members: ChatAgent[];
  others: OtherAgent[];
}): Route {
  const { intent, members, others } = input;
  const byId = (id: string | null) => members.find((m) => m.id === id) ?? null;
  const mentioned = input.mentioned.map((id) => byId(id)).filter((a): a is ChatAgent => Boolean(a));
  const speaker = mentioned[0] ?? byId(input.lastSpeaker) ?? members[0] ?? null;

  if (!speaker) return { type: "say", lines: [{ who: "system", text: "This team has no agents yet. Add agents to it on the team page." }] };
  if (intent === "status") return { type: "status", agentId: speaker.id };
  if (intent === "chat" || intent === "unknown") return { type: "chat", agentId: speaker.id };

  const cap = intent;
  const label = capLabel(cap);
  if (!isEngineReady(cap)) {
    return { type: "say", lines: [{ who: speaker.id, text: `${label} isn't available yet, so I'm unable to run it at the moment.` }] };
  }

  const first = mentioned[0];
  if (first && canDo(first, cap)) return { type: "act", agentId: first.id, cap, lines: [] };

  const mate = members.find((m) => canDo(m, cap));
  if (mate) {
    const lines: Line[] = first
      ? [{ who: first.id, text: `This needs ${label.toLowerCase()}. That is the area of ${mentionOf(mate.name)}, not mine. I am sending this to them.` }]
      : [];
    return { type: "act", agentId: mate.id, cap, lines };
  }

  const other = others.find((o) => canDo(o, cap));
  if (other) {
    return {
      type: "act",
      agentId: other.id,
      cap,
      teamId: other.teamId,
      lines: [{ who: speaker.id, text: `No one on this team does ${label.toLowerCase()}. ${mentionOf(other.name)} does. I am sending this to them.` }],
    };
  }

  return {
    type: "say",
    lines: [
      {
        who: speaker.id,
        text: `No agent can do ${label.toLowerCase()} yet. Create an agent with that capability, and I will send requests to it.`,
      },
    ],
  };
}

export type WorkJob = {
  kind: string;
  status: string;
  error: string | null;
  summary: string;
  leadCount: number;
};

/** "Any updates?": the agent describes its latest real job. */
export function describeWork(agentName: string, caps: string[], job: WorkJob | null): string {
  if (!job) {
    const can = caps.filter(isEngineReady).map((c) => CAP_NOUN[c] ?? capLabel(c).toLowerCase());
    return can.length
      ? `I haven't run anything yet. I can help with ${can.slice(0, 3).join(", ")}. Just ask.`
      : "I haven't run anything yet, and I have no jobs set up. Give me a capability on my page to get started.";
  }
  const noun = CAP_NOUN[job.kind] ?? capLabel(job.kind).toLowerCase();
  const n = job.leadCount;
  const leads = n ? ` (${n} ${n === 1 ? "lead" : "leads"})` : "";
  switch (job.status) {
    case "running":
    case "queued":
      return `I'm ${CAP_VERB[job.kind] ?? `working on ${noun}`} right now${leads}. I'll post here when it's done.`;
    case "needs_approval":
      return `I'm waiting for your Proceed to start the ${noun}${leads}.`;
    case "failed":
      return `My last ${noun} didn't finish: ${job.error || "something went wrong"}`;
    case "dismissed":
      return `My last ${noun} was cancelled, so nothing ran.`;
    default:
      return `I've just finished the ${noun}: ${job.summary}.`;
  }
}

export { firstOf };
