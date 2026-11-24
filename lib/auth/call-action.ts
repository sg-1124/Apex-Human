import { AUTH_TEXT } from "./messages";

/**
 * Runs a server action from the browser. If it throws (network down, server error),
 * returns the fixed "Couldn't reach the server…" error instead of crashing the page.
 */
export async function callAction<T>(fn: () => Promise<T>): Promise<T | { ok: false; error: string }> {
  try {
    return await fn();
  } catch {
    return { ok: false, error: AUTH_TEXT.unreachable };
  }
}
