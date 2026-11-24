"use client";

import { useEffect, useId, useRef, useState } from "react";
import { placeLabel, placeOptions, type PlacePath } from "@/lib/landing/places";
import Icon from "./Icon";

/**
 * Sam's "Searching · …" badge. Opens a step-by-step picker: region, then country, then city.
 * Landing page only: it changes the label, it does not run a search.
 */
export default function LocationPicker() {
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState<PlacePath>([]);
  const [view, setView] = useState<PlacePath>([]);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const close = (focusTrigger = true) => {
    setOpen(false);
    if (focusTrigger) trigger.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Move focus into the panel whenever it opens or changes step.
  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [open, view]);

  const pick = (next: PlacePath) => {
    setPath(next);
    close();
  };

  const label = placeLabel(path);
  const options = placeOptions(view);
  const same = (a: PlacePath, b: PlacePath) => a.length === b.length && a.every((v, i) => v === b[i]);

  return (
    <div ref={root} className={`lp-loc${open ? " is-open" : ""}`}>
      <button
        ref={trigger}
        type="button"
        className="lp-badge lp-badge-active lp-loc-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title={`Searching · ${label}`}
        onClick={() => {
          setView(path.length === 3 ? path.slice(0, 2) : path);
          setOpen((v) => !v);
        }}
      >
        <span className="lp-dot" />
        <span className="lp-loc-text">{path.length === 0 ? `Searching · ${label}` : label}</span>
        <Icon name="chevron-down" size={13} stroke={2.25} className="lp-loc-caret" />
      </button>

      {open && (
        <div ref={panel} id={panelId} className="lp-loc-panel" role="dialog" aria-label="Where should Sam search?">
          {view.length === 0 ? (
            <>
              <div className="lp-loc-head">Where should Sam search?</div>
              <button type="button" className={`lp-loc-item${path.length === 0 ? " is-on" : ""}`} onClick={() => pick([])}>
                <span>
                  <Icon name="globe" size={15} /> Global
                </span>
                {path.length === 0 && <Icon name="check" size={15} stroke={2.25} />}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="lp-loc-back" onClick={() => setView(view.slice(0, -1))}>
                <Icon name="arrow-left" size={14} />
                {view.length === 1 ? "All regions" : view[0]}
              </button>
              <div className="lp-loc-head">{view.join(" › ")}</div>
              <button
                type="button"
                className={`lp-loc-item${same(path, view) ? " is-on" : ""}`}
                onClick={() => pick(view)}
              >
                <span>All of {view[view.length - 1]}</span>
                {same(path, view) && <Icon name="check" size={15} stroke={2.25} />}
              </button>
            </>
          )}

          {options.map((opt) => {
            const next = [...view, opt];
            const isCity = view.length === 2;
            const on = isCity ? same(path, next) : path.length > view.length && path[view.length] === opt && same(path.slice(0, view.length), view);
            return (
              <button
                key={opt}
                type="button"
                className={`lp-loc-item${on ? " is-on" : ""}`}
                onClick={() => (isCity ? pick(next) : setView(next))}
              >
                <span>{opt}</span>
                {isCity ? (
                  on && <Icon name="check" size={15} stroke={2.25} />
                ) : (
                  <Icon name="chevron-right" size={15} />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
