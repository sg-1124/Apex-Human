"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import DraftActions from "@/components/DraftActions";
import EmptyState from "@/components/EmptyState";
import Icon from "@/components/landing/Icon";
import { clearSent, discardDraft, getDrafts, markSent } from "@/lib/emails/actions";
import { draftMatches, toLine } from "@/lib/emails/mailto";
import type { DraftRow } from "@/lib/emails/store";
import { useApp, useLiveAgents } from "@/lib/store";

type Tab = "send" | "sent" | "all";

export default function EmailsPage() {
  const { showToast, refreshNavCounts, data } = useApp();
  const agents = useLiveAgents();
  const [drafts, setDrafts] = useState<DraftRow[] | null>(null);
  const [tab, setTab] = useState<Tab>("send");
  const [query, setQuery] = useState("");
  const [agent, setAgent] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setDrafts(await getDrafts());
    } catch {
      showToast("Couldn't load your drafts. Please refresh the page.", "error");
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const all = useMemo(() => drafts ?? [], [drafts]);
  const toSend = all.filter((d) => d.status !== "sent");
  const sent = all.filter((d) => d.status === "sent");
  const inTab = tab === "send" ? toSend : tab === "sent" ? sent : all;
  const shown = inTab.filter((d) => (!agent || d.agentId === agent) && draftMatches(d, query));
  const open = shown.find((d) => d.id === openId) ?? shown[0] ?? null;
  const agentName = (aid: string) => data.agents.find((a) => a.id === aid)?.name ?? "an agent";

  const tabs: [Tab, string, number][] = [
    ["send", "To send", toSend.length],
    ["sent", "Sent", sent.length],
    ["all", "All", all.length],
  ];

  async function doMarkSent(d: DraftRow) {
    setBusy(true);
    const res = await markSent(d.id);
    setBusy(false);
    if (!res.ok) return showToast(res.error, "error");
    showToast("Marked as sent. The lead moved to Contacted.");
    void load();
    void refreshNavCounts();
  }

  async function doDiscard(d: DraftRow) {
    setBusy(true);
    const res = await discardDraft(d.id);
    setBusy(false);
    if (!res.ok) return showToast(res.error, "error");
    showToast("Draft discarded");
    setOpenId(null);
    void load();
    void refreshNavCounts();
  }

  async function doClearSent() {
    const res = await clearSent();
    if (!res.ok) return showToast(res.error, "error");
    showToast(res.count ? `Cleared ${res.count} sent ${res.count === 1 ? "email" : "emails"}` : "Nothing to clear");
    void load();
  }

  const copied = (ok: boolean) =>
    showToast(ok ? "Message copied" : "Couldn't copy. Select the text and copy it yourself.", ok ? "success" : "error");

  return (
    <div className="pg pg-wide">
      <div className="pg-bar">
        <div className="tabs" role="tablist" aria-label="Email lists">
          {tabs.map(([id, label, n]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => {
                setTab(id);
                setOpenId(null);
              }}
            >
              {label} <span className="tabs-count">{n}</span>
            </button>
          ))}
        </div>
        <div className="pg-actions">
          {tab === "sent" && sent.length > 0 && (
            <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={() => void doClearSent()}>
              Clear sent
            </button>
          )}
        </div>
      </div>

      <div className="ld-filters">
        <label className="gs-box pg-search">
          <Icon name="search" size={16} />
          <input
            className="gs-input"
            placeholder="Search lead, company or text"
            aria-label="Search drafts"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select className="lp-field ad-select ld-filter" aria-label="Filter by agent" value={agent} onChange={(e) => setAgent(e.target.value)}>
          <option value="">All agents</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>

      {!drafts ? (
        <p className="pg-note">Loading drafts…</p>
      ) : all.length === 0 ? (
        <div className="lp-card pg-card" role="tabpanel">
          <EmptyState icon="mail" title="No drafts yet" text="Ask an agent to draft outreach and the emails show here." />
        </div>
      ) : shown.length === 0 ? (
        <div className="lp-card pg-card" role="tabpanel">
          <EmptyState
            icon="mail"
            title={
              query.trim() || agent ? "No drafts match." : tab === "send" ? "Nothing left to send." : "No sent emails yet."
            }
          />
        </div>
      ) : (
        <div className="em-split" role="tabpanel">
          <ul className="lp-card em-list" aria-label="Drafts">
            {shown.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  className={`em-row${open?.id === d.id ? " is-open" : ""}`}
                  aria-current={open?.id === d.id}
                  onClick={() => setOpenId(d.id)}
                >
                  <span className="em-row-top">
                    <span className="em-row-name">{d.leadName}</span>
                    {d.status === "sent" && <span className="wz-chip">Sent</span>}
                  </span>
                  <span className="em-row-subject">{d.subject}</span>
                  <span className="tbl-sub">{d.company || d.email || d.platform || ""}</span>
                </button>
              </li>
            ))}
          </ul>

          {open && (
            <article className="lp-card em-view">
              <h2 className="em-subject">{open.subject}</h2>
              <p className="em-meta">{toLine(open)}</p>
              <p className="em-meta">
                Drafted by {agentName(open.agentId)}
                {open.sentAt ? ` · sent ${new Date(open.sentAt).toLocaleDateString()}` : ""}
              </p>
              <div className="em-body">{open.body}</div>
              {open.rationale && (
                <div className="em-why">
                  <h4>Why this angle</h4>
                  <p>{open.rationale}</p>
                </div>
              )}
              <DraftActions
                draft={open}
                onMarkSent={busy ? undefined : () => void doMarkSent(open)}
                onCopied={copied}
                extra={
                  open.status !== "sent" && (
                    <button
                      type="button"
                      className="lp-btn lp-btn-ghost lp-btn-sm"
                      onClick={() => void doDiscard(open)}
                      disabled={busy}
                    >
                      <Icon name="trash" size={15} />
                      Discard
                    </button>
                  )
                }
              />
              <p className="wz-hint em-note">Nothing is sent from this app. Send it from your mail app, then press Mark sent.</p>
            </article>
          )}
        </div>
      )}
    </div>
  );
}
