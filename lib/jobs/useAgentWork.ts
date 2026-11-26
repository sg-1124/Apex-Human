"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getAgentWork } from "./actions";
import type { AgentWork } from "./work";

const LIVE_POLL_MS = 3500;

/** The agent page's data. Polls every 3.5 s while a job of the agent is waiting or working. */
export function useAgentWork(agentId: string) {
  const [work, setWork] = useState<AgentWork | null>(null);
  const live = useRef(true);

  const reload = useCallback(async () => {
    try {
      const w = await getAgentWork(agentId);
      if (live.current) setWork(w);
    } catch {
      // Keep what we have.
    }
  }, [agentId]);

  useEffect(() => {
    live.current = true;
    void reload();
    return () => {
      live.current = false;
    };
  }, [reload]);

  const busy = Boolean(work?.jobs.some((j) => j.status === "queued" || j.status === "running"));
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => void reload(), LIVE_POLL_MS);
    return () => clearInterval(t);
  }, [busy, reload]);

  return { work, reload };
}

/** Asks the server to run this workspace's queued jobs (up to 5). Resolves when the run ends. */
export async function runQueuedJobs(): Promise<boolean> {
  try {
    const res = await fetch("/api/jobs/run", { method: "POST" });
    return res.ok;
  } catch {
    return false;
  }
}
