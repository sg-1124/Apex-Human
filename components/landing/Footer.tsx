"use client";

import Image from "next/image";

const LINKS = ["Product", "Privacy", "Terms", "Contact"];

export default function Footer() {
  return (
    <footer className="lp-footer">
      <div className="lp-wrap lp-footer-inner">
        <div className="lp-footer-brand">
          <Image src="/logo-mark.png" alt="" width={28} height={28} />
          <span className="lp-copy">© 2026 Agentic Sales Team</span>
        </div>
        <nav className="lp-footer-links" aria-label="Footer">
          {LINKS.map((l) => (
            <a key={l} href="#" onClick={(e) => e.preventDefault()}>
              {l}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  );
}
