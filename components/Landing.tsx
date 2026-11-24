"use client";

import { useRef, useState } from "react";
import FinalCta from "./landing/FinalCta";
import Footer from "./landing/Footer";
import Hero from "./landing/Hero";
import HowItWorks from "./landing/HowItWorks";
import Inbox from "./landing/Inbox";
import Loader from "./landing/Loader";
import Nav from "./landing/Nav";
import Plans from "./landing/Plans";
import Rules from "./landing/Rules";
import Team from "./landing/Team";
import Trust from "./landing/Trust";
import type { OnAuth } from "./landing/types";
import { useLandingMotion } from "./landing/useLandingMotion";

type Props = {
  showLoader: boolean;
  onLoaderDone: () => void;
  onAuth: OnAuth;
};

export default function Landing({ showLoader, onLoaderDone, onAuth }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(!showLoader);
  const [loaderGone, setLoaderGone] = useState(!showLoader);

  useLandingMotion(root, ready);

  return (
    <div className="lp" ref={root}>
      <div className="lp-progress" aria-hidden="true" />
      {!loaderGone && (
        <Loader
          onLeave={() => setReady(true)}
          onDone={() => {
            setLoaderGone(true);
            onLoaderDone();
          }}
        />
      )}
      <Nav onAuth={onAuth} />
      <main>
        <Hero onAuth={onAuth} ready={ready} />
        <Team />
        <HowItWorks />
        <Inbox />
        <Rules />
        <Trust />
        <Plans onAuth={onAuth} />
        <FinalCta onAuth={onAuth} />
      </main>
      <Footer />
    </div>
  );
}
