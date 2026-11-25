"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "./landing/Icon";

/**
 * Notifications bell. The panel is in place; the activity feed (last 12 rows, 30 s poll,
 * Clear all, per-row dismiss) is wired in milestone 10.
 */
export default function NotificationsBell() {
  const [open, setOpen] = useState(false);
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

  return (
    <div className="bell" ref={root}>
      <button
        type="button"
        className="sh-iconbtn"
        aria-label="Notifications"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name="bell" size={19} />
      </button>
      {open && (
        <div className="bell-panel" role="dialog" aria-label="Notifications">
          <div className="bell-head">
            <span>Notifications</span>
            <button type="button" className="lp-auth-link" disabled>
              Clear all
            </button>
          </div>
          <p className="bell-empty">No recent activity.</p>
        </div>
      )}
    </div>
  );
}
