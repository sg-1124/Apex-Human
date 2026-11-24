"use client";

import Link from "next/link";
import { useState } from "react";
import { updateSettings } from "@/lib/auth/actions";
import { callAction } from "@/lib/auth/call-action";
import Icon from "@/components/landing/Icon";

type Field = "workspaceName" | "name";

export default function SettingsClient({ workspaceName, name }: { workspaceName: string; name: string }) {
  const [values, setValues] = useState({ workspaceName, name });
  const [saved, setSaved] = useState({ workspaceName, name });
  const [status, setStatus] = useState<Partial<Record<Field, string>>>({});
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});

  async function save(field: Field) {
    const value = values[field];
    if (value.trim() === saved[field]) return;
    setStatus((s) => ({ ...s, [field]: "Saving…" }));
    setErrors((e) => ({ ...e, [field]: "" }));
    const res = await callAction(() => updateSettings({ [field]: value }));
    if (!res.ok) {
      setStatus((s) => ({ ...s, [field]: "" }));
      setErrors((e) => ({ ...e, [field]: res.error }));
      return;
    }
    setSaved((s) => ({ ...s, [field]: value.trim() }));
    setValues((v) => ({ ...v, [field]: value.trim() }));
    setStatus((s) => ({ ...s, [field]: "Saved" }));
  }

  const row = (field: Field, label: string, max: number, autoComplete: string) => (
    <div className="lp-auth-field">
      <div className="lp-auth-labelrow">
        <label htmlFor={`settings-${field}`}>{label}</label>
        {status[field] && <span className="app-saved">{status[field]}</span>}
      </div>
      <input
        id={`settings-${field}`}
        className="lp-field"
        maxLength={max}
        autoComplete={autoComplete}
        value={values[field]}
        onChange={(e) => {
          setValues((v) => ({ ...v, [field]: e.target.value }));
          setStatus((s) => ({ ...s, [field]: "" }));
        }}
        onBlur={() => save(field)}
        aria-invalid={errors[field] ? true : undefined}
      />
      {errors[field] && (
        <p className="lp-auth-error" role="alert">
          <Icon name="alert" size={15} />
          {errors[field]}
        </p>
      )}
    </div>
  );

  return (
    <main className="app-settings">
      <Link href="/" className="lp-auth-backlink">
        <Icon name="arrow-left" size={15} />
        Back
      </Link>
      <h1 className="lp-auth-title">Settings</h1>
      <section className="lp-card app-settings-card" aria-labelledby="ws-heading">
        <h2 id="ws-heading" className="app-settings-heading">
          Workspace
        </h2>
        {row("workspaceName", "Workspace name", 80, "organization")}
        {row("name", "Your name", 120, "name")}
        <p className="app-empty-note">Changes save when you leave a field.</p>
      </section>
    </main>
  );
}
