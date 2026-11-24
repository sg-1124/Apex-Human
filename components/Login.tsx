"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import { requestPasswordReset, signIn, signUp } from "@/lib/auth/actions";
import { callAction } from "@/lib/auth/call-action";
import { AUTH_TEXT } from "@/lib/auth/messages";
import { STRENGTH_LABELS, passwordStrength } from "@/lib/auth/strength";
import { SIGNUP_EMAIL_KEY, isValidEmail } from "@/lib/landing/email";
import Icon from "./landing/Icon";

export type LoginMode = "login" | "signup" | "reset";

const COPY: Record<LoginMode, { title: string; sub: string }> = {
  login: { title: "Welcome back", sub: "Log in to see what your agents did while you were away." },
  signup: { title: "Create your account", sub: "Set up your workspace and meet your first agent in a few minutes." },
  reset: { title: "Reset your password", sub: "Enter the email you signed up with." },
};

export default function Login({ initialMode, onBack }: { initialMode: LoginMode; onBack: () => void }) {
  const [mode, setMode] = useState<LoginMode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    window.scrollTo(0, 0);
    try {
      const saved = sessionStorage.getItem(SIGNUP_EMAIL_KEY);
      if (saved) setEmail(saved);
    } catch {
      // Storage blocked: the email is typed instead.
    }
  }, []);

  function switchMode(next: LoginMode) {
    setMode(next);
    setError("");
    setNotice("");
    setPassword("");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || done) return;
    setError("");
    setNotice("");

    if (mode === "signup") {
      if (!name.trim()) return setError(AUTH_TEXT.noName);
      if (!isValidEmail(email)) return setError(AUTH_TEXT.badEmail);
      if (password.length < 8) return setError(AUTH_TEXT.shortPassword);
    }
    if (mode === "reset" && !isValidEmail(email)) return setError(AUTH_TEXT.badEmail);

    setBusy(true);
    const res =
      mode === "signup"
        ? await callAction(() => signUp({ name, email, password }))
        : mode === "login"
          ? await callAction(() => signIn({ email, password }))
          : await callAction(() => requestPasswordReset({ email }));
    setBusy(false);

    if (!res.ok) return setError(res.error);
    if (mode === "reset") return setNotice(AUTH_TEXT.resetOff);

    try {
      sessionStorage.removeItem(SIGNUP_EMAIL_KEY);
    } catch {
      // ignore
    }
    setDone(true);
    window.setTimeout(() => window.location.assign("/"), 350);
  }

  const strength = passwordStrength(password);
  const copy = COPY[mode];
  const busyLabel = mode === "signup" ? "Creating account…" : mode === "login" ? "Logging in…" : "Checking…";
  const label = mode === "signup" ? "Create account" : mode === "login" ? "Log in" : "Reset password";

  return (
    <main className="lp-auth">
      <div className="lp-auth-card">
        <button type="button" className="lp-auth-backlink" onClick={onBack}>
          <Icon name="arrow-left" size={15} />
          Back to home
        </button>
        <Image src="/logo-mark.png" alt="" width={44} height={44} priority className="lp-auth-logo" />
        <h1 className="lp-auth-title">{copy.title}</h1>
        <p className="lp-auth-sub">{copy.sub}</p>

        <form className="lp-auth-form" onSubmit={submit} noValidate>
          {mode === "signup" && (
            <div className="lp-auth-field">
              <label htmlFor="auth-name">Full name</label>
              <input
                id="auth-name"
                className="lp-field"
                autoComplete="name"
                placeholder="Ana Reyes"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          )}

          <div className="lp-auth-field">
            <label htmlFor="auth-email">Work email</label>
            <input
              id="auth-email"
              className="lp-field"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {mode !== "reset" && (
            <div className="lp-auth-field">
              <div className="lp-auth-labelrow">
                <label htmlFor="auth-password">Password</label>
                {mode === "login" && (
                  <button type="button" className="lp-auth-link" onClick={() => switchMode("reset")}>
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                className="lp-field"
                type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                placeholder={mode === "signup" ? "At least 8 characters" : ""}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby={mode === "signup" && password ? "auth-strength" : undefined}
              />
              {mode === "signup" && password && (
                <div className="lp-strength" id="auth-strength">
                  <div className="lp-strength-bars" aria-hidden="true">
                    {[1, 2, 3, 4].map((i) => (
                      <span key={i} className={i <= strength ? "is-on" : ""} />
                    ))}
                  </div>
                  <span>{STRENGTH_LABELS[strength]}</span>
                </div>
              )}
            </div>
          )}

          {error && (
            <p className="lp-auth-error" role="alert">
              <Icon name="alert" size={15} />
              {error}
            </p>
          )}
          {notice && (
            <p className="lp-auth-note" role="status">
              <Icon name="mail" size={16} />
              {notice}
            </p>
          )}
          {done && (
            <p className="lp-auth-note" role="status">
              <Icon name="check" size={16} />
              You&apos;re in. Opening your workspace…
            </p>
          )}

          <button type="submit" className="lp-btn lp-btn-primary lp-auth-submit" disabled={busy || done}>
            {busy ? busyLabel : label}
          </button>
        </form>

        <p className="lp-auth-switch">
          {mode === "signup" ? (
            <>
              Already have an account?{" "}
              <button type="button" className="lp-auth-link" onClick={() => switchMode("login")}>
                Log in
              </button>
            </>
          ) : mode === "login" ? (
            <>
              New here?{" "}
              <button type="button" className="lp-auth-link" onClick={() => switchMode("signup")}>
                Create an account
              </button>
            </>
          ) : (
            <button type="button" className="lp-auth-link" onClick={() => switchMode("login")}>
              Back to log in
            </button>
          )}
        </p>
      </div>
    </main>
  );
}
