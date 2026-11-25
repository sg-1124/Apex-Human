"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import EmptyState from "@/components/EmptyState";
import Icon from "@/components/landing/Icon";
import { AGENT_TYPES, capLabel, isEngineReady } from "@/lib/agentTypes";
import { agentNow, capMode, effectiveAgent, meetingSettings } from "@/lib/agents/derive";
import { useAgentOps } from "@/lib/agents/useAgentOps";
import { useAgentStats } from "@/lib/agents/useAgentStats";
import { hourLabel } from "@/lib/calendar";
import { useApp } from "@/lib/store";
import { agentImage, statusPill } from "@/lib/visuals";

type Section = { id: string; label: string; show: boolean };

const LENGTHS = [15, 30, 45, 60];
const HOURS = Array.from({ length: 11 }, (_, i) => 8 + i); // 8 AM – 6 PM

export default function AgentClient({ id }: { id: string }) {
  const router = useRouter();
  const { data, showToast } = useApp();
  const { saveConfig, setPaused, remove } = useAgentOps();
  const stats = useAgentStats()[id];

  const base = data.agents.find((a) => a.id === id);
  const state = data.states.find((s) => s.agentId === id);
  const config = data.config.find((c) => c.agentId === id) ?? null;

  if (!base || state?.removed) {
    return (
      <div className="pg pg-center">
        <EmptyState
          icon="bot"
          title="Agent not found"
          text="This agent was deleted or the link is wrong."
          action={
            <Link href="/agents" className="lp-btn lp-btn-ghost">
              <Icon name="arrow-left" size={16} />
              All agents
            </Link>
          }
        />
      </div>
    );
  }

  const agent = effectiveAgent(base, config);
  const paused = Boolean(state?.paused);
  const now = agentNow(id, paused, []);
  const pill = statusPill(now.status);
  const caps = agent.capabilities;
  const has = (c: string) => caps.includes(c);

  const sections: Section[] = [
    { id: "overview", label: "Overview", show: true },
    { id: "leads", label: "Leads", show: has("scrape") || has("qualify") },
    { id: "research", label: "Research", show: has("research") },
    { id: "emails", label: "Emails", show: has("outreach") },
    { id: "proposals", label: "Proposals", show: has("proposal") },
    { id: "reachouts", label: "Reach Outs", show: has("follow-up") },
    { id: "meetings", label: "Meetings", show: has("book-meeting") },
    { id: "tasks", label: "Tasks", show: true },
    { id: "performance", label: "Performance", show: true },
    { id: "configuration", label: "Configuration", show: true },
  ].filter((s) => s.show);

  const jump = (sid: string) => document.getElementById(`sec-${sid}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  async function togglePause() {
    if (await setPaused(id, !paused)) showToast(`${agent.name} ${paused ? "resumed" : "paused"}`);
  }

  async function del() {
    // No confirm on this page (built as-is; the Agents list needs a second click).
    if (await remove(id)) {
      showToast(`${agent.name} deleted`);
      router.push("/agents");
    }
  }

  const later = (what: string, m: number) => (
    <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" disabled title={`Comes in milestone ${m}`}>
      {what}
    </button>
  );

  return (
    <div className="pg">
      <Link href="/agents" className="lp-auth-backlink">
        <Icon name="arrow-left" size={15} />
        All agents
      </Link>

      <header className="ad-head">
        <Image src={agentImage(base)} alt="" width={84} height={84} className="ag-avatar ad-avatar" />
        <div className="ad-who">
          <div className="ad-name-row">
            <h2 className="ad-name">{agent.name}</h2>
            <span className={pill.className}>{pill.label}</span>
          </div>
          <p className="ag-role">{agent.role}</p>
          {agent.goal && <p className="ad-goal">🎯 {agent.goal}</p>}
        </div>
        <div className="ad-actions">
          <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={togglePause}>
            {paused ? "Resume" : "Pause"}
          </button>
          <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={() => jump("configuration")}>
            Edit
          </button>
          <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={del}>
            <Icon name="trash" size={15} />
            Delete
          </button>
        </div>
      </header>

      <nav className="ad-tabs" aria-label="Agent sections">
        {sections.map((s) => (
          <button key={s.id} type="button" onClick={() => jump(s.id)}>
            {s.label}
          </button>
        ))}
      </nav>

      <section id="sec-overview" className="lp-card ad-sec">
        <h3 className="ad-sec-title">Overview</h3>
        <dl className="ad-facts">
          <div>
            <dt>Type</dt>
            <dd>{AGENT_TYPES.find((t) => t.id === agent.type)?.label ?? agent.type}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>{now.task}</dd>
          </div>
          <div>
            <dt>Jobs</dt>
            <dd className="ad-chips">
              {caps.length === 0 ? (
                <span className="pg-note">No jobs</span>
              ) : (
                caps.map((c) => (
                  <span key={c} className={`wz-chip${isEngineReady(c) ? "" : " is-soon"}`}>
                    {capLabel(c)}
                    {!isEngineReady(c) && " · coming soon"}
                  </span>
                ))
              )}
            </dd>
          </div>
        </dl>
      </section>

      {has("scrape") || has("qualify") ? (
        <section id="sec-leads" className="lp-card ad-sec">
          <div className="ad-sec-bar">
            <h3 className="ad-sec-title">Leads</h3>
            <div className="pg-actions">
              {has("scrape") && later("Find leads", 8)}
              {has("qualify") && later("Qualify leads", 7)}
            </div>
          </div>
          <EmptyState icon="users" title="No leads yet." />
        </section>
      ) : null}

      {has("research") && (
        <section id="sec-research" className="lp-card ad-sec">
          <div className="ad-sec-bar">
            <h3 className="ad-sec-title">Research</h3>
            {later("Research leads", 7)}
          </div>
          <EmptyState icon="search" title="No research yet." />
        </section>
      )}

      {has("outreach") && (
        <section id="sec-emails" className="lp-card ad-sec">
          <div className="ad-sec-bar">
            <h3 className="ad-sec-title">Emails</h3>
            {later("Run outreach", 7)}
          </div>
          <EmptyState icon="mail" title="No drafts yet." />
        </section>
      )}

      {has("proposal") && (
        <section id="sec-proposals" className="lp-card ad-sec">
          <div className="ad-sec-bar">
            <h3 className="ad-sec-title">Proposals</h3>
            {later("Generate proposals", 7)}
          </div>
          <EmptyState icon="pen" title="No proposals yet." />
        </section>
      )}

      {has("follow-up") && (
        <section id="sec-reachouts" className="lp-card ad-sec">
          <h3 className="ad-sec-title">Reach Outs</h3>
          <EmptyState icon="repeat" title="Follow-ups aren't available yet." />
        </section>
      )}

      {has("book-meeting") && (
        <section id="sec-meetings" className="lp-card ad-sec">
          <h3 className="ad-sec-title">Meetings</h3>
          <EmptyState icon="calendar" title="No meetings booked yet." />
        </section>
      )}

      <section id="sec-tasks" className="lp-card ad-sec">
        <h3 className="ad-sec-title">Tasks</h3>
        <EmptyState icon="clock" title="No tasks yet." text="Work this agent runs shows here." />
      </section>

      <section id="sec-performance" className="lp-card ad-sec">
        <h3 className="ad-sec-title">Performance</h3>
        <div className="ad-perf">
          {[
            ["Leads worked", stats?.leads ?? 0],
            ["Drafts sent", stats?.sent ?? 0],
            ["Reply rate", "—"],
            ["Researched", stats?.researched ?? 0],
          ].map(([label, n]) => (
            <div key={label as string} className="ad-perf-item">
              <span className="cal-stat-label">{label}</span>
              <span className="cal-stat-num">{n}</span>
            </div>
          ))}
        </div>
      </section>

      <Configuration
        key={`${id}:${agent.role}:${agent.goal}`}
        agentId={id}
        name={agent.name}
        role={agent.role}
        goal={agent.goal}
        caps={caps}
        settings={agent.settings}
        onSave={saveConfig}
        notify={showToast}
      />
    </div>
  );
}

function Configuration({
  agentId,
  name,
  role,
  goal,
  caps,
  settings,
  onSave,
  notify,
}: {
  agentId: string;
  name: string;
  role: string;
  goal: string;
  caps: string[];
  settings: Record<string, Record<string, unknown>>;
  onSave: ReturnType<typeof useAgentOps>["saveConfig"];
  notify: (t: string, k?: "success" | "error") => void;
}) {
  const ms = meetingSettings(settings["book-meeting"]);
  const [roleV, setRoleV] = useState(role);
  const [goalV, setGoalV] = useState(goal);
  const [mType, setMType] = useState(ms.type);
  const [mLen, setMLen] = useState(ms.duration);
  const [mStart, setMStart] = useState(ms.windowStart);
  const [mEnd, setMEnd] = useState(ms.windowEnd);
  const [mWeek, setMWeek] = useState(ms.weekdaysOnly);
  const [busy, setBusy] = useState(false);
  const lengths = useMemo(() => (LENGTHS.includes(ms.duration) ? LENGTHS : [...LENGTHS, ms.duration].sort((a, b) => a - b)), [ms.duration]);
  const roleOptions = AGENT_TYPES.filter((t) => t.id !== "custom").map((t) => t.label);
  if (!roleOptions.includes(role)) roleOptions.unshift(role);

  async function setMode(cap: string, mode: "ask" | "auto") {
    const next = { ...settings, [cap]: { ...(settings[cap] ?? {}), mode } };
    if (await onSave(agentId, { settings: next })) notify(`${capLabel(cap)}: ${mode === "auto" ? "Auto" : "Ask"}`);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (mStart >= mEnd) return notify("The booking window must end after it starts.", "error");
    setBusy(true);
    const patch: Parameters<typeof onSave>[1] = { role: roleV, goal: goalV };
    if (caps.includes("book-meeting")) {
      patch.settings = {
        ...settings,
        "book-meeting": {
          ...(settings["book-meeting"] ?? {}),
          type: mType.trim() || "Meeting",
          duration: mLen,
          windowStart: mStart,
          windowEnd: mEnd,
          weekdaysOnly: mWeek,
        },
      };
    }
    const ok = await onSave(agentId, patch);
    setBusy(false);
    if (ok) notify("Changes saved");
  }

  return (
    <section id="sec-configuration" className="lp-card ad-sec">
      <h3 className="ad-sec-title">Configuration</h3>
      <form className="ad-config" onSubmit={save}>
        <label className="lp-auth-field">
          <span>Role</span>
          <select className="lp-field ad-select" value={roleV} onChange={(e) => setRoleV(e.target.value)}>
            {roleOptions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>

        <label className="lp-auth-field">
          <span>Goal</span>
          <textarea
            className="lp-field wz-textarea"
            rows={3}
            maxLength={600}
            value={goalV}
            onChange={(e) => setGoalV(e.target.value)}
            placeholder={`What should ${name} aim for?`}
          />
          <span className="wz-hint">Only the first sentence is saved.</span>
        </label>

        <div className="lp-auth-field">
          <span>Autonomy</span>
          <p className="wz-hint">Ask: {name} waits for your Proceed. Auto: {name} starts at once. Saves right away.</p>
          {caps.length === 0 && <p className="pg-note">This agent has no jobs.</p>}
          <div className="ad-auto">
            {caps.map((c) => {
              const ready = isEngineReady(c);
              const mode = capMode(settings, c);
              return (
                <div key={c} className="lp-set-row ad-auto-row">
                  <div>
                    <div className="lp-set-label">{capLabel(c)}</div>
                    {!ready && <div className="lp-set-hint">Coming soon</div>}
                  </div>
                  <div className="lp-seg" role="group" aria-label={`${capLabel(c)}: ask first or run on its own`}>
                    {(["ask", "auto"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={mode === m}
                        disabled={!ready}
                        onClick={() => mode !== m && setMode(c, m)}
                      >
                        {m === "ask" ? "Ask" : "Auto"}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {caps.includes("book-meeting") && (
          <fieldset className="ad-meet">
            <legend>Meeting booking</legend>
            <label className="lp-auth-field">
              <span>Meeting type</span>
              <input className="lp-field" maxLength={60} value={mType} onChange={(e) => setMType(e.target.value)} />
            </label>
            <label className="lp-auth-field">
              <span>Length</span>
              <select className="lp-field ad-select" value={mLen} onChange={(e) => setMLen(Number(e.target.value))}>
                {lengths.map((l) => (
                  <option key={l} value={l}>
                    {l} min
                  </option>
                ))}
              </select>
            </label>
            <div className="lp-auth-field">
              <span>Book between</span>
              <div className="ad-window">
                <select
                  className="lp-field ad-select"
                  aria-label="Earliest start"
                  value={mStart}
                  onChange={(e) => setMStart(Number(e.target.value))}
                >
                  {HOURS.map((h) => (
                    <option key={h} value={h}>
                      {hourLabel(h)}
                    </option>
                  ))}
                </select>
                <span>and</span>
                <select
                  className="lp-field ad-select"
                  aria-label="Latest end"
                  value={mEnd}
                  onChange={(e) => setMEnd(Number(e.target.value))}
                >
                  {HOURS.map((h) => (
                    <option key={h} value={h}>
                      {hourLabel(h)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <label className="wz-check">
              <input type="checkbox" checked={mWeek} onChange={(e) => setMWeek(e.target.checked)} />
              Weekdays only
            </label>
          </fieldset>
        )}

        <div>
          <button type="submit" className="lp-btn lp-btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </section>
  );
}
