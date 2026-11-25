"use client";

import { useEffect, useState } from "react";
import type { AgentStats } from "./store";
import { getAgentStats } from "@/lib/workspace/actions";

/** Real per-agent counts (leads, sent drafts, researched). Empty while loading or on error. */
export function useAgentStats(): AgentStats {
  const [stats, setStats] = useState<AgentStats>({});
  useEffect(() => {
    let live = true;
    getAgentStats()
      .then((s) => live && setStats(s))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return stats;
}
