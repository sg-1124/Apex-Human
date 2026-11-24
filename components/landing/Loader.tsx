"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

type Props = {
  /** Called when the loader starts to fade, so the page can start its intro. */
  onLeave: () => void;
  /** Called when the loader is gone. */
  onDone: () => void;
};

export default function Loader({ onLeave, onDone }: Props) {
  const [leaving, setLeaving] = useState(false);
  const cb = useRef({ onLeave, onDone });
  cb.current = { onLeave, onDone };

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";

    const hold = reduce ? 250 : 3000;
    const fade = reduce ? 0 : 450;
    const t1 = window.setTimeout(() => {
      setLeaving(true);
      cb.current.onLeave();
    }, hold);
    const t2 = window.setTimeout(() => {
      html.style.overflow = prev;
      cb.current.onDone();
    }, hold + fade);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      html.style.overflow = prev;
    };
  }, []);

  return (
    <div className={`lp-loader${leaving ? " is-leaving" : ""}`} role="status" aria-label="Loading">
      <div className="lp-loader-inner">
        <Image src="/logo-mark.png" alt="" width={56} height={56} priority className="lp-loader-mark" />
        <div className="lp-loader-word">Agentic Sales Team</div>
        <div className="lp-loader-bar">
          <span />
        </div>
        <div className="lp-loader-note">Getting your team ready</div>
      </div>
    </div>
  );
}
