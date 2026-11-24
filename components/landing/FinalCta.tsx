"use client";

import Image from "next/image";
import Icon from "./Icon";
import type { OnAuth } from "./types";

export default function FinalCta({ onAuth }: { onAuth: OnAuth }) {
  return (
    <section className="lp-final">
      <div className="lp-wrap">
        <div className="lp-final-card" data-reveal>
          <div className="lp-avatars is-static is-center" aria-hidden="true">
            {["sam", "pat", "theo", "maya", "kai"].map((n) => (
              <Image key={n} src={`/agents/${n}.jpg`} alt="" width={44} height={44} />
            ))}
          </div>
          <h2 className="lp-h2 lp-final-title">Grow your pipeline without growing headcount</h2>
          <p className="lp-final-sub">Hire your first agent in a few minutes. Nothing goes out until you approve it.</p>
          <div className="lp-final-actions">
            <button type="button" className="lp-btn lp-btn-ink" onClick={() => onAuth("signup")}>
              Get started
              <Icon name="arrow-right" size={16} className="lp-arr" />
            </button>
            <button type="button" className="lp-btn lp-btn-ghost" onClick={() => onAuth("login")}>
              Log in
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
