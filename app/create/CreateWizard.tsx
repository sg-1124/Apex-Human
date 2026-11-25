"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useRef, useState, type FormEvent } from "react";
import Icon from "@/components/landing/Icon";
import {
  AGENT_TYPES,
  CAPABILITIES,
  MEETING_LENGTH_ERROR,
  agentType,
  capLabel,
  isEngineReady,
  parseMeetingMinutes,
  type AgentTypeId,
  type CapabilityId,
} from "@/lib/agentTypes";
import { useAgentOps } from "@/lib/agents/useAgentOps";
import { AGENT_CHARS, DEFAULT_CHAR, newAgentId } from "@/lib/visuals";

const STEPS = ["Identity", "Type", "Appearance", "Settings", "Goal"] as const;

export default function CreateWizard() {
  const { createAgent } = useAgentOps();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [typeId, setTypeId] = useState<AgentTypeId>("scout");
  const [customCaps, setCustomCaps] = useState<CapabilityId[]>([]);
  const [char, setChar] = useState<number>(DEFAULT_CHAR);
  const [length, setLength] = useState("30");
  const [goal, setGoal] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ id: string; name: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const caps: CapabilityId[] = useMemo(
    () => (typeId === "custom" ? customCaps : [...(agentType(typeId)?.capabilities ?? [])]),
    [typeId, customCaps],
  );
  const soonCaps = caps.filter((c) => !isEngineReady(c));
  const books = caps.includes("book-meeting");

  function go(next: number) {
    setError("");
    setStep(next);
    window.setTimeout(() => heading.current?.focus(), 0);
  }

  function next(e?: FormEvent) {
    e?.preventDefault();
    if (step === 0 && !name.trim()) return setError("A name is required.");
    if (step === 3 && books && parseMeetingMinutes(length) === null) return setError(MEETING_LENGTH_ERROR);
    if (step < STEPS.length - 1) return go(step + 1);
    void create();
  }

  async function create() {
    if (busy) return;
    setBusy(true);
    setError("");
    const id = newAgentId();
    const settings: Record<string, Record<string, unknown>> = {};
    if (books) {
      settings["book-meeting"] = { duration: parseMeetingMinutes(length) ?? 30, length: length.trim() };
    }
    const ok = await createAgent(
      { id, name: name.trim(), type: typeId, capabilities: caps, char, goal },
      Object.keys(settings).length ? settings : null,
    );
    setBusy(false);
    if (!ok) return setError(`Couldn't create ${name.trim()}. Please try again.`);
    setCreated({ id, name: name.trim() });
  }

  if (created) {
    return (
      <main className="wz">
        <header className="wz-bar">
          <span className="lp-brand">
            <Image src="/logo-mark.png" alt="" width={30} height={30} />
            <span>Add new agent</span>
          </span>
        </header>
        <div className="wz-body">
          <Image src={AGENT_CHARS[char].img} alt="" width={96} height={96} className="wz-done-avatar" />
          <h1 className="hire-title">Your agent {created.name} is now live!</h1>
          <p className="hire-text">Put {created.name} on a team to give them work in a team chat.</p>
          <div className="wz-done-actions">
            <Link href="/agents" className="lp-btn lp-btn-ghost">
              Back to agents
            </Link>
            <Link href={`/agents/${created.id}`} className="lp-btn lp-btn-primary">
              View agent
              <Icon name="arrow-right" size={16} className="lp-arr" />
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="wz">
      <header className="wz-bar">
        <span className="lp-brand">
          <Image src="/logo-mark.png" alt="" width={30} height={30} />
          <span>Add new agent</span>
        </span>
        <Link href="/agents" className="sh-iconbtn" aria-label="Close">
          <Icon name="x" size={20} />
        </Link>
      </header>

      <form className="wz-form" onSubmit={next} noValidate>
        <ol className="wz-steps" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s} className={i === step ? "is-on" : i < step ? "is-done" : ""} aria-current={i === step ? "step" : undefined}>
              <span className="wz-step-num">{i < step ? <Icon name="check" size={12} stroke={3} /> : i + 1}</span>
              <span className="wz-step-label">{s}</span>
            </li>
          ))}
        </ol>

        <div className="wz-panel">
          {step === 0 && (
            <>
              <h1 ref={heading} tabIndex={-1} className="wz-title">
                Name your agent
              </h1>
              <p className="wz-sub">This is how the agent signs its emails and shows up in chat.</p>
              <label className="lp-auth-field">
                <span>Name</span>
                <input
                  className="lp-field"
                  autoFocus
                  maxLength={60}
                  placeholder="e.g. Sam"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError("");
                  }}
                />
              </label>
            </>
          )}

          {step === 1 && (
            <>
              <h1 ref={heading} tabIndex={-1} className="wz-title">
                What kind of agent is {name.trim() || "it"}?
              </h1>
              <p className="wz-sub">Each type comes with a set of jobs. Jobs marked “soon” aren&apos;t working yet.</p>
              <div className="wz-types" role="radiogroup" aria-label="Agent type">
                {AGENT_TYPES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={typeId === t.id}
                    className={`wz-type${typeId === t.id ? " is-on" : ""}`}
                    onClick={() => setTypeId(t.id)}
                  >
                    <span className="wz-type-label">{t.label}</span>
                    <span className="wz-chips">
                      {t.id === "custom" ? (
                        <span className="wz-chip is-muted">Pick your own jobs</span>
                      ) : t.capabilities.length === 0 ? (
                        <span className="wz-chip is-muted">No jobs</span>
                      ) : (
                        t.capabilities.map((c) => (
                          <span key={c} className={`wz-chip${isEngineReady(c) ? "" : " is-soon"}`}>
                            {capLabel(c)}
                            {!isEngineReady(c) && " · soon"}
                          </span>
                        ))
                      )}
                    </span>
                  </button>
                ))}
              </div>
              {typeId === "custom" && (
                <fieldset className="wz-custom">
                  <legend>Pick the jobs</legend>
                  {CAPABILITIES.map((c) => (
                    <label key={c.id} className="wz-check">
                      <input
                        type="checkbox"
                        checked={customCaps.includes(c.id)}
                        onChange={(e) =>
                          setCustomCaps((prev) =>
                            e.target.checked ? [...prev, c.id] : prev.filter((x) => x !== c.id),
                          )
                        }
                      />
                      {c.label}
                      {!c.runs && <span className="wz-chip is-soon">soon</span>}
                    </label>
                  ))}
                </fieldset>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <h1 ref={heading} tabIndex={-1} className="wz-title">
                How should {name.trim() || "it"} look?
              </h1>
              <p className="wz-sub">Pick a look for chat and the dashboard.</p>
              <div className="wz-looks" role="radiogroup" aria-label="Appearance">
                {AGENT_CHARS.map((c, i) => (
                  <button
                    key={c.name}
                    type="button"
                    role="radio"
                    aria-checked={char === i}
                    aria-label={c.name}
                    className={`wz-look${char === i ? " is-on" : ""}`}
                    onClick={() => setChar(i)}
                  >
                    <Image src={c.img} alt="" width={112} height={112} />
                    <span>{c.name}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h1 ref={heading} tabIndex={-1} className="wz-title">
                Settings
              </h1>
              <p className="wz-sub">You can change these later on the agent&apos;s page.</p>
              {caps.includes("scrape") && (
                <p className="wz-note">
                  <Icon name="search" size={16} />
                  {name.trim() || "This agent"} searches the public web (Facebook, Reddit, X and LinkedIn) for leads.
                  You say what to look for in the team chat.
                </p>
              )}
              {soonCaps.length > 0 && (
                <p className="wz-note is-soon">
                  <Icon name="clock" size={16} />
                  Coming soon: {soonCaps.map(capLabel).join(" and ")}. The agent keeps{" "}
                  {soonCaps.length === 1 ? "this job" : "these jobs"}, and {soonCaps.length === 1 ? "it starts" : "they start"}{" "}
                  working when ready.
                </p>
              )}
              {books && (
                <label className="lp-auth-field">
                  <span>Meeting length</span>
                  <input
                    className="lp-field"
                    value={length}
                    placeholder="30 min"
                    onChange={(e) => {
                      setLength(e.target.value);
                      setError("");
                    }}
                    aria-describedby="len-hint"
                  />
                  <span id="len-hint" className="wz-hint">
                    Between 5 minutes and 8 hours, for example 30 min or 1 hour.
                  </span>
                </label>
              )}
              {!caps.includes("scrape") && soonCaps.length === 0 && !books && (
                <p className="wz-note">
                  <Icon name="check" size={16} />
                  Nothing to set for this type. Continue to the last step.
                </p>
              )}
            </>
          )}

          {step === 4 && (
            <>
              <h1 ref={heading} tabIndex={-1} className="wz-title">
                What&apos;s {name.trim() || "the agent"}&apos;s goal?
              </h1>
              <p className="wz-sub">One sentence. Only the first sentence is saved.</p>
              <label className="lp-auth-field">
                <span>Goal</span>
                <textarea
                  className="lp-field wz-textarea"
                  rows={4}
                  maxLength={600}
                  placeholder="e.g. Find 20 HR managers at hospitals in Manila every week."
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                />
              </label>
            </>
          )}

          {error && (
            <p className="lp-auth-error" role="alert">
              <Icon name="alert" size={15} />
              {error}
            </p>
          )}
        </div>

        <div className="wz-actions">
          {step > 0 ? (
            <button type="button" className="lp-btn lp-btn-ghost" onClick={() => go(step - 1)} disabled={busy}>
              Back
            </button>
          ) : (
            <span />
          )}
          <button type="submit" className="lp-btn lp-btn-primary" disabled={busy}>
            {step < STEPS.length - 1 ? "Continue" : busy ? "Creating…" : "Create agent"}
          </button>
        </div>
      </form>
    </main>
  );
}
