"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "@/components/landing/Icon";
import { getScrapeProgress, type ScrapeProgress as Progress } from "@/lib/jobs/actions";
import { safeUrl } from "@/lib/url/safeUrl";

const POLL_MS = 1200;
const STOP_AFTER_MS = 3 * 60 * 1000;

/** The live timeline of one lead search: plan → search → check → pick → save. Polls every 1.2 s for up to 3 minutes. */
export default function ScrapeProgress({ jobId, onFinish }: { jobId: string; onFinish?: (p: Progress) => void }) {
  const [p, setP] = useState<Progress | null>(null);
  const finished = useRef(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    finished.current = false;
    const start = Date.now();
    let live = true;
    const tick = async () => {
      try {
        const next = await getScrapeProgress(jobId);
        if (!live || !next) return;
        setP(next);
        if ((next.status === "done" || next.status === "failed") && !finished.current) {
          finished.current = true;
          onFinishRef.current?.(next);
        }
      } catch {
        // Try again on the next tick.
      }
    };
    void tick();
    const t = setInterval(() => {
      if (finished.current || Date.now() - start > STOP_AFTER_MS) return clearInterval(t);
      void tick();
    }, POLL_MS);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [jobId]);

  const waiting = !p || p.status === "queued" || p.status === "needs_approval";

  return (
    <div className="sp-card" aria-live="polite">
      {waiting && <p className="sp-wait">Starting the search…</p>}
      <ol className="sp-steps">
        {(p?.steps ?? []).map((s) => (
          <li key={s.id} className={`sp-step is-${s.status}`}>
            <span className="sp-dot" aria-hidden="true">
              {s.status === "done" ? <Icon name="check" size={12} /> : null}
            </span>
            <div className="sp-body">
              <span className="sp-label">{s.label}</span>
              {s.detail && <span className="sp-detail">{s.detail}</span>}
              {s.items && s.items.length > 0 && (
                <ul className="sp-items">
                  {s.items.map((it, i) => {
                    const url = safeUrl(it.url ?? "");
                    const title = url ? (
                      <a href={url} target="_blank" rel="noopener noreferrer">
                        {it.title}
                      </a>
                    ) : (
                      it.title
                    );
                    return (
                      <li key={`${s.id}-${i}`} className={`sp-item is-${it.kind}`}>
                        <span className="sp-item-title">{title}</span>
                        {it.meta && <span className="sp-item-meta">{it.meta}</span>}
                      </li>
                    );
                  })}
                  {s.more ? <li className="sp-more">+{s.more} more</li> : null}
                </ul>
              )}
            </div>
          </li>
        ))}
      </ol>
      {p?.status === "failed" && <p className="sp-error">{p.error}</p>}
      {p?.status === "done" && p.summary && <p className="sp-summary">{p.summary}</p>}
    </div>
  );
}
