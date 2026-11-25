"use client";

import EmptyState from "@/components/EmptyState";
import Icon from "@/components/landing/Icon";
import { useApp } from "@/lib/store";

export default function ChatsPage() {
  const { data } = useApp();

  if (data.teams.length === 0) {
    return (
      <div className="pg pg-center">
        <EmptyState
          icon="message"
          title="No conversations yet"
          text="Chats happen with a team. Create one to get started."
          action={
            <button type="button" className="lp-btn lp-btn-primary" disabled title="Teams arrive in milestone 5">
              <Icon name="plus" size={16} />
              Create a team
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="pg pg-center">
      <EmptyState icon="message" title="Team chat is on its way" text="It arrives in a later step of the build." />
    </div>
  );
}
