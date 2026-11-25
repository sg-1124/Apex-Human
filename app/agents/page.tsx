"use client";

import Link from "next/link";
import EmptyState from "@/components/EmptyState";
import Icon from "@/components/landing/Icon";
import { useLiveAgents } from "@/lib/store";

export default function AgentsPage() {
  const agents = useLiveAgents();

  return (
    <div className="pg">
      {agents.length === 0 ? (
        <div className="lp-card pg-card">
          <EmptyState
            icon="bot"
            title="No agents yet"
            text="Agents find leads, check them, write first emails and book meetings for you."
            action={
              <Link href="/create" className="lp-btn lp-btn-primary">
                <Icon name="plus" size={16} />
                Create your first agent
              </Link>
            }
          />
        </div>
      ) : (
        <p className="pg-note">Agent cards arrive in milestone 4.</p>
      )}
    </div>
  );
}
