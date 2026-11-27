"use client";

import EmptyState from "@/components/EmptyState";
import Icon from "@/components/landing/Icon";
import { useApp } from "@/lib/store";
import ChatClient from "./ChatClient";

export default function ChatsPage() {
  const { data, openTeamModal, activeTeamId } = useApp();

  if (data.teams.length === 0) {
    return (
      <div className="pg pg-center">
        <EmptyState
          icon="message"
          title="No conversations yet"
          text="Chats happen with a team. Create one to get started."
          action={
            <button type="button" className="lp-btn lp-btn-primary" onClick={() => openTeamModal()}>
              <Icon name="plus" size={16} />
              Create a team
            </button>
          }
        />
      </div>
    );
  }

  const team = data.teams.find((t) => t.id === activeTeamId) ?? data.teams[0];
  return <ChatClient key={team.id} teamId={team.id} />;
}
