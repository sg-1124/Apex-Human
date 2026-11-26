"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import ScrapeProgress from "@/app/chats/ScrapeProgress";
import DraftActions from "@/components/DraftActions";
import EmptyState from "@/components/EmptyState";
import Icon from "@/components/landing/Icon";
import { AGENT_TYPES, capLabel, isEngineReady } from "@/lib/agentTypes";
import { agentNow, capMode, effectiveAgent, meetingSettings } from "@/lib/agents/derive";
import { useAgentOps } from "@/lib/agents/useAgentOps";
import { useAgentStats } from "@/lib/agents/useAgentStats";
import { tierOf } from "@/lib/ai/engineTypes";
import { hourLabel } from "@/lib/calendar";
import { toLine } from "@/lib/emails/mailto";
import { markSent } from "@/lib/emails/actions";
import { enqueueJob, getJobStatus, sendProposal } from "@/lib/jobs/actions";
import { BUSY_LABEL, STATUS_LABEL, jobSummary, runToast } from "@/lib/jobs/summary";
import { runQueuedJobs, useAgentWork } from "@/lib/jobs/useAgentWork";
import type { AgentWork } from "@/lib/jobs/work";
import { useApp } from "@/lib/store";
import { agentImage, statusPill } from "@/lib/visuals";

type Section = { id: string; label: string; show: boolean };

const LENGTHS = [15, 30, 45, 60];
const HOURS = Array.from({ length: 11 }, (_, i) => 8 + i); // 8 AM – 6 PM

export default function AgentClient({ id }: { id: string }) {
  const router = useRouter();
  const { data, showToast, refreshNavCounts } = useApp();
  const { saveConfig, setPaused, remove } = useAgentOps();
  const stats = useAgentStats()[id];
  const { work, reload } = useAgentWork(id);
  const [running, setRunning] = useState<string | null>(null);
  const [scrapeJob, setScrapeJob] = useState<string | null>(null);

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
  const liveJobs = (work?.jobs ?? []).map((j) => ({
    agentId: j.agentId,
    kind: j.kind,
    status: j.status,
    leadCount: typeof j.params?.leadCount === "number" ? (j.params.leadCount as number) : undefined,
  }));
  const now = agentNow(id, paused, liveJobs);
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

  /** Queue the run, run it now from this tab, then say what happened. */
  async function run(kind: string) {
    if (running) return;
    setRunning(kind);
    try {
      const res = await enqueueJob({ agentId: id, kind });
      if (!res.ok) return showToast(res.error, "error");
      void reload();
      await runQueuedJobs();
      const job = await getJobStatus(res.jobId);
      const t = runToast(job);
      showToast(t.text, t.kind);
      void reload();
      void refreshNavCounts();
    } catch {
      showToast("Something went wrong. Please try again.", "error");
    } finally {
      setRunning(null);
    }
  }

  /** Find leads: asks what to look for, then searches at once (target 10) and shows the live timeline. */
  async function findLeads() {
    if (running) return;
    const first = agent.name.split(/\s+/)[0];
    const what = window.prompt(`What leads should ${first} look for?`)?.trim();
    if (!what) return;
    setRunning("scrape");
    try {
      const res = await enqueueJob({ agentId: id, kind: "scrape", instruction: what, target: 10 });
      if (!res.ok) return showToast(res.error, "error");
      setScrapeJob(res.jobId);
      void reload();
      await fetch("/api/scrape", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: res.jobId }),
      }).catch(() => null);
      void reload();
    } catch {
      showToast("Something went wrong. Please try again.", "error");
    } finally {
      setRunning(null);
    }
  }

  const runBtn = (kind: string, label: string) => (
    <button
      type="button"
      className="lp-btn lp-btn-primary lp-btn-sm"
      onClick={() => void run(kind)}
      disabled={Boolean(running) || paused}
      title={paused ? "Resume this agent to run it" : undefined}
    >
      {running === kind ? BUSY_LABEL[kind] : label}
    </button>
  );

  async function sent(draftId: string) {
    const res = await markSent(draftId);
    if (!res.ok) return showToast(res.error, "error");
    showToast("Marked as sent. The lead moved to Contacted.");
    void reload();
    void refreshNavCounts();
  }

  async function proposalSent(pid: string) {
    const res = await sendProposal(pid);
    if (!res.ok) return showToast(res.error, "error");
    showToast("Proposal marked as sent");
    void reload();
  }

  const copied = (ok: boolean) =>
    showToast(ok ? "Message copied" : "Couldn't copy. Select the text and copy it yourself.", ok ? "success" : "error");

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
              {has("scrape") && (
                <button
                  type="button"
                  className="lp-btn lp-btn-primary lp-btn-sm"
                  onClick={() => void findLeads()}
                  disabled={Boolean(running) || paused}
                  title={paused ? "Resume this agent to run it" : undefined}
                >
                  {running === "scrape" ? BUSY_LABEL.scrape : "Find leads"}
                </button>
              )}
              {has("qualify") && runBtn("qualify", "Qualify leads")}
            </div>
          </div>
          {scrapeJob && (
            <ScrapeProgress
              key={scrapeJob}
              jobId={scrapeJob}
              onFinish={(p) => {
                if (p.status === "failed") showToast(p.error ?? "That search didn't complete. Please try again.", "error");
                else
                  showToast(
                    p.leadsFound
                      ? `Found ${p.leadsFound} ${p.leadsFound === 1 ? "lead" : "leads"} to review. Open the Pending tab in the Leads module.`
                      : "I found no new leads for that search. Try again with more detail, for example the industry, the company size or the location.",
                  );
                void reload();
                void refreshNavCounts();
              }}
            />
          )}
          <LeadsList work={work} />
        </section>
      ) : null}

      {has("research") && (
        <section id="sec-research" className="lp-card ad-sec">
          <div className="ad-sec-bar">
            <h3 className="ad-sec-title">Research</h3>
            {runBtn("research", "Research leads")}
          </div>
          <ResearchList work={work} />
        </section>
      )}

      {has("outreach") && (
        <section id="sec-emails" className="lp-card ad-sec">
          <div className="ad-sec-bar">
            <h3 className="ad-sec-title">Emails</h3>
            {runBtn("outreach", "Run outreach")}
          </div>
          {!work ? (
            <p className="pg-note">Loading…</p>
          ) : work.drafts.length === 0 ? (
            <EmptyState icon="mail" title="No drafts yet." />
          ) : (
            <div className="ad-list">
              {work.drafts.map((d) => (
                <article key={d.id} className="ld-draft">
                  <div className="ad-item-head">
                    <strong>{d.subject}</strong>
                    {d.status === "sent" && <span className="wz-chip">Sent</span>}
                  </div>
                  <span className="tbl-sub">{toLine(d)}</span>
                  <p>{d.body}</p>
                  <DraftActions draft={d} onMarkSent={() => void sent(d.id)} onCopied={copied} />
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {has("proposal") && (
        <section id="sec-proposals" className="lp-card ad-sec">
          <div className="ad-sec-bar">
            <h3 className="ad-sec-title">Proposals</h3>
            {runBtn("proposal", "Generate proposals")}
          </div>
          {!work ? (
            <p className="pg-note">Loading…</p>
          ) : work.proposals.length === 0 ? (
            <EmptyState icon="pen" title="No proposals yet." />
          ) : (
            <div className="ad-list">
              {work.proposals.map((p) => (
                <article key={p.id} className="ld-draft">
                  <div className="ad-item-head">
                    <strong>{p.title}</strong>
                    {p.status === "sent" && <span className="wz-chip">Sent</span>}
                  </div>
                  <span className="tbl-sub">
                    For {p.leadName}
                    {p.company ? ` · ${p.company}` : ""}
                  </span>
                  {p.products.length > 0 && (
                    <span className="tbl-attrs">
                      {p.products.map((name) => (
                        <span key={name} className="wz-chip">
                          {name}
                        </span>
                      ))}
                    </span>
                  )}
                  <details className="ad-more">
                    <summary>Read proposal</summary>
                    <p>{p.body}</p>
                  </details>
                  <DraftActions
                    draft={{ email: p.email, subject: p.title, body: p.body, profileUrl: null, status: p.status }}
                    onMarkSent={() => void proposalSent(p.id)}
                    onCopied={copied}
                  />
                </article>
              ))}
            </div>
          )}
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
        <TasksList work={work} />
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

function LeadsList({ work }: { work: AgentWork | null }) {
  if (!work) return <p className="pg-note">Loading…</p>;
  if (work.leads.length === 0) return <EmptyState icon="users" title="No leads yet." />;
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead>
          <tr>
            <th>Lead</th>
            <th>Company</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          {work.leads.slice(0, 20).map((l) => (
            <tr key={l.id}>
              <td className="tbl-main">
                <span className="tbl-name">{l.name}</span>
                {l.fitReason && <span className="tbl-sub">{l.fitReason}</span>}
              </td>
              <td>{l.company || "—"}</td>
              <td className="tbl-nowrap">{l.qualified || l.score > 0 ? `${l.score} · ${tierOf(l.score)}` : "Not scored"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ResearchList({ work }: { work: AgentWork | null }) {
  if (!work) return <p className="pg-note">Loading…</p>;
  const done = work.leads.filter((l) => l.research);
  if (done.length === 0) return <EmptyState icon="search" title="No research yet." />;
  return (
    <div className="ad-list">
      {done.slice(0, 20).map((l) => (
        <article key={l.id} className="ld-draft">
          <strong>
            {l.name}
            {l.company ? ` · ${l.company}` : ""}
          </strong>
          <p>{l.research?.summary}</p>
          {l.research?.angle && (
            <span className="tbl-sub">
              <b>Angle:</b> {l.research.angle}
            </span>
          )}
        </article>
      ))}
    </div>
  );
}

const when = (d: Date | string) =>
  new Date(d).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function TasksList({ work }: { work: AgentWork | null }) {
  if (!work) return <p className="pg-note">Loading…</p>;
  if (work.jobs.length === 0) return <EmptyState icon="clock" title="No tasks yet." text="Work this agent runs shows here." />;
  return (
    <ul className="ad-tasks">
      {work.jobs.map((j) => {
        const live = j.status === "queued" || j.status === "running";
        const n = typeof j.params?.leadCount === "number" ? (j.params.leadCount as number) : 0;
        return (
          <li key={j.id} className="ad-task">
            <div className="ad-item-head">
              <strong>{capLabel(j.kind)}</strong>
              <span className={`wz-chip ad-task-status is-${j.status}`}>{STATUS_LABEL[j.status] ?? j.status}</span>
            </div>
            <span className="tbl-sub">
              {live
                ? `${n} ${n === 1 ? "lead" : "leads"} · started ${when(j.createdAt)}`
                : j.status === "failed"
                  ? `${j.error ?? "That run didn't complete."} · ${when(j.createdAt)}`
                  : j.status === "done"
                    ? `${jobSummary(j.kind, j.result)} · ${when(j.finishedAt ?? j.createdAt)}`
                    : when(j.createdAt)}
            </span>
          </li>
        );
      })}
    </ul>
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
