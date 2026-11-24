"use client";

import Image from "next/image";
import { useState } from "react";
import Icon, { type IconName } from "./Icon";

type Mode = "ask" | "auto";

const JOBS: { id: string; label: string; hint: string }[] = [
  { id: "scrape", label: "Find leads", hint: "Sam searches the web" },
  { id: "assess", label: "Review leads", hint: "Pat keeps the ones that fit" },
  { id: "outreach", label: "Write emails", hint: "Maya drafts each email" },
  { id: "meeting", label: "Book meetings", hint: "Only inside your hours" },
];

const POINTS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: "sliders",
    title: "Ask first, or let it run",
    text: "Set each job to Ask or Auto. On Ask, the agent waits for your Proceed.",
  },
  { icon: "calendar", title: "Work only in your hours", text: "Meetings go only into the hours and days you choose." },
  {
    icon: "shield",
    title: "Stop at any time",
    text: "Press Cancel and every waiting step stops. You get a short summary of what was done.",
  },
];

export default function Rules() {
  const [modes, setModes] = useState<Record<string, Mode>>({
    scrape: "auto",
    assess: "auto",
    outreach: "ask",
    meeting: "ask",
  });
  const [weekdays, setWeekdays] = useState(true);

  return (
    <section className="lp-section lp-section-paper" id="control">
      <div className="lp-wrap lp-split is-flip">
        <div data-reveal>
          <p className="lp-eyebrow">Control</p>
          <h2 className="lp-h2">You set the rules. Your agents follow them.</h2>
          <p className="lp-lead">
            Choose which steps need your OK and which can run on their own. Nothing goes out until you approve it.
          </p>
          <ul className="lp-points">
            {POINTS.map((p) => (
              <li key={p.title} className="lp-point">
                <span className="lp-icon-tile is-sm">
                  <Icon name={p.icon} size={17} />
                </span>
                <div>
                  <p className="lp-point-title">{p.title}</p>
                  <p className="lp-point-text">{p.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="lp-card lp-settings" data-reveal data-delay="0.1">
          <div className="lp-set-head">
            <div className="lp-avatars is-static">
              {["sam", "pat", "maya"].map((n) => (
                <Image key={n} src={`/agents/${n}.jpg`} alt="" width={30} height={30} />
              ))}
            </div>
            <div>
              <div className="lp-set-title">Team rules</div>
              <div className="lp-set-hint">Outbound team · try the switches</div>
            </div>
          </div>

          {JOBS.map((j) => (
            <div key={j.id} className="lp-set-row">
              <div>
                <div className="lp-set-label">{j.label}</div>
                <div className="lp-set-hint">{j.hint}</div>
              </div>
              <div className="lp-seg" role="group" aria-label={`${j.label}: ask first or run on its own`}>
                {(["ask", "auto"] as Mode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={modes[j.id] === m}
                    onClick={() => setModes((prev) => ({ ...prev, [j.id]: m }))}
                  >
                    {m === "ask" ? "Ask" : "Auto"}
                  </button>
                ))}
              </div>
            </div>
          ))}

          <div className="lp-set-row">
            <div>
              <div className="lp-set-label">Booking hours</div>
              <div className="lp-set-hint">Meetings only in this window</div>
            </div>
            <span className="lp-hours">9:00 AM – 5:00 PM</span>
          </div>

          <div className="lp-set-row">
            <div>
              <div className="lp-set-label" id="weekdays-label">
                Weekdays only
              </div>
              <div className="lp-set-hint">No meetings on weekends</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={weekdays}
              aria-labelledby="weekdays-label"
              className="lp-switch"
              onClick={() => setWeekdays((v) => !v)}
            />
          </div>

          <div className="lp-set-foot">
            <Icon name="mail" size={16} />
            Emails are always drafts. You send them yourself.
          </div>
        </div>
      </div>
    </section>
  );
}
