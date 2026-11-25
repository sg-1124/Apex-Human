"use client";

import { useState } from "react";
import EmptyState from "@/components/EmptyState";
import Icon from "@/components/landing/Icon";
import { useApp } from "@/lib/store";

export default function LeadsPage() {
  const { navCounts } = useApp();
  const [tab, setTab] = useState<"active" | "pending">("active");

  return (
    <div className="pg">
      <div className="pg-bar">
        <div className="tabs" role="tablist" aria-label="Lead lists">
          <button type="button" role="tab" aria-selected={tab === "active"} onClick={() => setTab("active")}>
            Active
          </button>
          <button type="button" role="tab" aria-selected={tab === "pending"} onClick={() => setTab("pending")}>
            Pending <span className="tabs-count">{navCounts.pendingLeads}</span>
          </button>
        </div>
        <div className="pg-actions">
          <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" disabled title="Comes in milestone 6">
            <Icon name="upload" size={15} />
            Import CSV
          </button>
          <button type="button" className="lp-btn lp-btn-primary lp-btn-sm" disabled title="Comes in milestone 6">
            <Icon name="plus" size={15} />
            Add lead
          </button>
        </div>
      </div>

      <div className="lp-card pg-card" role="tabpanel">
        {tab === "active" ? (
          <EmptyState
            icon="users"
            title="No leads yet."
            text="Leads your agents find, and leads you add or import, show here."
          />
        ) : (
          <EmptyState
            icon="user-check"
            title="No candidates awaiting review."
            text="When a Scout finds new leads, they wait here for you to accept or dismiss."
          />
        )}
      </div>
    </div>
  );
}
