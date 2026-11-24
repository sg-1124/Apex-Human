"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import Icon from "./Icon";
import type { OnAuth } from "./types";

const LINKS: [string, string][] = [
  ["#agents", "Agents"],
  ["#how", "How it works"],
  ["#control", "Control"],
  ["#plans", "Plans"],
];

export default function Nav({ onAuth }: { onAuth: OnAuth }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`lp-nav${scrolled ? " is-scrolled" : ""}`}>
      <div className="lp-wrap lp-nav-inner">
        <a href="#top" className="lp-brand" aria-label="Agentic Sales Team, back to top">
          <Image src="/logo-mark.png" alt="" width={32} height={32} priority />
          <span>Agentic Sales Team</span>
        </a>
        <nav className="lp-navlinks" aria-label="Main">
          {LINKS.map(([href, label]) => (
            <a key={href} href={href}>
              {label}
            </a>
          ))}
        </nav>
        <div className="lp-nav-actions">
          <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={() => onAuth("login")}>
            Log in
          </button>
          <button type="button" className="lp-btn lp-btn-primary lp-btn-sm" onClick={() => onAuth("signup")}>
            Get started
            <Icon name="arrow-right" size={16} className="lp-arr" />
          </button>
        </div>
      </div>
    </header>
  );
}
