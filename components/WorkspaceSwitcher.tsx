"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { callAction } from "@/lib/auth/call-action";
import { useApp } from "@/lib/store";
import { createWorkspace, switchWorkspace } from "@/lib/workspaces/actions";
import Icon from "./landing/Icon";

/** Sidebar workspace menu: list (active ticked), New workspace, Workspace settings. Full reload after switch or create. */
export default function WorkspaceSwitcher({ rail }: { rail: boolean }) {
  const { user, workspaces } = useApp();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;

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
    const res = await callAction(() => createWorkspace(name));
    if (!res.ok) {
      setBusy(false);
      return setError(res.error);
    }
    window.location.assign("/");
  }

  return (
    <div className="ws" ref={root}>
      <button
        type="button"
        className="ws-trigger"
        aria-haspopup="true"
        aria-expanded={open}
        title={rail ? user.workspaceName : undefined}
        onClick={() => {
          setOpen((v) => !v);
          setAdding(false);
          setError("");
        }}
      >
        <span className="ws-mark">{user.workspaceName.slice(0, 1).toUpperCase()}</span>
        <span className="ws-name sh-label">{user.workspaceName}</span>
        <Icon name="chevron-down" size={15} className="sh-label" />
      </button>

      {open && (
        <div className="ws-menu">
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
          <div className="ws-sep" />
          {adding ? (
            <form className="ws-new" onSubmit={create}>
              <input
                className="lp-field ws-input"
                autoFocus
                maxLength={80}
                placeholder="e.g. Acme Clinics"
                aria-label="New workspace name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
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
            <p className="ws-error" role="alert">
              {error}
            </p>
          )}
          <Link href="/settings" className="lp-loc-item" onClick={() => setOpen(false)}>
            <span>
              <Icon name="sliders" size={15} /> Workspace settings
            </span>
          </Link>
        </div>
      )}
    </div>
  );
}
