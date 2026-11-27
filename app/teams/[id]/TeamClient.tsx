"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import EmptyState from "@/components/EmptyState";
import Icon from "@/components/landing/Icon";
import Modal from "@/components/Modal";
import { CoverageChips } from "@/components/TeamModal";
import { agentNow, effectiveAgent } from "@/lib/agents/derive";
import { useApp, useLiveAgents } from "@/lib/store";
import { TEAM_ICONS, coverageOf, teamSubtitle } from "@/lib/teams/membership";
import { useTeamStats } from "@/lib/teams/useStats";
import { useTeamMembersMap, useTeamOps } from "@/lib/teams/useTeamOps";
import { agentImage, statusPill } from "@/lib/visuals";
import PendingApprovals from "./PendingApprovals";

const STATUS_LABEL: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  engaged: "Engaged",
  replied: "Replied",
  meeting: "Meeting",
  won: "Won",
  lost: "Lost",
};

export default function TeamClient({ id }: { id: string }) {
  const router = useRouter();
  const { data, showToast } = useApp();
  const liveAgents = useLiveAgents();
  const membersMap = useTeamMembersMap();
  const { setMembers, deleteTeam } = useTeamOps();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const team = data.teams.find((t) => t.id === id);
  const memberIds = membersMap[id] ?? [];
  const stats = useTeamStats(id, memberIds.join(","));

  if (!team) {
    return (
      <div className="pg pg-center">
        <EmptyState
          icon="users"
          title="Team not found"
          text="This team was deleted or the link is wrong."
          action={
            <Link href="/dashboard" className="lp-btn lp-btn-ghost">
              <Icon name="arrow-left" size={16} />
              Dashboard
            </Link>
          }
        />
      </div>
    );
  }

  const members = memberIds
    .map((mid) => liveAgents.find((a) => a.id === mid))
    .filter((a): a is NonNullable<typeof a> => Boolean(a))
    .map((a) => {
      const view = effectiveAgent(
        a,
        data.config.find((c) => c.agentId === a.id) ?? null,
      );
      const paused = data.states.some((s) => s.agentId === a.id && s.paused);
      return { agent: a, view, now: agentNow(a.id, paused, stats.jobs) };
    });
  const working = members.filter((m) => m.now.status === "working");
  const coverage = coverageOf(
    team.template,
    members.map((m) => m.agent.capabilities),
  );
  const nameOf = (agentId: string) => liveAgents.find((a) => a.id === agentId)?.name ?? "An agent";

  async function removeMember(agentId: string) {
    const name = nameOf(agentId);
    if (await setMembers(id, memberIds.filter((m) => m !== agentId))) showToast(`${name} removed from ${team!.name}`);
  }

  async function doDelete() {
    const name = team!.name;
    if (await deleteTeam(id)) {
      showToast(`${name} deleted`);
      router.push("/dashboard");
    }
  }

  const kpis: [string, string | number][] = [
    ["Meetings", stats.kpis.meetings],
    ["In pipeline", stats.kpis.pipeline],
    ["Leads", stats.kpis.leads],
    ["Avg lead score", stats.kpis.avgScore ?? "—"],
  ];

  return (
    <div className="pg">
      <Link href="/dashboard" className="lp-auth-backlink">
        <Icon name="arrow-left" size={15} />
        Dashboard
      </Link>

      <header className="ad-head">
        <span className="tm-tile tm-tile-lg" style={{ background: team.iconBg }} aria-hidden="true">
          {team.icon}
        </span>
        <div className="ad-who">
          <h2 className="ad-name">{team.name}</h2>
          <p className="ag-role">{teamSubtitle(team.template, members.length)}</p>
          <p className="ad-goal">
            {members.length} {members.length === 1 ? "member" : "members"} · {working.length} working now
          </p>
        </div>
        <div className="ad-actions">
          {confirmDelete ? (
            <>
              <span className="tm-confirm-text">Delete this team?</span>
              <button type="button" className="lp-btn lp-btn-sm tm-danger" onClick={doDelete}>
                Confirm
              </button>
              <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={() => setConfirmDelete(false)}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={() => setEditing(true)}>
                <Icon name="pen" size={15} />
                Edit
              </button>
              <button type="button" className="lp-btn lp-btn-ink lp-btn-sm" onClick={() => setAdding(true)}>
                <Icon name="plus" size={15} />
                Add agents
              </button>
              <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={() => setConfirmDelete(true)}>
                <Icon name="trash" size={15} />
                Delete team
              </button>
            </>
          )}
        </div>
      </header>

      <div className="tm-kpis">
        {kpis.map(([label, n]) => (
          <div key={label} className="lp-card cal-stat">
            <span className="cal-stat-label">{label}</span>
            <span className="cal-stat-num">{n}</span>
          </div>
        ))}
      </div>

      <section className="lp-card ad-sec">
        <h3 className="ad-sec-title">Working now</h3>
        {working.length === 0 ? (
          <p className="pg-note tm-gap-top">Nobody is working right now.</p>
        ) : (
          <div className="tm-working">
            {working.map((m) => (
              <Link key={m.agent.id} href={`/agents/${m.agent.id}`} className="tm-working-item">
                <Image src={agentImage(m.agent)} alt="" width={28} height={28} className="ag-avatar" />
                <span>
                  <strong>{m.view.name}</strong> · {m.now.task}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="lp-card ad-sec">
        <h3 className="ad-sec-title">Coverage</h3>
        {coverage.length === 0 ? (
          <p className="pg-note tm-gap-top">A custom team has no required jobs. Add any agents you like.</p>
        ) : (
          <CoverageChips rows={coverage} />
        )}
      </section>

      <section className="lp-card ad-sec">
        <div className="ad-sec-bar">
          <h3 className="ad-sec-title">Members</h3>
          <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={() => setAdding(true)}>
            <Icon name="plus" size={15} />
            Add agents
          </button>
        </div>
        {members.length === 0 ? (
          <p className="pg-note tm-gap-top">No agents on this team yet. Use &quot;Add agents&quot; to build it out.</p>
        ) : (
          <ul className="tm-list">
            {members.map((m) => {
              const pill = statusPill(m.now.status);
              const n = stats.perAgent[m.agent.id] ?? 0;
              return (
                <li key={m.agent.id} className="tm-row">
                  <Link href={`/agents/${m.agent.id}`} className="tm-row-main">
                    <Image src={agentImage(m.agent)} alt="" width={40} height={40} className="ag-avatar" />
                    <span className="tm-member-who">
                      <span className="tm-member-name">{m.view.name}</span>
                      <span className="wz-hint">{m.view.role}</span>
                    </span>
                  </Link>
                  <span className="tm-row-count">
                    {n} {n === 1 ? "lead" : "leads"}
                  </span>
                  <span className={pill.className}>{pill.label}</span>
                  <button
                    type="button"
                    className="md-close tm-row-x"
                    aria-label={`Remove ${m.view.name} from ${team.name}`}
                    title="Remove from team"
                    onClick={() => removeMember(m.agent.id)}
                  >
                    <Icon name="x" size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="lp-card ad-sec">
        <h3 className="ad-sec-title">Team leads</h3>
        {stats.leads.length === 0 ? (
          <p className="pg-note tm-gap-top">No leads in this team&apos;s book yet.</p>
        ) : (
          <ul className="tm-list">
            {stats.leads.map((l) => (
              <li key={l.id} className="tm-row">
                <span className="tm-member-who tm-row-main">
                  <span className="tm-member-name">{l.name}</span>
                  <span className="wz-hint">{[l.title, l.company].filter(Boolean).join(" · ") || "—"}</span>
                </span>
                <span className="pill">{STATUS_LABEL[l.status] ?? l.status}</span>
                <span className="tm-row-count">Score {l.score}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <PendingApprovals teamId={id} nameOf={nameOf} />

      <section className="lp-card ad-sec">
        <h3 className="ad-sec-title">Shared goal</h3>
        <p className={team.goal ? "ad-goal" : "pg-note tm-gap-top"}>
          {team.goal || "No shared goal yet. Add one with Edit."}
        </p>
      </section>

      <section className="lp-card ad-sec">
        <h3 className="ad-sec-title">Recent activity</h3>
        {stats.activity.length === 0 ? (
          <p className="pg-note tm-gap-top">Nothing yet. Work this team does shows here.</p>
        ) : (
          <ul className="tm-activity">
            {stats.activity.map((a) => (
              <li key={a.id}>
                <strong>{nameOf(a.agentId)}</strong> {a.text}
              </li>
            ))}
          </ul>
        )}
      </section>

      <AddAgentsModal
        open={adding}
        onClose={() => setAdding(false)}
        teamId={id}
        teamName={team.name}
        memberIds={memberIds}
      />
      <Modal open={editing} onClose={() => setEditing(false)} title="Edit team">
        {editing && (
          <EditTeamForm
            teamId={id}
            name={team.name}
            icon={team.icon}
            goal={team.goal}
            onDone={() => setEditing(false)}
          />
        )}
      </Modal>
    </div>
  );
}

function AddAgentsModal({
  open,
  onClose,
  teamId,
  teamName,
  memberIds,
}: {
  open: boolean;
  onClose: () => void;
  teamId: string;
  teamName: string;
  memberIds: string[];
}) {
  const { showToast } = useApp();
  const agents = useLiveAgents();
  const { setMembers } = useTeamOps();
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const others = agents.filter((a) => !memberIds.includes(a.id));

  function close() {
    setPicked([]);
    onClose();
  }

  async function add() {
    if (picked.length === 0) return;
    setBusy(true);
    const ok = await setMembers(teamId, [...memberIds, ...picked]);
    setBusy(false);
    if (!ok) return;
    showToast(`${picked.length} ${picked.length === 1 ? "agent" : "agents"} added to ${teamName}`);
    close();
  }

  return (
    <Modal open={open} onClose={close} title={`Add agents to ${teamName}`}>
      {others.length === 0 ? (
        <p className="pg-note">Every agent is already on this team.</p>
      ) : (
        <div className="tm-form">
          <div className="tm-members tm-members-1">
            {others.map((a) => (
              <label key={a.id} className={`tm-member${picked.includes(a.id) ? " is-on" : ""}`}>
                <input
                  type="checkbox"
                  checked={picked.includes(a.id)}
                  onChange={() =>
                    setPicked((p) => (p.includes(a.id) ? p.filter((x) => x !== a.id) : [...p, a.id]))
                  }
                />
                <Image src={agentImage(a)} alt="" width={32} height={32} className="ag-avatar" />
                <span className="tm-member-who">
                  <span className="tm-member-name">{a.name}</span>
                  <span className="wz-hint">{a.role}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="tm-actions">
            <button type="button" className="lp-btn lp-btn-ghost" onClick={close}>
              Cancel
            </button>
            <button type="button" className="lp-btn lp-btn-primary" onClick={add} disabled={busy || picked.length === 0}>
              {busy ? "Adding…" : picked.length > 0 ? `Add ${picked.length}` : "Add"}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function EditTeamForm({
  teamId,
  name: startName,
  icon: startIcon,
  goal: startGoal,
  onDone,
}: {
  teamId: string;
  name: string;
  icon: string;
  goal: string;
  onDone: () => void;
}) {
  const { showToast } = useApp();
  const { updateTeam } = useTeamOps();
  const [name, setName] = useState(startName);
  const [icon, setIcon] = useState(startIcon);
  const [goal, setGoal] = useState(startGoal);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Give the team a name.");
    setBusy(true);
    const ok = await updateTeam(teamId, { name: name.trim(), icon, goal: goal.trim() });
    setBusy(false);
    if (!ok) return;
    showToast("Team saved");
    onDone();
  }

  return (
    <form className="tm-form" onSubmit={save} noValidate>
      <label className="lp-auth-field">
        <span>Team name</span>
        <input className="lp-field" value={name} maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} />
      </label>
      <fieldset className="tm-fs">
        <legend>Icon</legend>
        <div className="tm-icons">
          {TEAM_ICONS.map((i) => (
            <button
              key={i.icon}
              type="button"
              className={`tm-icon${icon === i.icon ? " is-on" : ""}`}
              style={{ background: i.bg }}
              aria-pressed={icon === i.icon}
              onClick={() => setIcon(i.icon)}
            >
              {i.icon}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="lp-auth-field">
        <span>Shared goal</span>
        <textarea className="lp-field wz-textarea" value={goal} maxLength={300} onChange={(e) => setGoal(e.target.value)} />
      </label>
      {error && <p className="tm-error">{error}</p>}
      <div className="tm-actions">
        <button type="button" className="lp-btn lp-btn-ghost" onClick={onDone}>
          Cancel
        </button>
        <button type="submit" className="lp-btn lp-btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
