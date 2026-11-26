"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import ConfirmDelete from "@/components/ConfirmDelete";
import CsvPicker from "@/components/CsvPicker";
import EmptyState from "@/components/EmptyState";
import Icon from "@/components/landing/Icon";
import Modal from "@/components/Modal";
import {
  addLead,
  advanceLead,
  deleteLead,
  getLeadDetail,
  getWorkbook,
  importLeadCSV,
  reviewLeads,
} from "@/lib/leads/actions";
import type { LeadDetail, LeadRow } from "@/lib/leads/store";
import { LEAD_STAGES, STAGE_LABEL, nextStage } from "@/lib/leads/types";
import { enqueueOutreachJob, getJobStatus } from "@/lib/jobs/actions";
import { runToast } from "@/lib/jobs/summary";
import { runQueuedJobs } from "@/lib/jobs/useAgentWork";
import { useApp, useLiveAgents } from "@/lib/store";
import { useConfirmClick } from "@/lib/useConfirmClick";
import { safeUrl } from "@/lib/url/safeUrl";

type Book = { active: LeadRow[]; pending: LeadRow[] };
type ModalKind = null | "add" | "import";

export default function LeadsPage() {
  const { data, showToast, refreshNavCounts } = useApp();
  const agents = useLiveAgents();
  const [tab, setTab] = useState<"active" | "pending">("active");
  const [book, setBook] = useState<Book | null>(null);
  const [agentFilter, setAgentFilter] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [modal, setModal] = useState<ModalKind>(null);
  const [open, setOpen] = useState<LeadRow | null>(null);
  const [drafting, setDrafting] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setBook(await getWorkbook());
    } catch {
      showToast("Couldn't load your leads. Please refresh the page.", "error");
    }
    void refreshNavCounts();
  }, [showToast, refreshNavCounts]);

  useEffect(() => {
    void load();
  }, [load]);

  const agentName = useCallback((id: string) => data.agents.find((a) => a.id === id)?.name ?? "—", [data.agents]);

  const active = useMemo(
    () =>
      (book?.active ?? []).filter(
        (l) => (!agentFilter || l.agentId === agentFilter) && (!stageFilter || l.status === stageFilter),
      ),
    [book, agentFilter, stageFilter],
  );
  const pending = book?.pending ?? [];

  async function advance(l: LeadRow) {
    const res = await advanceLead(l.id);
    if (!res.ok) return showToast(res.error, "error");
    showToast(`${l.name} moved to ${STAGE_LABEL[res.stage] ?? res.stage}`);
    void load();
  }

  async function outreach(l: LeadRow) {
    if (drafting) return;
    setDrafting(l.id);
    try {
      const res = await enqueueOutreachJob(l.id);
      if (!res.ok) return showToast(res.error, "error");
      await runQueuedJobs();
      const t = runToast(await getJobStatus(res.jobId));
      showToast(t.text, t.kind);
      void load();
    } catch {
      showToast("Something went wrong. Please try again.", "error");
    } finally {
      setDrafting(null);
    }
  }

  async function remove(l: LeadRow) {
    const res = await deleteLead(l.id);
    if (!res.ok) return showToast(res.error, "error");
    showToast(`${l.name} deleted`);
    void load();
  }

  async function review(ids: string[] | "all", verdict: "accepted" | "dismissed", label: string) {
    const res = await reviewLeads(ids, verdict);
    if (!res.ok) return showToast(res.error, "error");
    showToast(label.replace("{n}", String(res.count)));
    void load();
  }

  return (
    <div className="pg pg-wide">
      <div className="pg-bar">
        <div className="tabs" role="tablist" aria-label="Lead lists">
          <button type="button" role="tab" aria-selected={tab === "active"} onClick={() => setTab("active")}>
            Active
          </button>
          <button type="button" role="tab" aria-selected={tab === "pending"} onClick={() => setTab("pending")}>
            Pending <span className="tabs-count">{pending.length}</span>
          </button>
        </div>
        <div className="pg-actions">
          <button
            type="button"
            className="lp-btn lp-btn-ghost lp-btn-sm"
            onClick={() => setModal("import")}
            disabled={agents.length === 0}
            title={agents.length === 0 ? "Create an agent first" : undefined}
          >
            <Icon name="upload" size={15} />
            Import CSV
          </button>
          <button
            type="button"
            className="lp-btn lp-btn-primary lp-btn-sm"
            onClick={() => setModal("add")}
            disabled={agents.length === 0}
            title={agents.length === 0 ? "Create an agent first" : undefined}
          >
            <Icon name="plus" size={15} />
            Add lead
          </button>
        </div>
      </div>

      {tab === "active" && (book?.active.length ?? 0) > 0 && (
        <div className="ld-filters">
          <select
            className="lp-field ad-select ld-filter"
            aria-label="Filter by agent"
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value)}
          >
            <option value="">All agents</option>
            {data.agents
              .filter((a) => book?.active.some((l) => l.agentId === a.id))
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
          <select
            className="lp-field ad-select ld-filter"
            aria-label="Filter by stage"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
          >
            <option value="">All stages</option>
            {LEAD_STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
      )}

      <div role="tabpanel">
        {!book ? (
          <p className="pg-note">Loading leads…</p>
        ) : tab === "active" ? (
          book.active.length === 0 ? (
            <div className="lp-card pg-card">
              <EmptyState
                icon="users"
                title="No leads yet."
                text={
                  agents.length === 0
                    ? "Create an agent first. Then add leads by hand or import a list."
                    : "Leads your agents find, and leads you add or import, show here."
                }
              />
            </div>
          ) : active.length === 0 ? (
            <div className="lp-card pg-card">
              <EmptyState icon="search" title="No leads match these filters." />
            </div>
          ) : (
            <div className="lp-card tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Lead</th>
                    <th>Company</th>
                    <th>Agent</th>
                    <th>Stage</th>
                    <th>Score</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {active.map((l) => (
                    <tr key={l.id}>
                      <td className="tbl-main">
                        <button type="button" className="tbl-link" onClick={() => setOpen(l)}>
                          {l.name}
                        </button>
                        <span className="tbl-sub">{l.title || l.email}</span>
                      </td>
                      <td>{l.company || "—"}</td>
                      <td>{agentName(l.agentId)}</td>
                      <td>
                        <span className={`pill ld-stage is-${l.status}`}>{STAGE_LABEL[l.status] ?? l.status}</span>
                      </td>
                      <td>{l.score || "—"}</td>
                      <td className="tbl-end">
                        <span className="tbl-actions">
                          <button
                            type="button"
                            className="lp-btn lp-btn-ghost lp-btn-sm"
                            onClick={() => void outreach(l)}
                            disabled={Boolean(drafting)}
                          >
                            {drafting === l.id ? "Running…" : "Run outreach"}
                          </button>
                          <button
                            type="button"
                            className="lp-btn lp-btn-ghost lp-btn-sm"
                            onClick={() => void advance(l)}
                            disabled={!nextStage(l.status)}
                          >
                            Advance
                          </button>
                          <ConfirmDelete iconOnly ariaLabel={`Delete ${l.name}`} onConfirm={() => void remove(l)} />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : pending.length === 0 ? (
          <div className="lp-card pg-card">
            <EmptyState
              icon="user-check"
              title="No candidates awaiting review."
              text="When a Scout finds new leads, they wait here for you to accept or dismiss."
            />
          </div>
        ) : (
          <>
            <div className="ld-pending-bar">
              <p className="pg-note">Scraped candidates. Accept the good ones.</p>
              <span className="pg-actions">
                <BulkButton
                  label="Accept all"
                  confirm={`Accept ${pending.length}?`}
                  primary
                  onConfirm={() => void review("all", "accepted", "Accepted {n} leads")}
                />
                <BulkButton
                  label="Dismiss all"
                  confirm={`Dismiss ${pending.length}?`}
                  onConfirm={() => void review("all", "dismissed", "Dismissed {n} leads")}
                />
              </span>
            </div>
            <div className="lp-card tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Candidate</th>
                    <th>Company</th>
                    <th>Agent</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {pending.map((l) => {
                    const url = safeUrl(l.profileUrl);
                    return (
                      <tr key={l.id}>
                        <td className="tbl-main">
                          <button type="button" className="tbl-link" onClick={() => setOpen(l)}>
                            {l.name}
                          </button>
                          <span className="tbl-sub">{l.title || l.email}</span>
                          {url && (
                            <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="ld-post">
                              View post ↗
                            </a>
                          )}
                        </td>
                        <td>{l.company || "—"}</td>
                        <td>{agentName(l.agentId)}</td>
                        <td className="tbl-end">
                          <span className="tbl-actions">
                            <button
                              type="button"
                              className="lp-btn lp-btn-primary lp-btn-sm"
                              onClick={() => void review([l.id], "accepted", `${l.name} accepted`)}
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              className="lp-btn lp-btn-ghost lp-btn-sm"
                              onClick={() => void review([l.id], "dismissed", `${l.name} dismissed`)}
                            >
                              Dismiss
                            </button>
                            <ConfirmDelete iconOnly ariaLabel={`Delete ${l.name}`} onConfirm={() => void remove(l)} />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <Modal open={modal === "add"} onClose={() => setModal(null)} title="Add a lead">
        {modal === "add" && (
          <AddLeadForm
            onDone={(name) => {
              setModal(null);
              if (name) {
                showToast(`${name} added`);
                setTab("active");
                void load();
              }
            }}
          />
        )}
      </Modal>
      <Modal open={modal === "import"} onClose={() => setModal(null)} title="Import leads from CSV">
        {modal === "import" && (
          <ImportLeadsForm
            onDone={(msg) => {
              setModal(null);
              if (msg) {
                showToast(msg);
                setTab("active");
                void load();
              }
            }}
          />
        )}
      </Modal>
      <Modal open={Boolean(open)} onClose={() => setOpen(null)} title="Lead details" width={620}>
        {open && <LeadDetails lead={open} agentName={agentName(open.agentId)} />}
      </Modal>
    </div>
  );
}

function BulkButton({
  label,
  confirm,
  primary,
  onConfirm,
}: {
  label: string;
  confirm: string;
  primary?: boolean;
  onConfirm: () => void;
}) {
  const c = useConfirmClick(onConfirm);
  return (
    <button
      type="button"
      className={`lp-btn lp-btn-sm ${primary ? "lp-btn-primary" : "lp-btn-ghost"}${c.armed ? " is-armed" : ""}`}
      onClick={c.onClick}
    >
      {c.armed ? confirm : label}
    </button>
  );
}

function AgentSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const agents = useLiveAgents();
  return (
    <label className="lp-auth-field">
      <span>Assign to agent</span>
      <select className="lp-field ad-select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Pick an agent</option>
        {agents.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name} · {a.role}
          </option>
        ))}
      </select>
    </label>
  );
}

function AddLeadForm({ onDone }: { onDone: (name: string | null) => void }) {
  const [f, setF] = useState({ name: "", title: "", company: "", email: "" });
  const [agentId, setAgentId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) return setError("A name is required.");
    if (!f.email.trim()) return setError("An email is required.");
    if (!agentId) return setError("Pick an agent to own this lead.");
    setBusy(true);
    const res = await addLead({ ...f, agentId });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onDone(res.lead.name);
  }

  return (
    <form className="tm-form" onSubmit={save} noValidate>
      <label className="lp-auth-field">
        <span>Name</span>
        <input className="lp-field" value={f.name} maxLength={120} autoFocus onChange={set("name")} />
      </label>
      <div className="pr-two">
        <label className="lp-auth-field">
          <span>Title</span>
          <input className="lp-field" value={f.title} maxLength={160} placeholder="e.g. Clinic Owner" onChange={set("title")} />
        </label>
        <label className="lp-auth-field">
          <span>Company</span>
          <input className="lp-field" value={f.company} maxLength={160} onChange={set("company")} />
        </label>
      </div>
      <label className="lp-auth-field">
        <span>Email</span>
        <input className="lp-field" type="email" value={f.email} maxLength={254} onChange={set("email")} />
      </label>
      <AgentSelect value={agentId} onChange={setAgentId} />
      {error && <p className="tm-error">{error}</p>}
      <div className="tm-actions">
        <button type="button" className="lp-btn lp-btn-ghost" onClick={() => onDone(null)}>
          Cancel
        </button>
        <button type="submit" className="lp-btn lp-btn-primary" disabled={busy}>
          {busy ? "Adding…" : "Add lead"}
        </button>
      </div>
    </form>
  );
}

function ImportLeadsForm({ onDone }: { onDone: (msg: string | null) => void }) {
  const [text, setText] = useState("");
  const [agentId, setAgentId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run() {
    if (!agentId) return setError("Pick an agent to own these leads.");
    if (!text) return setError("Choose a CSV file first.");
    setBusy(true);
    setError("");
    const res = await importLeadCSV(agentId, text);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    const first = res.agentName.split(" ")[0];
    const parts = [`Imported ${res.added} ${res.added === 1 ? "lead" : "leads"} for ${first}`];
    if (res.duplicates) parts.push(`${res.duplicates} already there`);
    if (res.invalid) parts.push(`${res.invalid} with no valid email`);
    if (res.tooMany) parts.push("only the first 500 rows were read");
    onDone(parts.join(" · "));
  }

  return (
    <div className="tm-form">
      <p className="pg-note">
        The first row must be the column names. We read <strong>name</strong>, <strong>email</strong>,{" "}
        <strong>title</strong> and <strong>company</strong>. Email is required. Up to 500 rows. Emails this agent
        already has are skipped.
      </p>
      <AgentSelect value={agentId} onChange={setAgentId} />
      <CsvPicker onText={(t) => setText(t)} />
      {error && <p className="tm-error">{error}</p>}
      <div className="tm-actions">
        <button type="button" className="lp-btn lp-btn-ghost" onClick={() => onDone(null)}>
          Cancel
        </button>
        <button type="button" className="lp-btn lp-btn-primary" onClick={run} disabled={busy || !text}>
          {busy ? "Importing…" : "Import"}
        </button>
      </div>
    </div>
  );
}

function LeadDetails({ lead, agentName }: { lead: LeadRow; agentName: string }) {
  const { showToast } = useApp();
  const [detail, setDetail] = useState<LeadDetail | null>(null);

  useEffect(() => {
    let live = true;
    getLeadDetail(lead.id)
      .then((d) => live && setDetail(d))
      .catch(() => live && setDetail({ matches: [], drafts: [] }));
    return () => {
      live = false;
    };
  }, [lead.id]);

  const review = lead.review === "pending" ? "Pending review" : lead.review === "accepted" ? "Accepted" : "Dismissed";

  return (
    <div className="ld-detail">
      <div className="ld-detail-head">
        <span className={`pill${lead.review === "accepted" ? " is-working" : lead.review === "pending" ? " is-paused" : ""}`}>
          {review}
        </span>
        <span className="pill">{STAGE_LABEL[lead.status] ?? lead.status}</span>
        {lead.score > 0 && <span className="pill">Score {lead.score}</span>}
      </div>
      <h3 className="ld-detail-name">{lead.name}</h3>
      <p className="pg-note">
        {[lead.title, lead.company].filter(Boolean).join(" · ") || "—"}
        <br />
        {lead.email} · owned by {agentName}
      </p>

      <section className="ld-sec">
        <h4>Book a meeting</h4>
        <input className="lp-field" disabled placeholder="Booking from here comes in a later step of the build" />
      </section>

      <section className="ld-sec">
        <h4>Fit</h4>
        <p className="pg-note">{lead.fitReason || "No fit check yet."}</p>
      </section>

      <section className="ld-sec">
        <h4>Research</h4>
        {lead.research ? (
          <div className="ld-research">
            <p>{lead.research.summary}</p>
            {lead.research.angle && (
              <p>
                <strong>Angle:</strong> {lead.research.angle}
              </p>
            )}
          </div>
        ) : (
          <p className="pg-note">No research yet.</p>
        )}
      </section>

      <section className="ld-sec">
        <h4>Matches</h4>
        {!detail ? (
          <p className="pg-note">Loading…</p>
        ) : detail.matches.length === 0 ? (
          <p className="pg-note">No matches yet. Ask a Matchmaker to find the right products for this lead.</p>
        ) : (
          <ul className="tm-activity">
            {detail.matches.map((m, i) => (
              <li key={i}>
                <strong>{m.productName}</strong>
                {m.price && ` · ${m.price}`} · {m.score}% · {m.reason}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="ld-sec">
        <h4>Emails</h4>
        {!detail ? (
          <p className="pg-note">Loading…</p>
        ) : detail.drafts.length === 0 ? (
          <p className="pg-note">No emails yet.</p>
        ) : (
          detail.drafts.map((d) => (
            <div key={d.id} className="ld-draft">
              <strong>{d.subject}</strong>
              <p>{d.body}</p>
              <span className="pg-actions">
                <a
                  className="lp-btn lp-btn-ghost lp-btn-sm"
                  href={`mailto:${encodeURIComponent(lead.email)}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}`}
                >
                  Open in mail
                </a>
                <button
                  type="button"
                  className="lp-btn lp-btn-ghost lp-btn-sm"
                  onClick={() =>
                    navigator.clipboard
                      .writeText(`${d.subject}\n\n${d.body}`)
                      .then(() => showToast("Message copied"))
                      .catch(() => showToast("Couldn't copy. Select the text and copy it by hand.", "error"))
                  }
                >
                  Copy
                </button>
              </span>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
