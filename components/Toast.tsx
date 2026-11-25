"use client";

import { useEffect } from "react";
import { useApp } from "@/lib/store";
import Icon from "./landing/Icon";

export const TOAST_MS = { success: 2600, error: 4500 } as const;

/** Bottom-centre message. Success hides after 2.6 s, errors after 4.5 s. */
export default function Toast() {
  const { toast, hideToast } = useApp();

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(hideToast, TOAST_MS[toast.kind]);
    return () => window.clearTimeout(t);
  }, [toast, hideToast]);

  if (!toast) return null;
  return (
    <div key={toast.id} className={`tst is-${toast.kind}`} role={toast.kind === "error" ? "alert" : "status"}>
      <Icon name={toast.kind === "error" ? "alert" : "check"} size={16} stroke={2.25} />
      {toast.text}
    </div>
  );
}
