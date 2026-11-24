"use client";

import Icon from "./Icon";
import type { OnAuth } from "./types";

const PLANS = [
  {
    name: "Starter",
    who: "For a solo seller trying it out.",
    items: [
      "A small team of agents",
      "Lead search on the public web",
      "Email drafts you send yourself",
      "You approve every step",
    ],
    cta: "Get started",
    featured: false,
  },
  {
    name: "Growth",
    who: "For a business with steady outreach.",
    items: [
      "A full team, from search to proposal",
      "Matched to your product catalog",
      "Meeting booking and a calendar",
      "A workspace for each business",
    ],
    cta: "Get started",
    featured: true,
  },
  {
    name: "Enterprise",
    who: "For larger sales teams with more to manage.",
    items: ["Custom team templates", "Help loading your catalog", "Higher daily limits", "Priority support"],
    cta: "Talk to us",
    featured: false,
  },
];

export default function Plans({ onAuth }: { onAuth: OnAuth }) {
  return (
    <section className="lp-section lp-section-paper" id="plans">
      <div className="lp-wrap">
        <div className="lp-head is-center" data-reveal>
          <p className="lp-eyebrow">Plans</p>
          <h2 className="lp-h2">Start where you are</h2>
          <p className="lp-lead">Pick the plan that fits your team today. Move up when you grow.</p>
        </div>
        <div className="lp-grid3">
          {PLANS.map((p, i) => (
            <article
              key={p.name}
              className={`lp-card lp-plan${p.featured ? " is-featured" : ""}`}
              data-reveal
              data-delay={String(i * 0.08)}
            >
              {p.featured && <span className="lp-badge lp-plan-flag">Most popular</span>}
              <h3 className="lp-plan-name">{p.name}</h3>
              <p className="lp-plan-who">{p.who}</p>
              <ul className="lp-plan-list">
                {p.items.map((it) => (
                  <li key={it}>
                    <Icon name="check" size={17} stroke={2.25} />
                    {it}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className={`lp-btn ${p.featured ? "lp-btn-light" : "lp-btn-ghost"}`}
                onClick={() => onAuth("signup")}
              >
                {p.cta}
                <Icon name="arrow-right" size={16} className="lp-arr" />
              </button>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
