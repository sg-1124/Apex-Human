"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Icon from "@/components/landing/Icon";
import { updateSettings } from "@/lib/auth/actions";
import { callAction } from "@/lib/auth/call-action";
import { useApp } from "@/lib/store";

type Field = "workspaceName" | "name";

/** One "Workspace" card: Workspace name and Your name, each saved when you leave the field. */
export default function SettingsClient({ workspaceName, name }: { workspaceName: string; name: string }) {
  const router = useRouter();
  const { showToast } = useApp();
  const [values, setValues] = useState({ workspaceName, name });
  const [saved, setSaved] = useState({ workspaceName, name });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});

  async function save(field: Field) {
    const value = values[field].trim();
    if (value === saved[field]) return;
    setErrors((e) => ({ ...e, [field]: "" }));
    const res = await callAction(() => updateSettings({ [field]: value }));
    if (!res.ok) {
      setErrors((e) => ({ ...e, [field]: res.error }));
      return;
    }
    setSaved((s) => ({ ...s, [field]: value }));
    setValues((v) => ({ ...v, [field]: value }));
    showToast("Saved");
    router.refresh(); // so the sidebar shows the new names
  }

  const row = (field: Field, label: string, max: number, autoComplete: string) => (
    <div className="lp-auth-field">
      <label htmlFor={`settings-${field}`}>{label}</label>
      <input
        id={`settings-${field}`}
        className="lp-field"
        maxLength={max}
        autoComplete={autoComplete}
        value={values[field]}
        onChange={(e) => setValues((v) => ({ ...v, [field]: e.target.value }))}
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
    <div className="pg pg-narrow">
      <section className="lp-card app-settings-card" aria-labelledby="ws-heading">
        <h2 id="ws-heading" className="app-settings-heading">
          Workspace
        </h2>
        {row("workspaceName", "Workspace name", 80, "organization")}
        {row("name", "Your name", 120, "name")}
        <p className="pg-note">Changes save when you leave a field.</p>
      </section>
    </div>
  );
}
