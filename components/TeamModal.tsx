"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { TEAM_TEMPLATES, capLabel, type CapabilityId } from "@/lib/agentTypes";
import { useAgentOps } from "@/lib/agents/useAgentOps";
import { useApp, useLiveAgents } from "@/lib/store";
import { TEAM_ICONS, coverageOf, gapsOf, newTeamId, quickCreateType } from "@/lib/teams/membership";
import { useTeamOps } from "@/lib/teams/useTeamOps";
import { agentImage, newAgentId } from "@/lib/visuals";
import Icon from "./landing/Icon";
import Modal from "./Modal";

/** The global "Create a team" form. Mounted once in AppFrame; opened with openTeamModal(). */
export default function TeamModal() {
  const { teamModal, closeTeamModal } = useApp();
  return (
    <Modal open={teamModal.open} onClose={closeTeamModal} title="Create a team" width={760}>
      {teamModal.open && <TeamForm preset={teamModal.members} onDone={closeTeamModal} />}
    </Modal>
  );
}

export function CoverageChips({ rows }: { rows: ReturnType<typeof coverageOf> }) {
  if (rows.length === 0) return null;
  return (
    <div className="tm-cover">
      {rows.map((r) => (
        <span key={r.cap} className={`tm-cov${r.covered ? " is-on" : ""}${r.soon ? " is-soon" : ""}`}>
          {r.covered ? <Icon name="check" size={13} /> : <span className="tm-cov-dot" aria-hidden="true" />}
          {r.covered ? r.label : `missing ${r.label}`}
          {r.soon && " · coming soon"}
        </span>
      ))}
    </div>
  );
}

function GapRow({ cap, onCreated }: { cap: CapabilityId; onCreated: (id: string) => void }) {
  const { showToast } = useApp();
  const { createAgent } = useAgentOps();
  const pick = quickCreateType(cap);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create() {
    const n = name.trim();
    if (!n) return setError("Give the new agent a name.");
    setBusy(true);
    setError("");
    const id = newAgentId();
    const ok = await createAgent({ id, name: n, type: pick.type, capabilities: pick.capabilities, char: null, goal: "" }, null);
    setBusy(false);
    if (!ok) return;
    showToast(`${n} created`);
    onCreated(id);
  }

  return (
    <div className="tm-gap">
      <div className="tm-gap-what">
        <strong>{capLabel(cap)}</strong>
        <span className="wz-hint">New {pick.label}</span>
      </div>
      <input
        className="lp-field tm-gap-name"
        value={name}
        placeholder="Agent name"
        aria-label={`Name for the new ${capLabel(cap)} agent`}
        maxLength={60}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void create();
          }
        }}
      />
      <button type="button" className="lp-btn lp-btn-ink lp-btn-sm" onClick={create} disabled={busy}>
        {busy ? "Creating…" : "Create"}
      </button>
      {error && <p className="tm-error tm-gap-error">{error}</p>}
    </div>
  );
}

function TeamForm({ preset, onDone }: { preset: string[]; onDone: () => void }) {
  const router = useRouter();
  const { showToast } = useApp();
  const agents = useLiveAgents();
  const { createTeam } = useTeamOps();

  const [name, setName] = useState("");
  const [icon, setIcon] = useState<string>(TEAM_ICONS[0].icon);
  const [template, setTemplate] = useState<string>("custom");
  const [members, setMembers] = useState<string[]>(() => preset.filter((id) => agents.some((a) => a.id === id)));
  const [goal, setGoal] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const caps = useMemo(
    () => members.map((id) => agents.find((a) => a.id === id)?.capabilities ?? []),
    [members, agents],
  );
  const coverage = coverageOf(template, caps);
  const gaps = gapsOf(template, caps);

  const toggle = (id: string) => setMembers((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setError("Give the team a name.");
    setBusy(true);
    setError("");
    const id = newTeamId();
    const ok = await createTeam({ id, name: n, icon, template, members, goal: goal.trim() });
    setBusy(false);
    if (!ok) return;
    showToast(`${n} created`);
    onDone();
    router.push(`/teams/${id}`);
  }

  return (
    <form className="tm-form" onSubmit={submit} noValidate>
      <label className="lp-auth-field">
        <span>Team name</span>
        <input
          className="lp-field"
          value={name}
          placeholder="e.g. EMEA Enterprise"
          maxLength={60}
          autoFocus
          onChange={(e) => setName(e.target.value)}
        />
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

      <fieldset className="tm-fs">
        <legend>Template</legend>
        <div className="tm-templates">
          {TEAM_TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`wz-type tm-template${template === t.id ? " is-on" : ""}`}
              aria-pressed={template === t.id}
              onClick={() => setTemplate(t.id)}
            >
              <span className="wz-type-label">{t.label}</span>
              <span className="wz-chips">
                {t.required.length === 0 && t.soon.length === 0 && <span className="wz-chip is-muted">Pick any agents</span>}
                {t.required.map((c) => (
                  <span key={c} className="wz-chip">
                    {capLabel(c)}
                  </span>
                ))}
                {t.soon.map((c) => (
                  <span key={c} className="wz-chip is-soon">
                    {capLabel(c)} · soon
                  </span>
                ))}
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="tm-fs">
        <legend>
          Members <span className="wz-hint">{members.length} selected</span>
        </legend>
        {agents.length === 0 ? (
          <p className="pg-note">You have no agents yet. Create one below, or add agents later.</p>
        ) : (
          <div className="tm-members">
            {agents.map((a) => (
              <label key={a.id} className={`tm-member${members.includes(a.id) ? " is-on" : ""}`}>
                <input type="checkbox" checked={members.includes(a.id)} onChange={() => toggle(a.id)} />
                <Image src={agentImage(a)} alt="" width={32} height={32} className="ag-avatar" />
                <span className="tm-member-who">
                  <span className="tm-member-name">{a.name}</span>
                  <span className="wz-hint">{a.role}</span>
                </span>
              </label>
            ))}
          </div>
        )}
        <CoverageChips rows={coverage} />
      </fieldset>

      {gaps.length > 0 && (
        <div className="tm-gaps">
          <p className="tm-gaps-title">Missing capabilities. Create an agent that has them:</p>
          {gaps.map((g) => (
            <GapRow key={g} cap={g} onCreated={(id) => setMembers((m) => (m.includes(id) ? m : [...m, id]))} />
          ))}
        </div>
      )}

      <label className="lp-auth-field">
        <span>
          Shared goal <span className="wz-hint">(optional)</span>
        </span>
        <textarea
          className="lp-field wz-textarea"
          value={goal}
          maxLength={300}
          placeholder="e.g. Book 10 meetings with clinic owners in Manila this month."
          onChange={(e) => setGoal(e.target.value)}
        />
      </label>

      {error && <p className="tm-error">{error}</p>}

      <div className="tm-actions">
        <button type="button" className="lp-btn lp-btn-ghost" onClick={onDone}>
          Cancel
        </button>
        <button type="submit" className="lp-btn lp-btn-primary" disabled={busy}>
          {busy ? "Creating…" : "Create"}
        </button>
      </div>
    </form>
  );
}
