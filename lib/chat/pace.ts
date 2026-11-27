/** Chat pacing (docs/01-prd.md §7.4). Pure (client-safe). */

/** The first reply shows no sooner than this after the user sends. */
export const FIRST_REPLY_MIN_MS = 2000;
/** Typing dots before a reply: the same speaker again, or a new speaker. */
export const TYPING_SAME_MS = 1000;
export const TYPING_NEW_MS = 2000;
/** The pause before the dots appear. */
export const PAUSE_NEW_MS = 1000;
export const PAUSE_SAME_MS = 400;

export const THREAD_POLL_MS = 4000;
/** Stick to the bottom when the reader is this close to it. */
export const STICK_PX = 120;

export type PaceStep = { pause: number; typing: number };

/**
 * When to show each reply: a pause, then typing dots, then the message.
 * The first reply waits at least 2 s after sending in all. System lines show without dots.
 */
export function paceReplies(whoList: string[], elapsedSinceSend = 0, lastSpeaker: string | null = null): PaceStep[] {
  const out: PaceStep[] = [];
  let prev = lastSpeaker;
  whoList.forEach((who, i) => {
    const same = who === prev;
    let pause = same ? PAUSE_SAME_MS : PAUSE_NEW_MS;
    const typing = who === "system" ? 0 : same ? TYPING_SAME_MS : TYPING_NEW_MS;
    if (i === 0) pause = Math.max(0, Math.max(pause, FIRST_REPLY_MIN_MS - typing - elapsedSinceSend));
    out.push({ pause, typing });
    prev = who;
  });
  return out;
}
