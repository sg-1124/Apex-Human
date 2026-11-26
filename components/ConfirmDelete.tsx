"use client";

import { useConfirmClick } from "@/lib/useConfirmClick";
import Icon from "./landing/Icon";

/** A Delete button that needs a second click ("Delete?"), and disarms after 3 seconds. */
export default function ConfirmDelete({
  onConfirm,
  label = "Delete",
  ariaLabel,
  iconOnly = false,
}: {
  onConfirm: () => void;
  label?: string;
  ariaLabel?: string;
  iconOnly?: boolean;
}) {
  const del = useConfirmClick(onConfirm);
  return (
    <button
      type="button"
      className={`lp-btn lp-btn-ghost lp-btn-sm${del.armed ? " is-armed" : ""}`}
      aria-label={del.armed ? `Confirm: ${ariaLabel ?? label}` : (ariaLabel ?? label)}
      onClick={del.onClick}
    >
      <Icon name="trash" size={14} />
      {del.armed ? `${label}?` : iconOnly ? null : label}
    </button>
  );
}
