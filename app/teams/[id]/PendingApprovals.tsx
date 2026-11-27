"use client";

import { useCallback, useEffect, useState } from "react";
import { capLabel } from "@/lib/agentTypes";
import { approveJob, getPendingApprovals, rejectJob } from "@/lib/chat/actions";
import { runQueuedJobs } from "@/lib/jobs/useAgentWork";
import type { PendingApproval } from "@/lib/pod/decisions";
import { useApp } from "@/lib/store";

const POLL_MS = 4000;

/** Steps of this team waiting for Proceed, with Approve / Reject. Hidden when there are none. */
export default function PendingApprovals({ teamId, nameOf }: { teamId: string; nameOf: (agentId: string) => string }) {
  const { showToast } = useApp();
  const [list, setList] = useState<PendingApproval[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setList(await getPendingApprovals(teamId));
    } catch {
      // Keep the last list.
    }
  }, [teamId]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  async function approve(p: PendingApproval) {
    setBusy(p.id);
    const res = await approveJob(teamId, p.id);
    setBusy(null);
    if (!res.ok) return showToast(res.error, "error");
    showToast(`${nameOf(p.agentId)} is starting the ${capLabel(p.kind).toLowerCase()}`);
    void load();
    // Run it from this tab: a search has its own runner, other steps use the jobs runner.
    await fetch("/api/scrape", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobId: p.id }) }).catch(() => null);
    await runQueuedJobs();
    void load();
  }

  async function reject(p: PendingApproval) {
    setBusy(p.id);
    const res = await rejectJob(teamId, p.id);
    setBusy(null);
    if (!res.ok) return showToast(res.error, "error");
    showToast("Stopped. Every waiting step of this team was cancelled.");
    void load();
  }

  if (list.length === 0) return null;
  return (
    <section className="lp-card ad-sec">
      <h3 className="ad-sec-title">Pending approvals</h3>
      <ul className="ad-tasks">
        {list.map((p) => (
          <li key={p.id} className="ad-task tm-approval">
            <div>
              <strong>{nameOf(p.agentId)}</strong>
              <span className="tbl-sub">
                {capLabel(p.kind)}
                {p.leadCount ? ` · ${p.leadCount} ${p.leadCount === 1 ? "lead" : "leads"}` : ""}
              </span>
            </div>
            <span className="tbl-actions">
              <button type="button" className="lp-btn lp-btn-primary lp-btn-sm" onClick={() => void approve(p)} disabled={busy === p.id}>
                Approve
              </button>
              <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={() => void reject(p)} disabled={busy === p.id}>
                Reject
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
