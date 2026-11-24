"use client";

/**
 * Temporary signed-in home for milestone 2. Milestone 3 replaces it with the full app
 * shell (sidebar, header, WorkspaceSwitcher) and the Chat home.
 */
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { signOut, type CurrentUser } from "@/lib/auth/actions";
import { callAction } from "@/lib/auth/call-action";
import { createWorkspace, switchWorkspace } from "@/lib/workspaces/actions";
import type { WorkspaceRow } from "@/lib/workspaces/scope";
import Icon from "./landing/Icon";

export default function SignedInHome({ user, workspaces }: { user: CurrentUser; workspaces: WorkspaceRow[] }) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function pick(id: string) {
    if (busy) return;
    setBusy(true);
    const res = await callAction(() => switchWorkspace(id));
    if (!res.ok) {
      setBusy(false);
      return setError(res.error);
    }
    window.location.assign("/");
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const res = await callAction(() => createWorkspace(newName));
    if (!res.ok) {
      setBusy(false);
      return setError(res.error);
    }
    window.location.assign("/");
  }

  async function logOut() {
    setBusy(true);
    await callAction(() => signOut());
    window.location.assign("/");
  }

  const first = user.name.split(" ")[0] || user.name;

  return (
    <div className="app-temp">
      <header className="app-temp-bar">
        <div className="lp-brand">
          <Image src="/logo-mark.png" alt="" width={30} height={30} />
          <span>Agentic Sales Team</span>
        </div>

        <div className="app-ws" ref={menu}>
          <button
            type="button"
            className="app-ws-trigger"
            aria-haspopup="true"
            aria-expanded={open}
            onClick={() => {
              setOpen((v) => !v);
              setAdding(false);
              setError("");
            }}
          >
            <span className="app-ws-mark">{user.workspaceName.slice(0, 1).toUpperCase()}</span>
            <span className="app-ws-name">{user.workspaceName}</span>
            <Icon name="chevron-down" size={15} />
          </button>

          {open && (
            <div className="app-ws-menu">
              <div className="lp-loc-head">Workspaces</div>
              {workspaces.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  className={`lp-loc-item${w.active ? " is-on" : ""}`}
                  onClick={() => !w.active && pick(w.id)}
                >
                  <span>{w.name}</span>
                  {w.active && <Icon name="check" size={15} stroke={2.25} />}
                </button>
              ))}
              <div className="app-ws-sep" />
              {adding ? (
                <form className="app-ws-new" onSubmit={create}>
                  <input
                    className="lp-field app-ws-input"
                    autoFocus
                    maxLength={80}
                    placeholder="e.g. Acme Clinics"
                    aria-label="New workspace name"
                    value={newName}
                    onChange={(e) => {
                      setNewName(e.target.value);
                      setError("");
                    }}
                  />
                  <button type="submit" className="lp-btn lp-btn-primary lp-btn-sm" disabled={busy}>
                    Create
                  </button>
                </form>
              ) : (
                <button type="button" className="lp-loc-item" onClick={() => setAdding(true)}>
                  <span>
                    <Icon name="plus" size={15} /> New workspace
                  </span>
                </button>
              )}
              {error && (
                <p className="app-ws-error" role="alert">
                  {error}
                </p>
              )}
              <Link href="/settings" className="lp-loc-item">
                <span>
                  <Icon name="sliders" size={15} /> Workspace settings
                </span>
              </Link>
            </div>
          )}
        </div>

        <div className="app-temp-account">
          <span className="app-temp-user">{user.name}</span>
          <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={logOut} disabled={busy}>
            Log out
          </button>
        </div>
      </header>

      <main className="app-temp-main">
        <p className="lp-eyebrow">Welcome, {first}</p>
        <div className="lp-card app-empty">
          <div className="lp-avatars is-static is-center" aria-hidden="true">
            {["sam", "pat", "theo", "maya", "kai"].map((n) => (
              <Image key={n} src={`/agents/${n}.jpg`} alt="" width={44} height={44} />
            ))}
          </div>
          <h1 className="lp-h2 app-empty-title">Hire your first agent</h1>
          <p className="lp-lead app-empty-text">
            Agents research leads, write first emails and follow up. Nothing goes out until you approve it.
          </p>
          <button type="button" className="lp-btn lp-btn-primary" disabled title="Comes in milestone 4">
            <Icon name="plus" size={16} />
            Add an agent
          </button>
          <p className="app-empty-note">The full app opens here in the next steps of the build.</p>
        </div>
      </main>
    </div>
  );
}
