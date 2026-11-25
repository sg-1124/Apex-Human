"use client";

import { useId, useRef, type ReactNode } from "react";
import { useFocusTrap } from "@/lib/useFocusTrap";
import Icon from "./landing/Icon";

/** Modal: closes on Esc or an overlay click, traps focus, and returns focus when it closes. */
export default function Modal({
  open,
  onClose,
  title,
  children,
  width = 520,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  width?: number;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useFocusTrap(panel, open, onClose);
  if (!open) return null;

  return (
    <div className="md-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={panel} className="md-panel" role="dialog" aria-modal="true" aria-labelledby={titleId} style={{ maxWidth: width }}>
        <div className="md-head">
          <h2 id={titleId} className="md-title">
            {title}
          </h2>
          <button type="button" className="md-close" aria-label="Close" onClick={onClose}>
            <Icon name="plus" size={20} style={{ transform: "rotate(45deg)" }} />
          </button>
        </div>
        <div className="md-body">{children}</div>
      </div>
    </div>
  );
}
