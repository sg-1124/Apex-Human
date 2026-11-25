"use client";

import { useEffect, useState } from "react";
import EmptyState from "@/components/EmptyState";
import Icon from "@/components/landing/Icon";
import { greeting } from "@/lib/shell/nav";
import { useApp } from "@/lib/store";

export default function DashboardPage() {
  const { user, data } = useApp();
  const [hello, setHello] = useState("Hello");

  // The greeting uses the visitor's own clock, so it is set in the browser.
  useEffect(() => setHello(greeting(new Date().getHours())), []);

  const first = user?.name.split(" ")[0] ?? "";

  return (
    <div className="pg">
      <div className="pg-hello">
        <h2 className="pg-greet">
          {hello}, {first}!
        </h2>
      </div>

      <div className="pg-bar">
        <h3 className="pg-sub">All agents</h3>
        <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" disabled title="Teams arrive in milestone 5">
          <Icon name="plus" size={15} />
          New team
        </button>
      </div>

      {data.teams.length === 0 && (
        <div className="lp-card pg-card">
          <EmptyState
            icon="users"
            title="No teams yet"
            text="Put your agents into a team to give them work in a team chat."
            action={
              <button type="button" className="lp-btn lp-btn-primary" disabled title="Teams arrive in milestone 5">
                <Icon name="plus" size={16} />
                Create your first team
              </button>
            }
          />
        </div>
      )}
    </div>
  );
}
