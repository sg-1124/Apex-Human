"use client";

import Image from "next/image";
import Link from "next/link";
import EmptyState from "@/components/EmptyState";
import Icon from "@/components/landing/Icon";
import { agentNow } from "@/lib/agents/derive";
import { useAgentOps } from "@/lib/agents/useAgentOps";
import { useAgentStats } from "@/lib/agents/useAgentStats";
import { useApp, useLiveAgents } from "@/lib/store";
import { useConfirmClick } from "@/lib/useConfirmClick";
import { agentImage, statusPill } from "@/lib/visuals";
import type { Agent } from "@/lib/workspace/types";

function AgentCard({ agent, paused, stats }: { agent: Agent; paused: boolean; stats?: { leads: number; sent: number } }) {
  const { data, showToast } = useApp();
  const { remove } = useAgentOps();
  const role = data.config.find((c) => c.agentId === agent.id)?.role ?? agent.role;
  const now = agentNow(agent.id, paused, []);
  const pill = statusPill(now.status);
  const del = useConfirmClick(async () => {
    if (await remove(agent.id)) showToast(`${agent.name} deleted`);
  });
  const work = stats && (stats.leads > 0 || stats.sent > 0) ? `${stats.leads} leads · ${stats.sent} sent` : "No work yet";

  return (
    <article className="lp-card ag-card">
      <div className="ag-card-top">
        <Image src={agentImage(agent)} alt="" width={56} height={56} className="ag-avatar" />
        <span className={pill.className}>{pill.label}</span>
      </div>
      <h3 className="ag-name">{agent.name}</h3>
      <p className="ag-role">{role}</p>
      <p className="ag-task">{now.task}</p>
      <p className="ag-work">{work}</p>
      <div className="ag-card-actions">
        <button type="button" className={`lp-btn lp-btn-ghost lp-btn-sm${del.armed ? " is-armed" : ""}`} onClick={del.onClick}>
          <Icon name="trash" size={15} />
          {del.armed ? "Delete?" : "Delete"}
        </button>
        <Link href={`/agents/${agent.id}`} className="lp-btn lp-btn-ink lp-btn-sm">
          Open
          <Icon name="arrow-right" size={15} className="lp-arr" />
        </Link>
      </div>
    </article>
  );
}

export default function AgentsPage() {
  const agents = useLiveAgents();
  const { data } = useApp();
  const stats = useAgentStats();

  if (agents.length === 0) {
    return (
      <div className="pg">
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
      </div>
    );
  }

  return (
    <div className="pg">
      <div className="ag-grid">
        {agents.map((a) => (
          <AgentCard
            key={a.id}
            agent={a}
            paused={data.states.some((s) => s.agentId === a.id && s.paused)}
            stats={stats[a.id]}
          />
        ))}
      </div>
    </div>
  );
}
