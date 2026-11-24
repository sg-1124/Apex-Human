/** Fixed texts the auth screens show (docs/01-prd.md §7.8, docs/02-sitemap.md §6). */
export const AUTH_TEXT = {
  badLogin: "Incorrect email or password.",
  refused: "We couldn't create an account with these details. If you already have one, sign in instead.",
  noName: "Enter your full name.",
  badEmail: "Enter a valid email address.",
  shortPassword: "Password must be at least 8 characters.",
  longPassword: "Keep the password under 200 characters.",
  mismatch: "Passwords don't match.",
  noDb: "Accounts aren't set up on this server yet. Ask your admin to connect the database.",
  resetOff:
    "Self-serve password reset isn't available yet. If an account exists for that email, contact support and we'll reset it for you.",
  resetInvalid: "This reset link has expired or is invalid. Ask support for a new one.",
  unreachable: "Couldn't reach the server. Check your connection and try again.",
} as const;

export type ActionResult = { ok: true } | { ok: false; error: string };
