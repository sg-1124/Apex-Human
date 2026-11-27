"use client";

import Image from "next/image";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import Icon from "@/components/landing/Icon";
import { answerScrape, answerWritePick, approveJob, clearChat, getThread, rejectJob, teamChat } from "@/lib/chat/actions";
import { runQueuedJobs } from "@/lib/jobs/useAgentWork";
import { ApproveCard, LeadsCard, RepliesCard, ScrapeCard, WritePickCard } from "./cards";
import ScrapeProgress from "./ScrapeProgress";
import { splitMentions } from "@/lib/chat/mentions";
import { PAUSE_NEW_MS, paceReplies, STICK_PX, THREAD_POLL_MS } from "@/lib/chat/pace";
import { lastId, mergeThread, readMarkers, stripMarkers, type ThreadMsg } from "@/lib/chat/thread";
import { CHAT_MESSAGE_MAX } from "@/lib/jobs/limits";
import { useApp } from "@/lib/store";
import { membersOfTeam } from "@/lib/teams/membership";
import { removedIds } from "@/lib/teams/useTeamOps";
import { agentImage } from "@/lib/visuals";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The typing row before we know who will answer. */
const WAITING = "__waiting__";
const firstName = (n: string) => n.trim().split(/\s+/)[0] ?? n;

export default function ChatClient({ teamId }: { teamId: string }) {
  const { data, showToast, setActiveTeamId, refreshNavCounts } = useApp();
  const team = data.teams.find((t) => t.id === teamId)!;
  const removed = useMemo(() => removedIds(data), [data]);
  const members = useMemo(
    () =>
      membersOfTeam(team, data.teamMembers, removed)
        .map((id) => data.agents.find((a) => a.id === id))
        .filter((a): a is NonNullable<typeof a> => Boolean(a)),
    [team, data.teamMembers, data.agents, removed],
  );

  const [thread, setThread] = useState<ThreadMsg[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [typing, setTyping] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const feed = useRef<HTMLDivElement>(null);
  const feedInner = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const pacing = useRef(false);
  const stick = useRef(true);
  const threadRef = useRef(thread);
  threadRef.current = thread;

  useEffect(() => setActiveTeamId(teamId), [teamId, setActiveTeamId]);

  const agentOf = useCallback((who: string) => data.agents.find((a) => a.id === who) ?? null, [data.agents]);

  // First load, then poll every 4 s for new rows (paused while replies are being paced in).
  useEffect(() => {
    let live = true;
    getThread(teamId)
      .then((rows) => {
        if (!live) return;
        setThread(rows);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
    const t = setInterval(async () => {
      if (pacing.current || document.visibilityState !== "visible") return;
      try {
        const rows = await getThread(teamId, lastId(threadRef.current));
        if (live && rows.length && !pacing.current) setThread((cur) => mergeThread(cur, rows));
      } catch {
        // Try again next time.
      }
    }, THREAD_POLL_MS);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [teamId]);

  // Stay at the bottom when new messages arrive, if the reader was near the bottom (or just sent).
  const onScroll = () => {
    const el = feed.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_PX;
  };
  useEffect(() => {
    const el = feed.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [thread, typing]);
  // Cards (live timeline, new leads) grow after they appear: keep following them while stuck to the bottom.
  useEffect(() => {
    const el = feed.current;
    const inner = feedInner.current;
    if (!el || !inner || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(inner);
    return () => ro.disconnect();
  }, [loaded]);

  async function send(quick?: string) {
    const body = (quick ?? text).trim();
    if (!body || sending) return;
    setSending(true);
    if (quick === undefined) setText("");
    stick.current = true;
    const local: ThreadMsg = { id: -Date.now(), who: "me", text: body, createdAt: new Date().toISOString(), local: true };
    setThread((cur) => [...cur, local]);
    const sentAt = Date.now();
    pacing.current = true;
    // While the team thinks, show typing dots (with no name yet) after a short pause.
    const thinking = setTimeout(() => setTyping((t) => t ?? WAITING), PAUSE_NEW_MS);
    try {
      const res = await teamChat(teamId, body);
      clearTimeout(thinking);
      setTyping(null);
      if (!res.ok) {
        setThread((cur) => cur.filter((m) => m !== local));
        if (quick === undefined) setText(body);
        showToast(res.error, "error");
        return;
      }
      setThread((cur) => mergeThread(cur, [res.mine]));
      await showReplies(res.replies, sentAt);
      if (res.follow) void follow(res.follow);
    } catch {
      setThread((cur) => cur.filter((m) => m !== local));
      if (quick === undefined) setText(body);
      showToast("Couldn't reach the server. Check your connection and try again.", "error");
    } finally {
      clearTimeout(thinking);
      setTyping(null);
      pacing.current = false;
      setSending(false);
      input.current?.focus();
    }
  }

  /** Shows replies one at a time: a pause, typing dots, then the message. */
  async function showReplies(replies: ThreadMsg[], sentAt: number) {
    const steps = paceReplies(
      replies.map((r) => r.who),
      Date.now() - sentAt,
      [...threadRef.current].reverse().find((m) => m.who !== "me")?.who ?? null,
    );
    for (let i = 0; i < replies.length; i++) {
      const r = replies[i];
      await sleep(steps[i].pause);
      if (steps[i].typing) {
        setTyping(r.who);
        await sleep(steps[i].typing);
      }
      setTyping(null);
      setThread((cur) => mergeThread(cur, [r]));
    }
  }

  /** Runs a started step from this tab, then pulls in what the agent posted. */
  async function follow(jobId: string) {
    // A search has its own runner; other steps run through the jobs runner.
    await fetch("/api/scrape", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId }),
    }).catch(() => null);
    await runQueuedJobs();
    const rows = await getThread(teamId, lastId(threadRef.current)).catch(() => []);
    if (rows.length) setThread((cur) => mergeThread(cur, rows));
    void refreshNavCounts();
  }

  /** Proceed / Cancel, and the outreach picker's Send. */
  async function decide(run: () => Promise<{ ok: true; replies: ThreadMsg[]; follow: string | null; mine?: ThreadMsg } | { ok: false; error: string }>) {
    if (sending) return;
    setSending(true);
    pacing.current = true;
    stick.current = true;
    const sentAt = Date.now();
    try {
      const res = await run();
      if (!res.ok) {
        showToast(res.error, "error");
        const rows = await getThread(teamId, lastId(threadRef.current));
        if (rows.length) setThread((cur) => mergeThread(cur, rows));
        return;
      }
      if (res.mine) setThread((cur) => mergeThread(cur, [res.mine!]));
      await showReplies(res.replies, res.mine ? sentAt : sentAt - 2000);
      if (res.follow) void follow(res.follow);
    } catch {
      showToast("Couldn't reach the server. Check your connection and try again.", "error");
    } finally {
      setTyping(null);
      pacing.current = false;
      setSending(false);
    }
  }

  async function doClear() {
    setConfirmClear(false);
    const res = await clearChat(teamId);
    if (!res.ok) return showToast(res.error, "error");
    setThread([]);
    showToast("Chat cleared");
  }

  // The @ list: shown while the last word starts with "@".
  const atWord = text.match(/(?:^|\s)@([\p{L}\p{N}_'-]*)$/u);
  const atList = atWord
    ? members.filter((m) => firstName(m.name).toLowerCase().startsWith(atWord[1].toLowerCase())).slice(0, 5)
    : [];
  const pickMention = (name: string) => {
    setText((t) => t.replace(/@([\p{L}\p{N}_'-]*)$/u, `@${firstName(name)} `));
    input.current?.focus();
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (atList.length && atWord) pickMention(atList[0].name);
      else void send();
    }
  };

  const typingAgent = typing ? agentOf(typing) : null;

  /** The cards of the last message: Proceed / Cancel, the live timeline, pickers, questions, new leads, quick replies. */
  const renderCards = (msg: ThreadMsg) => {
    const marks = readMarkers(msg.text);
    const approve = marks.find((k) => k.kind === "approve");
    const run = marks.find((k) => k.kind === "run");
    const pick = marks.find((k) => k.kind === "writepick");
    const scrape = marks.find((k) => k.kind === "scrape");
    const leadsMark = marks.find((k) => k.kind === "leads");
    const replies = marks.find((k) => k.kind === "replies");
    return (
      <>
        {scrape && (
          <ScrapeCard
            key={`scrape-${msg.id}`}
            payload={scrape.payload}
            busy={sending}
            onSend={(b) => void decide(() => answerScrape(teamId, msg.who, b))}
          />
        )}
        {leadsMark && <LeadsCard key={`leads-${msg.id}`} ids={leadsMark.payload.split(",").filter(Boolean)} />}
        {replies && <RepliesCard key={`replies-${msg.id}`} payload={replies.payload} busy={sending} onPick={(t) => void send(t)} />}
        {run && (
          <div className="ch-card ch-run">
            <ScrapeProgress
              jobId={run.payload}
              onFinish={async () => {
                const rows = await getThread(teamId, lastId(threadRef.current));
                if (rows.length) setThread((cur) => mergeThread(cur, rows));
              }}
            />
          </div>
        )}
        {approve && (
          <ApproveCard
            busy={sending}
            onProceed={() => void decide(() => approveJob(teamId, approve.payload))}
            onCancel={() => void decide(() => rejectJob(teamId, approve.payload))}
          />
        )}
        {pick && (
          <WritePickCard
            payload={pick.payload}
            busy={sending}
            onSend={(choice, label) => void decide(() => answerWritePick(teamId, msg.who, choice, label))}
          />
        )}
      </>
    );
  };

  return (
    <div className="ch">
      <header className="ch-head">
        <span className="lp-team-icon" style={{ background: team.iconBg }} aria-hidden="true">
          {team.icon}
        </span>
        <div className="ch-head-text">
          <h2 className="lp-chat-title">{team.name}</h2>
          <p className="lp-chat-sub">{members.length ? members.map((m) => firstName(m.name)).join(", ") : "No agents yet"}</p>
        </div>
        <div className="ch-avatars" aria-hidden="true">
          {members.slice(0, 5).map((m) => (
            <Image key={m.id} src={agentImage(m)} alt="" width={28} height={28} />
          ))}
        </div>
        {confirmClear ? (
          <span className="ch-clear">
            <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm ch-danger" onClick={() => void doClear()}>
              Clear
            </button>
            <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={() => setConfirmClear(false)}>
              Cancel
            </button>
          </span>
        ) : (
          <button
            type="button"
            className="lp-btn lp-btn-ghost lp-btn-sm"
            onClick={() => setConfirmClear(true)}
            disabled={thread.length === 0}
          >
            Clear chat
          </button>
        )}
      </header>

      <div className="ch-feed" ref={feed} onScroll={onScroll} aria-live="polite">
        <div className="ch-feed-inner" ref={feedInner}>
        {!loaded ? (
          <p className="pg-note ch-note">Loading the chat…</p>
        ) : thread.length === 0 ? (
          <div className="ch-empty">
            <p className="ch-empty-title">Say hello to {team.name}</p>
            <p className="pg-note">
              Ask a question, or @mention an agent to give it work. For example: &quot;any updates?&quot; or &quot;how many hot
              leads do we have?&quot;
            </p>
          </div>
        ) : (
          thread.map((m, i) => {
            const prev = thread[i - 1];
            const body = stripMarkers(m.text);
            if (!body) return null;
            if (m.who === "system") {
              return (
                <p key={m.id} className="lp-system ch-system">
                  <Icon name="alert" size={13} />
                  {body}
                </p>
              );
            }
            if (m.who === "me") {
              return (
                <div key={m.id} className="lp-msg lp-msg-mine ch-msg">
                  <div className="lp-msg-col is-mine">
                    <div className={`lp-bubble lp-bubble-mine ch-bubble${m.local ? " is-local" : ""}`}>
                      <Rich text={body} mine />
                    </div>
                  </div>
                </div>
              );
            }
            const a = agentOf(m.who);
            const newSpeaker = !prev || prev.who !== m.who;
            return (
              <div key={m.id} className="lp-msg ch-msg">
                {newSpeaker && a ? (
                  <Image src={agentImage(a)} alt="" width={30} height={30} className="lp-msg-av" />
                ) : (
                  <span className="lp-msg-av-space" />
                )}
                <div className="lp-msg-col">
                  {newSpeaker && (
                    <span className="lp-msg-name">
                      {a?.name ?? "Former agent"} {a && <span>{a.role}</span>}
                    </span>
                  )}
                  <div className="lp-bubble lp-bubble-agent ch-bubble">
                    <Rich text={body} />
                  </div>
                  {i === thread.length - 1 && !typing && renderCards(m)}
                </div>
              </div>
            );
          })
        )}
        {typing && (
          <div className="lp-msg ch-msg">
            {typingAgent ? (
              <Image src={agentImage(typingAgent)} alt="" width={30} height={30} className="lp-msg-av" />
            ) : (
              <span className="lp-msg-av-space" />
            )}
            <div className="lp-msg-col">
              <span className="lp-msg-name">{typingAgent ? `${firstName(typingAgent.name)} is typing` : "Typing"}</span>
              <span className="lp-typing" aria-label="Typing">
                <span />
                <span />
                <span />
              </span>
            </div>
          </div>
        )}
        </div>
      </div>

      <div className="ch-composer-wrap">
        {atList.length > 0 && (
          <ul className="ch-at" role="listbox" aria-label="Mention an agent">
            {atList.map((m) => (
              <li key={m.id}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickMention(m.name)}>
                  <Image src={agentImage(m)} alt="" width={22} height={22} />
                  <strong>{m.name}</strong>
                  <span>{m.role}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="ch-composer">
          <textarea
            ref={input}
            className="ch-input"
            rows={1}
            maxLength={CHAT_MESSAGE_MAX}
            value={text}
            placeholder="Message the team. Use @mention for an agent and /lead to pick leads…"
            aria-label="Message the team"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
          />
          <button type="button" className="lp-send ch-send" aria-label="Send" onClick={() => void send()} disabled={!text.trim() || sending}>
            <Icon name="send" size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

/** Message text with @mention pills and line breaks. */
function Rich({ text, mine = false }: { text: string; mine?: boolean }) {
  return (
    <>
      {text.split("\n").map((line, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {splitMentions(line).map((p, j) =>
            p.mention ? (
              <span key={j} className={`lp-mention${mine ? " ch-mention-mine" : ""}`}>
                {p.text}
              </span>
            ) : (
              <Fragment key={j}>{p.text}</Fragment>
            ),
          )}
        </Fragment>
      ))}
    </>
  );
}
