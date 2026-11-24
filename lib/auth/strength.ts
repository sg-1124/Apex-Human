/** Password strength for the 4-bar meter on sign-up. 0 = empty. */
export const STRENGTH_LABELS = ["", "Weak", "Okay", "Good", "Strong"] as const;

export function passwordStrength(pw: string): 0 | 1 | 2 | 3 | 4 {
  if (!pw) return 0;
  if (pw.length < 8) return 1;
  let points = 1;
  if (pw.length >= 12) points += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) points += 1;
  if (/\d/.test(pw)) points += 1;
  if (/[^A-Za-z0-9]/.test(pw)) points += 1;
  if (points <= 1) return 1;
  if (points === 2) return 2;
  if (points === 3) return 3;
  return 4;
}
