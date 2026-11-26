"use client";

import { useEffect } from "react";
import { runQueuedJobs } from "@/lib/jobs/useAgentWork";

const EVERY_MS = 60_000;

/**
 * While the app is open and visible, asks the server once a minute to run this workspace's waiting jobs.
 * Online, the per-minute cron does this even with every tab closed.
 */
export default function QueueRunner() {
  useEffect(() => {
    let busy = false;
    const tick = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      await runQueuedJobs();
      busy = false;
    };
    const t = setInterval(() => void tick(), EVERY_MS);
    return () => clearInterval(t);
  }, []);
  return null;
}
