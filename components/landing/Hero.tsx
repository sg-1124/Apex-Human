"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";
import { HERO_EMAIL_ERROR, SIGNUP_EMAIL_KEY, isValidEmail, normalizeEmail } from "@/lib/landing/email";
import HeroDemo from "./HeroDemo";
import Icon from "./Icon";
import type { OnAuth } from "./types";

export default function Hero({ onAuth, ready }: { onAuth: OnAuth; ready: boolean }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!isValidEmail(email)) {
      setError(HERO_EMAIL_ERROR);
      return;
    }
    try {
      sessionStorage.setItem(SIGNUP_EMAIL_KEY, normalizeEmail(email));
    } catch {
      // Storage can be blocked. Sign-up still opens; the email is typed again there.
    }
    onAuth("signup");
  }

  return (
    <section className="lp-hero" id="top">
      <div className="lp-wrap lp-hero-copy">
        <div className="lp-trust" data-reveal>
          <span className="lp-faces" aria-hidden="true">
            {[1, 2, 3, 4].map((i) => (
              <Image key={i} src={`/landing/face${i}.jpg`} alt="" width={26} height={26} />
            ))}
          </span>
          Trusted by 1,200+ sales teams
        </div>

        <h1 className="lp-display" data-reveal data-delay="0.06">
          An AI sales team that works for you <em>in chat</em>
        </h1>

        <p className="lp-hero-sub" data-reveal data-delay="0.12">
          Your agents find leads, check that they fit, write the first email and book the meeting. You approve
          each step, and nothing goes out until you say so.
        </p>

        <form className="lp-capture-wrap" onSubmit={submit} noValidate data-reveal data-delay="0.18">
          <div className={`lp-capture${error ? " has-error" : ""}`}>
            <label htmlFor="hero-email" className="sr-only">
              Work email
            </label>
            <input
              id="hero-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError("");
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "hero-email-error" : "hero-email-note"}
            />
            <button type="submit" className="lp-btn lp-btn-primary">
              Get started
              <Icon name="arrow-right" size={16} className="lp-arr" />
            </button>
          </div>
          {error ? (
            <p id="hero-email-error" className="lp-capture-msg is-error" role="alert">
              <Icon name="alert" size={14} />
              {error}
            </p>
          ) : (
            <p id="hero-email-note" className="lp-capture-msg">
              <Icon name="shield" size={14} />
              Nothing goes out until you approve it.
            </p>
          )}
        </form>
      </div>

      <div className="lp-wrap lp-stage" data-reveal data-delay="0.24">
        <HeroDemo run={ready} />
      </div>
    </section>
  );
}
