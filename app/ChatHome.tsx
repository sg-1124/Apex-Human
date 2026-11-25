"use client";

import Image from "next/image";
import Link from "next/link";
import Icon from "@/components/landing/Icon";
import { useLiveAgents } from "@/lib/store";

/**
 * Chat home. With no agents: "Hire your first agent".
 * The composer, starter cards and approvals carousel are built with the team chat (milestone 9).
 */
export default function ChatHome() {
  const agents = useLiveAgents();

  if (agents.length === 0) {
    return (
      <div className="pg pg-center">
        <div className="hire">
          <div className="lp-avatars is-static is-center" aria-hidden="true">
            {["sam", "pat", "theo", "maya", "kai"].map((n) => (
              <Image key={n} src={`/agents/${n}.jpg`} alt="" width={48} height={48} />
            ))}
          </div>
          <h1 className="hire-title">Hire your first agent</h1>
          <p className="hire-text">
            Agents research leads, write first emails and follow up. Nothing goes out until you approve it.
          </p>
          <Link href="/create" className="lp-btn lp-btn-primary">
            <Icon name="plus" size={16} />
            Add an agent
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="pg pg-center">
      <div className="hire">
        <h1 className="hire-title">What should your team work on?</h1>
        <p className="hire-text">Team chat arrives in a later step of the build.</p>
      </div>
    </div>
  );
}
