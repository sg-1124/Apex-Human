/** Reads a short typed answer as yes or no (at most 40 characters). Pure. */

export const YES_NO_MAX = 40;

const YES =
  /^(y|ya|yes|yeah|yep|yup|sure|ok|okay|k|go|go ahead|do it|proceed|please do|yes please|sounds good|confirm|approved?|let'?s go|go for it|start|run it)\b/i;
const NO = /^(n|no|nope|nah|stop|cancel|don'?t|do not|not now|no thanks|no, thanks|abort|never ?mind|hold on|wait)\b/i;

export function readYesNo(text: string): "yes" | "no" | null {
  const t = String(text ?? "")
    .replace(/@[\p{L}\p{N}_'-]+/gu, " ")
    .trim()
    .replace(/[.!]+$/, "");
  if (!t || t.length > YES_NO_MAX) return null;
  if (NO.test(t)) return "no";
  if (YES.test(t)) return "yes";
  return null;
}
