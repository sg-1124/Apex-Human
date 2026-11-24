"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import Icon from "@/components/landing/Icon";
import { resetPassword, validateResetToken } from "@/lib/auth/actions";
import { callAction } from "@/lib/auth/call-action";
import { AUTH_TEXT } from "@/lib/auth/messages";

type State = "checking" | "invalid" | "error" | "form" | "done";

function ResetInner() {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<State>("checking");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) {
      setState("invalid");
      return;
    }
    let live = true;
    validateResetToken(token)
      .then((r) => live && setState(r.valid ? "form" : "invalid"))
      .catch(() => live && setState("error"));
    return () => {
      live = false;
    };
  }, [token]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (pw.length < 8) return setError(AUTH_TEXT.shortPassword);
    if (pw !== confirm) return setError(AUTH_TEXT.mismatch);
    setBusy(true);
    const res = await callAction(() => resetPassword({ token, password: pw }));
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setState("done");
  }

  return (
    <main className="lp-auth">
      <div className="lp-auth-card">
        <Image src="/logo-mark.png" alt="" width={44} height={44} priority className="lp-auth-logo" />

        {state === "checking" && <p className="lp-auth-sub">Checking your reset link…</p>}

        {state === "invalid" && (
          <>
            <h1 className="lp-auth-title">Link expired or invalid</h1>
            <p className="lp-auth-sub">This reset link doesn&apos;t work anymore. Contact support for a new one.</p>
            <a className="lp-btn lp-btn-ghost" href="/">
              Go to login
            </a>
          </>
        )}

        {state === "error" && (
          <>
            <h1 className="lp-auth-title">Couldn&apos;t check your link</h1>
            <p className="lp-auth-sub">{AUTH_TEXT.unreachable}</p>
            <button type="button" className="lp-btn lp-btn-ghost" onClick={() => window.location.reload()}>
              Try again
            </button>
          </>
        )}

        {state === "form" && (
          <>
            <h1 className="lp-auth-title">Set a new password</h1>
            <form className="lp-auth-form" onSubmit={submit} noValidate>
              <div className="lp-auth-field">
                <label htmlFor="reset-new">New password</label>
                <input
                  id="reset-new"
                  className="lp-field"
                  type="password"
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                />
              </div>
              <div className="lp-auth-field">
                <label htmlFor="reset-confirm">Confirm password</label>
                <input
                  id="reset-confirm"
                  className="lp-field"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </div>
              {error && (
                <p className="lp-auth-error" role="alert">
                  <Icon name="alert" size={15} />
                  {error}
                </p>
              )}
              <button type="submit" className="lp-btn lp-btn-primary lp-auth-submit" disabled={busy}>
                {busy ? "Saving…" : "Save new password"}
              </button>
            </form>
          </>
        )}

        {state === "done" && (
          <>
            <h1 className="lp-auth-title">Password updated</h1>
            <p className="lp-auth-sub">You can log in with your new password now.</p>
            <a className="lp-btn lp-btn-primary" href="/">
              Go to login
            </a>
          </>
        )}
      </div>
    </main>
  );
}

export default function ResetPage() {
  return (
    <Suspense fallback={null}>
      <ResetInner />
    </Suspense>
  );
}
