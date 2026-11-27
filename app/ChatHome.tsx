"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import Icon from "@/components/landing/Icon";
import { getApprovalCounts } from "@/lib/chat/actions";
import { CHAT_MESSAGE_MAX } from "@/lib/jobs/limits";
import { useApp, useLiveAgents } from "@/lib/store";
import { membersOfTeam } from "@/lib/teams/membership";
import { removedIds } from "@/lib/teams/useTeamOps";
import { agentImage } from "@/lib/visuals";

const STARTERS: { text: string; cap: string }[] = [
  { text: "Find 25 finance leads in Texas", cap: "scrape" },
  { text: "Draft emails for my ready leads", cap: "outreach" },
  { text: "Score my newest leads", cap: "qualify" },
  { text: "Book meetings with my hot leads", cap: "book-meeting" },
];

const TIPS = [
  "Tip: @mention an agent to give it work, or just say what you want and the right agent picks it up.",
  "Tip: set a job to Auto on an agent's page, and that step starts without asking Proceed.",
  "Tip: ask \"any updates?\" in a team chat to hear what your agents really did.",
];

const SLIDE_MS = 6000;
const firstName = (n: string) => n.trim().split(/\s+/)[0] ?? n;

/**
 * Chat home. With no agents: "Hire your first agent".
 * Else: pick an agent, type (or pick a starter), and the message goes to that agent's team chat.
 */
export default function ChatHome() {
  const router = useRouter();
  const { data, showToast, openTeamModal, setActiveTeamId, setPendingSend } = useApp();
  const agents = useLiveAgents();
  const [agentId, setAgentId] = useState("");
  const [text, setText] = useState("");
  const [counts, setCounts] = useState<{ teamId: string; n: number }[]>([]);
  const [slide, setSlide] = useState(0);
  const [hover, setHover] = useState(false);

  const removed = useMemo(() => removedIds(data), [data]);
  const teamOf = (id: string) => data.teams.find((t) => membersOfTeam(t, data.teamMembers, removed).includes(id)) ?? null;
  const agent = agents.find((a) => a.id === agentId) ?? agents[0] ?? null;

  useEffect(() => {
    getApprovalCounts()
      .then(setCounts)
      .catch(() => setCounts([]));
  }, []);

  const slides = useMemo(() => {
    const waiting = counts
      .map((c) => ({ c, team: data.teams.find((t) => t.id === c.teamId) }))
      .filter((x) => x.team && x.c.n > 0)
      .map((x) => ({ text: `${x.c.n} ${x.c.n === 1 ? "approval" : "approvals"} waiting in ${x.team!.name}`, teamId: x.team!.id }));
    return waiting.length ? waiting : TIPS.map((t) => ({ text: t, teamId: "" }));
  }, [counts, data.teams]);

  useEffect(() => {
    if (hover || slides.length < 2) return;
    const t = setInterval(() => setSlide((s) => (s + 1) % slides.length), SLIDE_MS);
    return () => clearInterval(t);
  }, [hover, slides.length]);

  if (agents.length === 0) {
    return (
      <div className="pg pg-center">
        <div className="hire">
          <div className="lp-avatars is-static is-center" aria-hidden="true">
            {["sam", "pat", "theo", "maya", "kai"].map((n) => (
              <Image key={n} src={`/agents/${n}.jpg`} alt="" width={48} height={48} />
            ))}
          </div>
          <h1 className="hire-title">Hire your first agent</h1>
          <p className="hire-text">
            Agents research leads, write first emails and follow up. Nothing goes out until you approve it.
          </p>
          <Link href="/create" className="lp-btn lp-btn-primary">
            <Icon name="plus" size={16} />
            Add an agent
          </Link>
        </div>
      </div>
    );
  }

  function openChat(teamId: string) {
    setActiveTeamId(teamId);
    router.push("/chats");
  }

  function send(e?: FormEvent) {
    e?.preventDefault();
    const body = text.trim();
    if (!body || !agent) return;
    const team = teamOf(agent.id);
    if (!team) {
      showToast(`${firstName(agent.name)} isn't on a team yet. Add them to one to chat.`, "error");
      openTeamModal([agent.id]);
      return;
    }
    setPendingSend({ teamId: team.id, text: `@${firstName(agent.name)} ${body}` });
    openChat(team.id);
  }

  function starter(s: { text: string; cap: string }) {
    const able = agents.find((a) => (a.capabilities ?? []).includes(s.cap));
    if (able) setAgentId(able.id);
    setText(s.text);
  }

  const current = slides[slide % slides.length];

  return (
    <div className="pg pg-center">
      <div className="hm">
        <h1 className="hire-title">What should your team work on?</h1>

        <form className="hm-composer" onSubmit={send}>
          <div className="hm-row">
            {agent && <Image src={agentImage(agent)} alt="" width={28} height={28} className="hm-av" />}
            <select
              className="hm-pick"
              aria-label="Ask an agent"
              value={agent?.id ?? ""}
              onChange={(e) => setAgentId(e.target.value)}
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {a.role}
                </option>
              ))}
            </select>
          </div>
          <textarea
            className="hm-input"
            rows={3}
            maxLength={CHAT_MESSAGE_MAX}
            value={text}
            placeholder={agent ? `What should ${firstName(agent.name)} do?` : "What should your team do?"}
            aria-label="Your request"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          <div className="hm-actions">
            <button type="submit" className="lp-btn lp-btn-primary lp-btn-sm" disabled={!text.trim()}>
              <Icon name="send" size={15} />
              Send
            </button>
          </div>
        </form>

        <div className="hm-starters">
          {STARTERS.map((s) => (
            <button key={s.text} type="button" className="lp-card hm-starter" onClick={() => starter(s)}>
              {s.text}
            </button>
          ))}
        </div>

        <div
          className="hm-slide"
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          aria-live="polite"
        >
          {current.teamId ? (
            <button type="button" className="hm-slide-btn" onClick={() => openChat(current.teamId)}>
              <Icon name="bell" size={15} />
              {current.text}
              <Icon name="arrow-right" size={15} />
            </button>
          ) : (
            <p className="hm-tip">{current.text}</p>
          )}
          {slides.length > 1 && (
            <div className="hm-dots" role="tablist" aria-label="Slides">
              {slides.map((s, i) => (
                <button
                  key={s.text}
                  type="button"
                  role="tab"
                  aria-selected={i === slide % slides.length}
                  aria-label={`Slide ${i + 1}`}
                  onClick={() => setSlide(i)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
