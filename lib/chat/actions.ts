"use server";

import { detectIntent } from "@/lib/ai/intent";
import { AUTH_TEXT } from "@/lib/auth/messages";
import { getSession } from "@/lib/auth/session";
import { CHAT_MESSAGE_MAX, LIMIT_TEXT, MESSAGES_PER_DAY } from "@/lib/jobs/limits";
import { jobSummary } from "@/lib/jobs/summary";
import { converse, LOCAL_ERROR } from "./converse";
import { findMentions } from "./mentions";
import { CAP_NOUN, describeWork, resolve, type Line } from "./orchestrate";
import { latestJobOf, latestTeamJob, loadTeamContext, type TeamContext } from "./team";
import { teamFacts } from "./teamFacts";
import { clearTeamChat, listTeamMessages, postTeamMessage, recentTeamMessages, userMessagesToday } from "./teamMessages";
import { cleanUserText, marker, readMarkers, type ThreadMsg } from "./thread";
import { approvalCounts, approveStep, cancelStep, listPendingApprovals, openApproval, stopRun, type PendingApproval } from "@/lib/pod/decisions";
import { openLeadsFor, startAct } from "./act";
import { decodePicker, leadsNamedIn, wantsEveryone, type PickLead } from "./leadPick";
import { readYesNo } from "./yesNo";
import {
  ANY_PRODUCT,
  briefFromMessage,
  decodeBrief,
  decodeCard,
  LOOK_FOR_MORE_RE,
  missing,
  readTypedAnswer,
  type Brief,
} from "./scrapeBrief";
import { chatLeads, lastBrief, searchStep, teamLeadOptions } from "./search";
import { reviewLeads } from "@/lib/leads/store";

const signedOut = { ok: false as const, error: AUTH_TEXT.unreachable };
const TEAM_GONE = "This team was deleted. Refresh the page.";
const isTeamId = (id: string) => /^tx[0-9a-z]{6,16}$/.test(id);

export async function getThread(teamId: string, afterId = 0): Promise<ThreadMsg[]> {
  const s = await getSession();
  if (!s || !isTeamId(String(teamId))) return [];
  return listTeamMessages(s.userId, String(teamId), Math.max(0, Number(afterId) || 0));
}

export async function clearChat(teamId: string) {
  const s = await getSession();
  if (!s) return signedOut;
  if (!isTeamId(String(teamId))) return { ok: false as const, error: TEAM_GONE };
  await clearTeamChat(s.userId, String(teamId));
  return { ok: true as const };
}

const lowerFirst = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);

type Reply = { lines: Line[]; posted?: ThreadMsg[]; follow?: string };

/** Works out the replies to one message (who says what). */
async function reply(
  workspaceId: string,
  accountId: string,
  ctx: TeamContext,
  message: string,
  picked: { id: string; name: string }[] = [],
): Promise<Reply> {
  const { members, others } = ctx;
  const history = await recentTeamMessages(workspaceId, ctx.team.id, 11);
  const earlier = history.slice(0, -1);
  const lastSpeaker = [...earlier].reverse().find((m) => m.who !== "me" && m.who !== "system")?.who ?? null;

  // 1. A short yes / no while a step waits for Proceed.
  const yn = readYesNo(message);
  if (yn) {
    const open = await openApproval(workspaceId, ctx.team.id);
    if (open) {
      const res = yn === "yes" ? await approveStep(workspaceId, ctx.team.id, open) : await cancelStep(workspaceId, ctx.team.id, open);
      if (res.ok) return { lines: [], posted: res.posted, follow: res.follow };
    }
  }
  // "stop" / "cancel" while the team's steps are running or waiting: stop the run.
  if (yn === "no" && /^\s*(stop|cancel|abort)\b/i.test(message.replace(/@[\p{L}\p{N}_'-]+/gu, " ").trim())) {
    const res = await stopRun(workspaceId, ctx.team.id);
    if (res?.ok) return { lines: [], posted: res.posted };
  }

  const last = earlier[earlier.length - 1];
  const lastMarks = last && last.who !== "me" && last.who !== "system" ? readMarkers(last.text) : [];

  // 2. A wider-search offer: yes runs it, no closes it.
  const offer = lastMarks.find((m) => m.kind === "offer");
  if (offer && yn) {
    if (yn === "no") return { lines: [{ who: last.who, text: "Okay. Just ask when you need me." }] };
    const b = decodeBrief(offer.payload);
    if (b) {
      const act = await searchStep({ workspaceId, accountId, ctx, agentId: last.who, brief: b });
      return { lines: act.lines, follow: act.follow };
    }
  }

  // 3. An answer to the search questions.
  const card = lastMarks.find((m) => m.kind === "scrape");
  if (card) {
    const c = decodeCard(card.payload);
    if (c) {
      if (yn === "no") return { lines: [{ who: last.who, text: "Okay, I stopped. Ask me again when you're ready." }] };
      if (/\?\s*$/.test(message)) {
        // A question while the agent's own question is open: answer it, then ask again so the card stays.
        const answer = await answerQuestion(workspaceId, ctx, last.who, earlier, message);
        return { lines: [answer, { who: last.who, text: last.text }] };
      }
      const productCount = c.p.length > 1 ? c.p.length : 0;
      const need = missing(c.b, productCount);
      let b = readTypedAnswer(message, c.b, need);
      const product = c.p.find((p) => message.toLowerCase().includes(p.toLowerCase()));
      if (product && need.includes("product")) {
        b = { ...b, product };
        // The answer was the product, not "who to look for".
        if (b.what === message.trim()) b.what = c.b.what;
      }
      const act = await searchStep({ workspaceId, accountId, ctx, agentId: last.who, brief: b });
      return { lines: act.lines, follow: act.follow };
    }
  }

  // 4. An answer to "Who would you like me to write to?".
  const pick = lastMarks.find((m) => m.kind === "writepick");
  if (pick) {
    const offered = decodePicker(pick.payload);
    if (yn === "no") return { lines: [{ who: last.who, text: "Okay, I stopped. Ask me again when you're ready." }] };
    const named = leadsNamedIn(message, offered);
    if (wantsEveryone(message) || named.length) {
      const leads = named.length && !wantsEveryone(message) ? named : "all";
      const act = await startAct({
        workspaceId,
        accountId,
        ctx,
        agentId: last.who,
        cap: "outreach",
        leads,
        whoLabel: leads === "all" ? "everyone in the book" : namesOf(offered, named),
      });
      return { lines: act.lines, follow: act.follow };
    }
  }
  const mentioned = findMentions(message, members);
  const intent = await detectIntent(
    message,
    `Team "${ctx.team.name}". Members: ${members.map((m) => `${m.name} (${m.role})`).join(", ") || "none"}.`,
  );
  const route = resolve({ intent: intent.capability, mentioned, lastSpeaker, members, others });

  if (route.type === "say") return { lines: route.lines };

  if (route.type === "status") {
    const agent = members.find((m) => m.id === route.agentId)!;
    const own = await latestJobOf(workspaceId, agent.id);
    const job = own ?? (mentioned.length ? null : await latestTeamJob(workspaceId, members.map((m) => m.id)));
    const speaker = job && "agentId" in job ? (members.find((m) => m.id === job.agentId) ?? agent) : agent;
    const text = describeWork(
      speaker.name,
      speaker.capabilities,
      job
        ? {
            kind: job.kind,
            status: job.status,
            error: job.error,
            summary: lowerFirst(jobSummary(job.kind, job.result)),
            leadCount: typeof job.params?.leadCount === "number" ? (job.params.leadCount as number) : 0,
          }
        : null,
    );
    return { lines: [{ who: speaker.id, text }] };
  }

  if (route.type === "chat") return { lines: [await answerQuestion(workspaceId, ctx, route.agentId, earlier, message)] };

  // A request for work: the right agent asks Proceed (or starts at once on Auto).
  const pool = route.teamId;
  if (route.cap === "scrape") {
    // "Look for more" reuses the last who and where, and asks only how many.
    const prev = LOOK_FOR_MORE_RE.test(message) ? await lastBrief(workspaceId, ctx.team.id) : null;
    const brief = prev ? { ...prev, count: null, asks: 0 } : briefFromMessage(message, intent.params);
    const act = await searchStep({ workspaceId, accountId, ctx, agentId: route.agentId, brief, poolTeamId: pool, message });
    return { lines: [...route.lines, ...act.lines], follow: act.follow };
  }
  let leads: string[] | "all" | undefined;
  let whoLabel: string | undefined;
  if (picked.length) {
    // Leads picked with /lead: the step works on exactly these.
    leads = picked.map((p) => p.id);
    whoLabel = namesOf(picked.map((p) => ({ ...p, company: "", score: 0 })), leads);
  } else if (route.cap === "outreach") {
    const open = await openLeadsFor(workspaceId, route.agentId, pool ?? ctx.team.id);
    const named = leadsNamedIn(message, open);
    if (wantsEveryone(message)) {
      leads = "all";
      whoLabel = "everyone in the book";
    } else if (named.length) {
      leads = named;
      whoLabel = namesOf(open, named);
    }
  }
  const act = await startAct({
    workspaceId,
    accountId,
    ctx,
    agentId: route.agentId,
    cap: route.cap,
    poolTeamId: pool,
    leads,
    whoLabel,
    summary: intent.summary,
  });
  return { lines: [...route.lines, ...act.lines], follow: act.follow };
}

/** The agent answers a question in character, from the team's real data. */
async function answerQuestion(
  workspaceId: string,
  ctx: TeamContext,
  agentId: string,
  earlier: { who: string; text: string }[],
  message: string,
): Promise<Line> {
  const { members } = ctx;
  const agent = members.find((m) => m.id === agentId) ?? members[0];
  if (!agent) return { who: "system", text: LOCAL_ERROR };
  const facts = await teamFacts(workspaceId, members.map((m) => m.id), message);
  const nameOf = (who: string) => members.find((m) => m.id === who)?.name ?? (who === "system" ? "System" : "Agent");
  const text = await converse(
    {
      name: agent.name,
      role: agent.role,
      goal: agent.goal,
      capabilities: agent.capabilities,
      teammates: members.filter((m) => m.id !== agent.id).map((m) => ({ name: m.name, role: m.role })),
    },
    earlier.map((m) => ({ who: m.who, text: m.text })),
    facts,
    message,
    nameOf,
  );
  return { who: agent.id, text };
}

function namesOf(leads: PickLead[], ids: string[]): string {
  const names = ids.map((id) => leads.find((l) => l.id === id)?.name).filter((n): n is string => Boolean(n));
  if (names.length <= 1) return names[0] ?? "these leads";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/**
 * Sends one message to a team and returns the stored message and the replies.
 * Over 2000 characters or over 300 messages a day is refused (and not stored).
 */
export async function teamChat(teamId: string, message: string, leadIds: string[] = []) {
  const s = await getSession();
  if (!s) return signedOut;
  const id = String(teamId ?? "");
  const text = cleanUserText(String(message ?? ""));
  if (!text) return { ok: false as const, error: "Type a message first." };
  if (text.length > CHAT_MESSAGE_MAX) return { ok: false as const, error: LIMIT_TEXT.chatTooLong };
  if (!isTeamId(id)) return { ok: false as const, error: TEAM_GONE };
  const ctx = await loadTeamContext(s.userId, id);
  if (!ctx) return { ok: false as const, error: TEAM_GONE };
  if ((await userMessagesToday(s.accountId)) >= MESSAGES_PER_DAY) return { ok: false as const, error: LIMIT_TEXT.messages };

  // Leads picked with /lead must belong to this team. Picking a waiting lead also accepts it.
  const wanted = (Array.isArray(leadIds) ? leadIds : []).map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 25);
  const options = wanted.length ? await teamLeadOptions(s.userId, ctx.members.map((m) => m.id)) : [];
  const picked = options.filter((o) => wanted.includes(o.id));
  const toAccept = picked.filter((p) => p.review === "pending").map((p) => p.id);
  if (toAccept.length) await reviewLeads(s.userId, toAccept, "accepted");

  const mine = await postTeamMessage(s.userId, id, "me", text);
  if (!mine) return { ok: false as const, error: "The app's storage isn't connected." };

  let out: Reply;
  try {
    out = await reply(s.userId, s.accountId, ctx, text, picked);
  } catch (err) {
    console.error("[chat] reply failed:", err instanceof Error ? err.message : err);
    out = { lines: [{ who: ctx.members[0]?.id ?? "system", text: LOCAL_ERROR }] };
  }
  const replies: ThreadMsg[] = [...(out.posted ?? [])];
  let lines = out.lines;
  if (lines.length === 0 && replies.length === 0) {
    lines = [{ who: "system", text: "No one picked that up. Try @mentioning an agent on this team." }];
  }
  for (const l of lines) {
    const row = await postTeamMessage(s.userId, id, l.who, l.text);
    if (row) replies.push(row);
  }
  return { ok: true as const, mine: mine as ThreadMsg, replies, follow: out.follow ?? null };
}

/** The Proceed button. The client then runs the step (follow). */
export async function approveJob(teamId: string, jobId: string) {
  const s = await getSession();
  if (!s) return signedOut;
  if (!isTeamId(String(teamId))) return { ok: false as const, error: TEAM_GONE };
  const res = await approveStep(s.userId, String(teamId), String(jobId));
  if (!res.ok) return res;
  return { ok: true as const, replies: res.posted as ThreadMsg[], follow: res.follow ?? null };
}

/** Waiting approvals per team (the chat home slides). */
export async function getApprovalCounts(): Promise<{ teamId: string; n: number }[]> {
  const s = await getSession();
  if (!s) return [];
  return approvalCounts(s.userId);
}

/** Steps of this team waiting for Proceed (the team page's Pending approvals). */
export async function getPendingApprovals(teamId: string): Promise<PendingApproval[]> {
  const s = await getSession();
  if (!s || !isTeamId(String(teamId))) return [];
  return listPendingApprovals(s.userId, String(teamId));
}

/** The Cancel button: every waiting step of the team stops, and a summary is posted. */
export async function rejectJob(teamId: string, jobId: string) {
  const s = await getSession();
  if (!s) return signedOut;
  if (!isTeamId(String(teamId))) return { ok: false as const, error: TEAM_GONE };
  const res = await cancelStep(s.userId, String(teamId), String(jobId));
  if (!res.ok) return res;
  return { ok: true as const, replies: res.posted as ThreadMsg[], follow: null };
}

/** The search questions card's Send: the filled-in brief. Posts the answer as the user's message. */
export async function answerScrape(teamId: string, agentId: string, brief: Brief) {
  const s = await getSession();
  if (!s) return signedOut;
  const id = String(teamId ?? "");
  if (!isTeamId(id)) return { ok: false as const, error: TEAM_GONE };
  const ctx = await loadTeamContext(s.userId, id);
  if (!ctx) return { ok: false as const, error: TEAM_GONE };
  const b = decodeBrief(encodeURIComponent(JSON.stringify(brief ?? {})));
  if (!b) return { ok: false as const, error: "That answer couldn't be read. Please try again." };
  if ((await userMessagesToday(s.accountId)) >= MESSAGES_PER_DAY) return { ok: false as const, error: LIMIT_TEXT.messages };
  const parts = [
    b.product && b.product !== ANY_PRODUCT ? `For ${b.product}` : "",
    b.what ? `Looking for ${b.what}` : "",
    b.where ? `Where: ${b.where === "anywhere" ? "Anywhere" : b.where}` : "",
    b.count ? `${b.count} leads` : "",
  ].filter(Boolean);
  const mine = await postTeamMessage(s.userId, id, "me", `${parts.join(" · ") || "Here are the details."}${marker("answer", encodeURIComponent(JSON.stringify(b)))}`);
  if (!mine) return { ok: false as const, error: "The app's storage isn't connected." };
  const act = await searchStep({ workspaceId: s.userId, accountId: s.accountId, ctx, agentId: String(agentId), brief: b });
  const replies: ThreadMsg[] = [];
  for (const l of act.lines) {
    const row = await postTeamMessage(s.userId, id, l.who, l.text);
    if (row) replies.push(row);
  }
  return { ok: true as const, mine: mine as ThreadMsg, replies, follow: act.follow ?? null };
}

export type ChatLead = {
  id: string;
  name: string;
  title: string;
  company: string;
  fitReason: string;
  platform: string | null;
  profileUrl: string | null;
  review: string;
  email: string;
  research: { summary: string; angle: string } | null;
  createdAt: Date;
};

export type LeadOption = { id: string; name: string; company: string; review: string };

/** The /lead picker's list: this team's accepted and waiting leads. */
export async function getTeamLeads(teamId: string): Promise<LeadOption[]> {
  const s = await getSession();
  if (!s || !isTeamId(String(teamId))) return [];
  const ctx = await loadTeamContext(s.userId, String(teamId));
  if (!ctx) return [];
  return teamLeadOptions(s.userId, ctx.members.map((m) => m.id));
}

/** The leads behind a new leads card. */
export async function getChatLeads(ids: string[]): Promise<ChatLead[]> {
  const s = await getSession();
  if (!s) return [];
  const list = (Array.isArray(ids) ? ids : []).map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 25);
  return chatLeads(s.userId, list);
}

/** The outreach lead picker's Send: "all" or the picked lead ids. Posts the answer as the user's message. */
export async function answerWritePick(teamId: string, agentId: string, choice: string[] | "all", label: string) {
  const s = await getSession();
  if (!s) return signedOut;
  const id = String(teamId ?? "");
  if (!isTeamId(id)) return { ok: false as const, error: TEAM_GONE };
  const ctx = await loadTeamContext(s.userId, id);
  if (!ctx) return { ok: false as const, error: TEAM_GONE };
  const leads = choice === "all" ? ("all" as const) : (Array.isArray(choice) ? choice : []).map(String).slice(0, 25);
  if (leads !== "all" && leads.length === 0) return { ok: false as const, error: "Pick at least one lead, or press Write to everyone." };
  if ((await userMessagesToday(s.accountId)) >= MESSAGES_PER_DAY) return { ok: false as const, error: LIMIT_TEXT.messages };
  const shown = leads === "all" ? "Write to everyone." : `Write to ${String(label ?? "").slice(0, 300)}.`;
  const mine = await postTeamMessage(s.userId, id, "me", `${shown}${marker("writeanswer", leads === "all" ? "all" : leads.join(","))}`);
  if (!mine) return { ok: false as const, error: "The app's storage isn't connected." };
  const act = await startAct({
    workspaceId: s.userId,
    accountId: s.accountId,
    ctx,
    agentId: String(agentId),
    cap: "outreach",
    leads,
    whoLabel: leads === "all" ? "everyone in the book" : String(label ?? "").slice(0, 300),
  });
  const replies: ThreadMsg[] = [];
  for (const l of act.lines) {
    const row = await postTeamMessage(s.userId, id, l.who, l.text);
    if (row) replies.push(row);
  }
  return { ok: true as const, mine: mine as ThreadMsg, replies, follow: act.follow ?? null };
}
