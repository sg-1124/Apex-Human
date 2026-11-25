"use client";

import { useState } from "react";
import EmptyState from "@/components/EmptyState";
import Icon from "@/components/landing/Icon";
import { useApp } from "@/lib/store";

type Tab = "send" | "sent" | "all";

export default function EmailsPage() {
  const { navCounts } = useApp();
  const [tab, setTab] = useState<Tab>("send");
  const tabs: [Tab, string, number][] = [
    ["send", "To send", navCounts.unsentDrafts],
    ["sent", "Sent", 0],
    ["all", "All", navCounts.unsentDrafts],
  ];

  return (
    <div className="pg">
      <div className="pg-bar">
        <div className="tabs" role="tablist" aria-label="Email lists">
          {tabs.map(([id, label, n]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
              {label} <span className="tabs-count">{n}</span>
            </button>
          ))}
        </div>
        <label className="gs-box pg-search">
          <Icon name="search" size={16} />
          <input className="gs-input" placeholder="Search lead, company or text" aria-label="Search drafts" disabled />
        </label>
      </div>

      <div className="lp-card pg-card" role="tabpanel">
        <EmptyState
          icon="mail"
          title="No drafts yet"
          text="Ask an agent to draft outreach and the emails show here."
        />
      </div>
    </div>
  );
}
