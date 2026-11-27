import "server-only";
import { postJobResult } from "@/lib/chat/jobPosts";
import { reapStaleJobs } from "./store";

/**
 * Fails steps that ran past their time (for example after the connection to the app's storage dropped),
 * and tells their team chat: "Timed out: the run was stopped before it finished." Returns how many.
 */
export async function reapAndReport(workspaceId?: string): Promise<number> {
  const ids = await reapStaleJobs(workspaceId);
  for (const id of ids) await postJobResult(id);
  return ids.length;
}
