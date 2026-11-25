"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import EmptyState from "@/components/EmptyState";
import Icon from "@/components/landing/Icon";
import { agentNow } from "@/lib/agents/derive";
import { greeting } from "@/lib/shell/nav";
import { useApp, useLiveAgents } from "@/lib/store";
import { teamSubtitle } from "@/lib/teams/membership";
import { useDashboardStats } from "@/lib/teams/useStats";
import { useTeamMembersMap } from "@/lib/teams/useTeamOps";
import { agentImage } from "@/lib/visuals";

const RING_MAX = 8;

/** Where agent i of n sits on the ellipse, in % of the ring box. Starts at the top. */
function ringSpot(i: number, n: number) {
  const a = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(n, 1);
  return { left: 50 + 42 * Math.cos(a), top: 50 + 40 * Math.sin(a) };
}

export default function HomeClient() {
  const { user, data, openTeamModal } = useApp();
  const agents = useLiveAgents();
  const membersMap = useTeamMembersMap();
  const stats = useDashboardStats();
  const [hello, setHello] = useState("Hello");
  const [month, setMonth] = useState("");
  const [filter, setFilter] = useState<string>("all");

  // The greeting and month use the visitor's own clock, so they are set in the browser.
  useEffect(() => {
    const now = new Date();
    setHello(greeting(now.getHours()));
    setMonth(now.toLocaleString("en", { month: "long" }).toUpperCase());
  }, []);

  // If the filtered team is deleted, go back to All.
  useEffect(() => {
    if (filter !== "all" && !data.teams.some((t) => t.id === filter)) setFilter("all");
  }, [filter, data.teams]);

  const first = user?.name.split(" ")[0] ?? "";
  const pausedIds = useMemo(() => new Set(data.states.filter((s) => s.paused).map((s) => s.agentId)), [data.states]);
  const nowOf = (id: string) => agentNow(id, pausedIds.has(id), stats.jobs);

  const shown = filter === "all" ? agents : agents.filter((a) => (membersMap[filter] ?? []).includes(a.id));
  const shownIds = new Set(shown.map((a) => a.id));
  const workingCount = shown.filter((a) => nowOf(a.id).status === "working").length;
  const taskCount = stats.jobs.filter((j) => shownIds.has(j.agentId)).length;
  const leadsWorked = shown.reduce((sum, a) => sum + (stats.monthLeads[a.id] ?? 0), 0);
  const lines = stats.activity.filter((a) => shownIds.has(a.agentId)).slice(0, 2);
  const onRing = shown.slice(0, RING_MAX);
  const nameOf = (id: string) => agents.find((a) => a.id === id)?.name ?? "An agent";

  return (
    <div className="pg">
      <div className="pg-hello">
        <h2 className="pg-greet">
          {hello}, {first}!
        </h2>
      </div>

      <div className="pg-bar">
        <h3 className="pg-sub">All agents</h3>
        <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={() => openTeamModal()}>
          <Icon name="plus" size={15} />
          New team
        </button>
      </div>

      <section className="db-hub" aria-label="Your agents">
        <div className="db-hub-top">
          <div className="db-filters" role="group" aria-label="Show agents from">
            <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
              All
            </button>
            {data.teams.map((t) => (
              <button key={t.id} type="button" aria-pressed={filter === t.id} onClick={() => setFilter(t.id)}>
                <span aria-hidden="true">{t.icon}</span> {t.name}
              </button>
            ))}
          </div>
          <span className="db-live">
            <span className={`db-live-dot${workingCount > 0 ? " is-on" : ""}`} aria-hidden="true" />
            {workingCount} live
          </span>
        </div>

        <div className="db-ring">
          <div className="db-ellipse" aria-hidden="true" />
          <div className="db-centre">
            <span className="db-centre-num">{leadsWorked}</span>
            <span className="db-centre-label">LEADS WORKED {month}</span>
            <span className="db-centre-sub">
              ⚡ {workingCount} working · {taskCount} {taskCount === 1 ? "task" : "tasks"}
            </span>
          </div>

          {onRing.length === 0 ? (
            <div className="db-ring-empty">
              {agents.length === 0 ? (
                <Link href="/create" className="lp-btn lp-btn-sm db-ring-cta">
                  <Icon name="plus" size={15} />
                  Add your first agent
                </Link>
              ) : (
                <span>No agents on this team yet.</span>
              )}
            </div>
          ) : (
            onRing.map((a, i) => {
              const spot = ringSpot(i, onRing.length);
              const now = nowOf(a.id);
              return (
                <Link
                  key={a.id}
                  href={`/agents/${a.id}`}
                  className={`db-agent${now.status === "working" ? " is-working" : ""}`}
                  style={{ left: `${spot.left}%`, top: `${spot.top}%` }}
                >
                  <Image src={agentImage(a)} alt="" width={56} height={56} className="db-agent-img" />
                  <span className="db-agent-name">{a.name}</span>
                  <span className="db-agent-task">{now.task}</span>
                </Link>
              );
            })
          )}
        </div>

        {shown.length > RING_MAX && (
          <p className="db-more">
            +{shown.length - RING_MAX} more on the{" "}
            <Link href="/agents" className="db-link">
              Agents page
            </Link>
          </p>
        )}

        <ul className="db-lines">
          {lines.length === 0 ? (
            <li className="db-line-empty">No activity yet. Give a team some work and it shows here.</li>
          ) : (
            lines.map((l) => (
              <li key={l.id}>
                <strong>{nameOf(l.agentId)}</strong> {l.text}
              </li>
            ))
          )}
        </ul>
      </section>

      <div className="pg-bar db-teams-bar">
        <h3 className="pg-sub">Teams</h3>
      </div>

      {data.teams.length === 0 ? (
        <div className="lp-card pg-card">
          <EmptyState
            icon="users"
            title="No teams yet"
            text="Put your agents into a team to give them work in a team chat."
            action={
              <button type="button" className="lp-btn lp-btn-primary" onClick={() => openTeamModal()}>
                <Icon name="plus" size={16} />
                Create your first team
              </button>
            }
          />
        </div>
      ) : (
        <div className="ag-grid">
          {data.teams.map((t) => {
            const ids = membersMap[t.id] ?? [];
            const leads = ids.reduce((sum, id) => sum + (stats.acceptedLeads[id] ?? 0), 0);
            const working = ids.filter((id) => nowOf(id).status === "working").length;
            return (
              <Link key={t.id} href={`/teams/${t.id}`} className="lp-card db-team">
                <span className="tm-tile" style={{ background: t.iconBg }} aria-hidden="true">
                  {t.icon}
                </span>
                <span className="db-team-name">{t.name}</span>
                <span className="wz-hint">{teamSubtitle(t.template, ids.length)}</span>
                <span className="db-team-stats">
                  {(
                    [
                      ["Leads", leads],
                      ["Members", ids.length],
                      ["Working", working],
                    ] as const
                  ).map(([label, n]) => (
                    <span key={label} className="db-team-stat">
                      <span className="cal-stat-label">{label}</span>
                      <span className="db-team-num">{n}</span>
                    </span>
                  ))}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
