"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { tierOf } from "@/lib/ai/engineTypes";
import Modal from "@/components/Modal";
import { getChatLeads, type ChatLead } from "@/lib/chat/actions";
import { reviewLeads } from "@/lib/leads/actions";
import { useApp } from "@/lib/store";
import { decodePicker } from "@/lib/chat/leadPick";
import { ANY_PRODUCT, ANYWHERE, COUNT_CHOICES, decodeCard, missing, type Brief } from "@/lib/chat/scrapeBrief";
import { safeUrl } from "@/lib/url/safeUrl";

/** The search questions: only the missing ones (product, who, where, how many). */
export function ScrapeCard({ payload, busy, onSend }: { payload: string; busy: boolean; onSend: (b: Brief) => void }) {
  const card = useMemo(() => decodeCard(payload), [payload]);
  const need = useMemo(() => (card ? missing(card.b, card.p.length > 1 ? card.p.length : 0) : []), [card]);
  const [b, setB] = useState<Brief | null>(card?.b ?? null);
  if (!card || !b) return null;
  const set = (patch: Partial<Brief>) => setB((cur) => (cur ? { ...cur, ...patch } : cur));
  const ready = need.every((f) => (f === "product" ? b.product : f === "what" ? b.what.trim() : f === "where" ? b.where.trim() : b.count));

  return (
    <form
      className="ch-card ch-pick ch-brief"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !busy) onSend({ ...b, what: b.what.trim(), where: b.where.trim() });
      }}
    >
      {need.includes("product") && (
        <fieldset className="ch-brief-field">
          <legend>Which product?</legend>
          <div className="lp-replies">
            {[...card.p, ANY_PRODUCT].map((p) => (
              <button key={p} type="button" className={`lp-reply ch-reply${b.product === p ? " is-picked" : ""}`} onClick={() => set({ product: p, productDesc: "" })}>
                {p}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {need.includes("what") && (
        <label className="ch-brief-field">
          <span>Who should I look for?</span>
          <input className="lp-field" value={b.what} maxLength={200} placeholder="e.g. HR managers at hospitals" onChange={(e) => set({ what: e.target.value })} />
        </label>
      )}
      {need.includes("where") && (
        <div className="ch-brief-field">
          <span>Where?</span>
          <div className="ch-brief-row">
            <input
              className="lp-field"
              value={b.where === ANYWHERE ? "" : b.where}
              maxLength={120}
              placeholder="e.g. Manila"
              onChange={(e) => set({ where: e.target.value })}
            />
            <button type="button" className={`lp-reply ch-reply${b.where === ANYWHERE ? " is-picked" : ""}`} onClick={() => set({ where: ANYWHERE })}>
              Anywhere
            </button>
          </div>
        </div>
      )}
      {need.includes("count") && (
        <fieldset className="ch-brief-field">
          <legend>How many leads?</legend>
          <div className="lp-replies">
            {COUNT_CHOICES.map((n) => (
              <button key={n} type="button" className={`lp-reply ch-reply${b.count === n ? " is-picked" : ""}`} onClick={() => set({ count: n })}>
                {n}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <div className="ch-pick-actions">
        <button type="submit" className="lp-btn lp-btn-primary lp-btn-sm" disabled={busy || !ready}>
          Send
        </button>
      </div>
    </form>
  );
}

/** The lead overview: who they are, why they fit, how to reach them, research, and Accept / Dismiss. */
function LeadOverview({ lead, onClose, onReviewed }: { lead: ChatLead; onClose: () => void; onReviewed: (review: string) => void }) {
  const { showToast } = useApp();
  const [busy, setBusy] = useState(false);
  const url = safeUrl(lead.profileUrl ?? "");
  const mail = lead.email ? `mailto:${lead.email}` : "";

  async function review(verdict: "accepted" | "dismissed") {
    setBusy(true);
    const res = await reviewLeads([lead.id], verdict);
    setBusy(false);
    if (!res.ok) return showToast(res.error, "error");
    showToast(`${lead.name} ${verdict}`);
    onReviewed(verdict);
  }

  return (
    <Modal open onClose={onClose} title="Lead overview">
      <div className="ld-detail-head">
        <span className={`wz-chip ch-review is-${lead.review}`}>
          {lead.review === "accepted" ? "Accepted" : lead.review === "dismissed" ? "Dismissed" : "To review"}
        </span>
        {lead.platform && <span className="wz-chip">{lead.platform}</span>}
      </div>
      <h3 className="ld-detail-name">{lead.name}</h3>
      {(lead.title || lead.company) && <p className="pg-note">{[lead.title, lead.company].filter(Boolean).join(" · ")}</p>}
      {lead.fitReason && (
        <div className="ld-sec">
          <h4>{lead.review === "dismissed" ? "Not a fit" : "Why it fits"}</h4>
          <p className="ch-lead-why">{lead.fitReason}</p>
        </div>
      )}
      <div className="ld-sec">
        <h4>Contact</h4>
        <div className="em-actions">
          {mail && (
            <a className="lp-btn lp-btn-ghost lp-btn-sm" href={mail}>
              {lead.email}
            </a>
          )}
          {url && (
            <a className="lp-btn lp-btn-ghost lp-btn-sm" href={url} target="_blank" rel="noopener noreferrer">
              Open profile or post ↗
            </a>
          )}
          {!mail && !url && <span className="pg-note">No contact details yet.</span>}
        </div>
      </div>
      {lead.research?.summary && (
        <div className="ld-sec ld-research">
          <h4>Research</h4>
          <p>{lead.research.summary}</p>
          {lead.research.angle && (
            <p>
              <b>Angle:</b> {lead.research.angle}
            </p>
          )}
        </div>
      )}
      <p className="wz-hint ld-sec">Found {new Date(lead.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</p>
      <div className="tm-actions">
        {lead.review !== "accepted" && (
          <button type="button" className="lp-btn lp-btn-primary lp-btn-sm" onClick={() => void review("accepted")} disabled={busy}>
            Accept
          </button>
        )}
        {lead.review !== "dismissed" && (
          <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={() => void review("dismissed")} disabled={busy}>
            Dismiss
          </button>
        )}
        <Link href="/leads" className="lp-btn lp-btn-ghost lp-btn-sm">
          Open in Leads →
        </Link>
      </div>
    </Modal>
  );
}

/** The new leads card: 5 rows, then "Show all N". A name opens the lead overview. */
export function LeadsCard({ ids }: { ids: string[] }) {
  const { refreshNavCounts } = useApp();
  const [list, setList] = useState<ChatLead[] | null>(null);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<ChatLead | null>(null);
  const key = ids.join(",");
  useEffect(() => {
    let live = true;
    getChatLeads(key.split(","))
      .then((l) => live && setList(l))
      .catch(() => live && setList([]));
    return () => {
      live = false;
    };
  }, [key]);
  const reviewed = (id: string, review: string) => {
    setList((cur) => (cur ? cur.map((l) => (l.id === id ? { ...l, review } : l)) : cur));
    setOpen(null);
    void refreshNavCounts();
  };
  if (!list) return <p className="pg-note">Loading the leads…</p>;
  if (list.length === 0) return null;
  const shown = all ? list : list.slice(0, 5);
  return (
    <div className="ch-card ch-pick ch-leads">
      <ul className="ch-pick-list">
        {shown.map((l) => {
          const url = safeUrl(l.profileUrl ?? "");
          return (
            <li key={l.id} className="ch-lead">
              <div className="ch-lead-top">
                <button type="button" className="tbl-link ch-pick-name" onClick={() => setOpen(l)}>
                  {l.name}
                </button>
                {l.platform && <span className="wz-chip">{l.platform}</span>}
                <span className={`wz-chip ch-review is-${l.review}`}>{l.review === "accepted" ? "Accepted" : l.review === "dismissed" ? "Dismissed" : "To review"}</span>
              </div>
              {(l.title || l.company) && <span className="ch-pick-meta">{[l.title, l.company].filter(Boolean).join(" · ")}</span>}
              {l.fitReason && (
                <span className="ch-lead-why">
                  <b>{l.review === "dismissed" ? "Not a fit:" : "Why:"}</b> {l.fitReason}
                </span>
              )}
              {url && (
                <a className="ld-post" href={url} target="_blank" rel="noopener noreferrer">
                  View post ↗
                </a>
              )}
            </li>
          );
        })}
      </ul>
      <div className="ch-pick-actions">
        {list.length > 5 && !all && (
          <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={() => setAll(true)}>
            Show all {list.length}
          </button>
        )}
        <Link href="/leads" className="lp-btn lp-btn-ghost lp-btn-sm">
          Open in Leads →
        </Link>
      </div>
      {open && <LeadOverview lead={open} onClose={() => setOpen(null)} onReviewed={(r) => reviewed(open.id, r)} />}
    </div>
  );
}

/** Quick replies: each button sends its text as the user's message. */
export function RepliesCard({ payload, busy, onPick }: { payload: string; busy: boolean; onPick: (text: string) => void }) {
  const list = useMemo(() => {
    try {
      const raw = JSON.parse(decodeURIComponent(payload)) as unknown;
      return (Array.isArray(raw) ? raw : []).map((x) => String(x).slice(0, 80)).slice(0, 6);
    } catch {
      return [];
    }
  }, [payload]);
  if (list.length === 0) return null;
  return (
    <div className="lp-replies ch-card">
      {list.map((t) => (
        <button key={t} type="button" className="lp-reply ch-reply" onClick={() => onPick(t)} disabled={busy}>
          {t}
        </button>
      ))}
    </div>
  );
}

/** Proceed / Cancel under an agent's ask. */
export function ApproveCard({ onProceed, onCancel, busy }: { onProceed: () => void; onCancel: () => void; busy: boolean }) {
  return (
    <div className="lp-approve ch-card">
      <button type="button" className="lp-btn lp-btn-primary lp-btn-sm ch-approve-btn" onClick={onProceed} disabled={busy}>
        Proceed
      </button>
      <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm ch-approve-btn" onClick={onCancel} disabled={busy}>
        Cancel
      </button>
    </div>
  );
}

/** "Who should I write to?": tick leads, or write to everyone. */
export function WritePickCard({
  payload,
  busy,
  onSend,
}: {
  payload: string;
  busy: boolean;
  onSend: (choice: string[] | "all", label: string) => void;
}) {
  const leads = useMemo(() => decodePicker(payload), [payload]);
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 25 ? p : [...p, id]));
  const names = picked.map((id) => leads.find((l) => l.id === id)?.name ?? "").filter(Boolean);
  const label = names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

  return (
    <div className="ch-card ch-pick">
      <ul className="ch-pick-list">
        {leads.map((l) => (
          <li key={l.id}>
            <label className="ch-pick-row">
              <input type="checkbox" checked={picked.includes(l.id)} onChange={() => toggle(l.id)} />
              <span className="ch-pick-name">{l.name}</span>
              {l.company && <span className="ch-pick-meta">{l.company}</span>}
              {l.score > 0 && <span className={`wz-chip ch-tier is-${tierOf(l.score).toLowerCase()}`}>{`${tierOf(l.score)} ${l.score}`}</span>}
            </label>
          </li>
        ))}
      </ul>
      <div className="ch-pick-actions">
        <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={() => onSend("all", "")} disabled={busy}>
          Write to everyone
        </button>
        <button type="button" className="lp-btn lp-btn-primary lp-btn-sm" onClick={() => onSend(picked, label)} disabled={busy || picked.length === 0}>
          {picked.length ? `Write to ${picked.length}` : "Pick leads"}
        </button>
      </div>
    </div>
  );
}
