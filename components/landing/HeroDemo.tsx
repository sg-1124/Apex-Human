"use client";

import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";
import Icon, { type IconName } from "./Icon";

type Who = "sam" | "pat" | "maya";

const PEOPLE: Record<Who, { name: string; role: string; img: string }> = {
  sam: { name: "Sam", role: "Lead Scout", img: "/agents/sam.jpg" },
  pat: { name: "Pat", role: "Lead Qualifier", img: "/agents/pat.jpg" },
  maya: { name: "Maya", role: "Outreach Writer", img: "/agents/maya.jpg" },
};

/** How long (ms) the demo stays on each step before moving on. The last one is the pause before it loops. */
const HOLD = [700, 1000, 1300, 1800, 900, 1000, 2200, 1100, 800, 900, 900, 900, 1100, 1500, 1000, 1900, 1000, 5600];
const LAST = HOLD.length - 1;

const RUN_STEPS = [
  { label: "Planning the search", detail: "3 searches for HR managers in Manila" },
  { label: "Searching the web", detail: "12 sources on LinkedIn, Facebook and Reddit" },
  { label: "Checking each source", detail: "3 dropped: sellers and job seekers" },
  { label: "Picking out leads", detail: "Each one with a line on why it fits" },
  { label: "Saving", detail: "8 new leads saved" },
];

const SIDE: { icon: IconName; label: string; count?: string; active?: boolean }[] = [
  { icon: "message", label: "Chats", active: true },
  { icon: "grid", label: "Dashboard" },
  { icon: "users", label: "Leads", count: "8" },
  { icon: "mail", label: "Emails", count: "3" },
  { icon: "box", label: "Products" },
  { icon: "calendar", label: "Calendar" },
];

function Avatar({ who, size = 30 }: { who: Who; size?: number }) {
  return <Image className="lp-msg-av" src={PEOPLE[who].img} alt="" width={size} height={size} />;
}

function Agent({ who, first, children, extra }: { who: Who; first?: boolean; children: ReactNode; extra?: ReactNode }) {
  const p = PEOPLE[who];
  return (
    <div className="lp-msg">
      {first ? <Avatar who={who} /> : <span className="lp-msg-av-space" />}
      <div className="lp-msg-col">
        {first && (
          <span className="lp-msg-name">
            {p.name} <span>· {p.role}</span>
          </span>
        )}
        <div className="lp-bubble lp-bubble-agent">{children}</div>
        {extra}
      </div>
    </div>
  );
}

function Mine({ children }: { children: ReactNode }) {
  return (
    <div className="lp-msg lp-msg-mine">
      <div className="lp-msg-col is-mine">
        <div className="lp-bubble lp-bubble-mine">{children}</div>
      </div>
    </div>
  );
}

function Typing({ who }: { who: Who }) {
  return (
    <div className="lp-msg">
      <Avatar who={who} />
      <div className="lp-msg-col">
        <span className="lp-msg-name">{PEOPLE[who].name} is typing</span>
        <div className="lp-typing">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );
}

function Mention({ children }: { children: ReactNode }) {
  return <span className="lp-mention">{children}</span>;
}

function Run({ done }: { done: number }) {
  const finished = done >= RUN_STEPS.length;
  return (
    <div className="lp-run">
      <div className="lp-run-head">
        <span>
          <Icon name="search" size={13} /> Lead search
        </span>
        <span className={finished ? "is-done" : ""}>{finished ? "Done" : "Working"}</span>
      </div>
      {RUN_STEPS.map((s, i) => {
        const state = i < done ? "is-done" : i === done ? "is-active" : "is-pending";
        return (
          <div key={s.label} className={`lp-run-step ${state}`}>
            <span className="lp-run-ico">{i < done && <Icon name="check" size={11} stroke={3} />}</span>
            <div>
              <div>{s.label}</div>
              {i < done && <div className="lp-run-detail">{s.detail}</div>}
            </div>
          </div>
        );
      })}
      {finished && <div className="lp-run-foot">12 sources · 3 dropped · 8 leads</div>}
    </div>
  );
}

export default function HeroDemo({ run }: { run: boolean }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!run) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStep(LAST);
      return;
    }
    let i = 0;
    let timer: number;
    const next = () => {
      timer = window.setTimeout(() => {
        i = i >= LAST ? 0 : i + 1;
        setStep(i);
        next();
      }, HOLD[i]);
    };
    next();
    return () => window.clearTimeout(timer);
  }, [run]);

  const done = Math.max(0, Math.min(step - 7, RUN_STEPS.length));

  return (
    <>
      <p className="sr-only">
        A short demo: you ask the team to find HR managers at hospitals in Manila. Sam, the Lead Scout, asks how
        many leads, waits for you to press Proceed, then searches and saves 8 leads. Pat reviews them and Maya writes
        the first emails for you to send.
      </p>
      <div className="lp-mock" aria-hidden="true">
        <div className="lp-mock-bar">
          <div className="lp-mock-dots">
            <span />
            <span />
            <span />
          </div>
          <div className="lp-mock-url">
            <Icon name="lock" size={12} />
            Outbound team · Chat
          </div>
          <div className="lp-mock-dots is-spacer" />
        </div>

        <div className="lp-mock-body">
          <aside className="lp-mock-side">
            <div className="lp-side-brand">
              <Image src="/logo-mark.png" alt="" width={22} height={22} />
              Agentic Sales Team
            </div>
            {SIDE.map((s) => (
              <div key={s.label} className={`lp-side-item${s.active ? " is-active" : ""}`}>
                <Icon name={s.icon} size={16} />
                {s.label}
                {s.count && <span className="lp-side-count">{s.count}</span>}
              </div>
            ))}
            <div className="lp-side-label">Recent chats</div>
            <div className="lp-side-item is-current">
              <span className="lp-side-emoji">🚀</span>
              Outbound team
            </div>
            <div className="lp-side-item">
              <span className="lp-side-emoji">🎯</span>
              Clinics &amp; hospitals
            </div>
          </aside>

          <div className="lp-chat">
            <div className="lp-chat-head">
              <span className="lp-team-icon">🚀</span>
              <div>
                <div className="lp-chat-title">Outbound team</div>
                <div className="lp-chat-sub">Sam, Pat, Theo, Maya</div>
              </div>
              <div className="lp-avatars">
                {(["sam", "pat", "maya"] as Who[]).map((w) => (
                  <Image key={w} src={PEOPLE[w].img} alt="" width={28} height={28} />
                ))}
                <Image src="/agents/theo.jpg" alt="" width={28} height={28} />
              </div>
            </div>

            <div className="lp-chat-feed">
              {step >= 1 && <Mine>Find HR managers at hospitals in Manila</Mine>}
              {step === 2 && <Typing who="sam" />}
              {step >= 3 && (
                <Agent
                  who="sam"
                  first
                  extra={
                    step === 3 && (
                      <div className="lp-replies">
                        <span className="lp-reply">5</span>
                        <span className="lp-reply is-picked">10</span>
                        <span className="lp-reply">25</span>
                      </div>
                    )
                  }
                >
                  Before I start, I need one detail. How many leads should I find?
                </Agent>
              )}
              {step >= 4 && <Mine>10 leads</Mine>}
              {step === 5 && <Typing who="sam" />}
              {step >= 6 && (
                <Agent
                  who="sam"
                  first
                  extra={
                    step === 6 && (
                      <div className="lp-approve">
                        <span className="lp-btn lp-btn-primary lp-pulse">Proceed</span>
                        <span className="lp-btn lp-btn-ghost">Cancel</span>
                      </div>
                    )
                  }
                >
                  I’m ready to search:
                  <ul>
                    <li>Looking for: HR managers at hospitals</li>
                    <li>Where: Manila, Philippines</li>
                    <li>How many: 10 leads</li>
                  </ul>
                  Proceed?
                </Agent>
              )}
              {step >= 7 && (
                <div className="lp-system">
                  <Icon name="check" size={13} stroke={2.5} /> You pressed Proceed
                </div>
              )}
              {step >= 7 && (
                <Agent who="sam" first extra={<Run done={done} />}>
                  Okay, starting the search now. I will post the results here.
                </Agent>
              )}
              {step >= 13 && (
                <Agent who="sam">
                  I found 8 new leads. <Mention>@Pat</Mention>, please review them.
                </Agent>
              )}
              {step === 14 && <Typing who="pat" />}
              {step >= 15 && (
                <Agent who="pat" first>
                  I accepted 6 leads and set 2 aside. Each one has a short reason why it fits.{" "}
                  <Mention>@Maya</Mention>, please write the first emails.
                </Agent>
              )}
              {step === 16 && <Typing who="maya" />}
              {step >= 17 && (
                <Agent
                  who="maya"
                  first
                  extra={
                    <span className="lp-badge">
                      <Icon name="mail" size={13} /> 6 drafts in Emails
                    </span>
                  }
                >
                  <Mention>@You</Mention>, the drafts are ready for you to review and send.
                </Agent>
              )}
            </div>

            <div className="lp-composer">
              <span>Message the team. Use @mention for an agent…</span>
              <span className="lp-send">
                <Icon name="send" size={15} />
              </span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
