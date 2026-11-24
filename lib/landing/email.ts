/** sessionStorage key that carries the hero email to the sign-up form. */
export const SIGNUP_EMAIL_KEY = "ast.signupEmail";

export const HERO_EMAIL_ERROR = "Enter a work email, like you@company.com.";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(normalizeEmail(value));
}
