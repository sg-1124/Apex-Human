"use client";

import { useEffect, type RefObject } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/**
 * Landing page motion: scroll progress bar, reveal-on-scroll for [data-reveal],
 * and the hero demo tilt that flattens over the first 520 px of scroll.
 * Does nothing when the visitor asks for reduced motion.
 */
export function useLandingMotion(root: RefObject<HTMLElement>, ready: boolean) {
  useEffect(() => {
    if (!ready || !root.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    gsap.registerPlugin(ScrollTrigger);

    const ctx = gsap.context(() => {
      gsap.to(".lp-progress", {
        scaleX: 1,
        ease: "none",
        scrollTrigger: { start: 0, end: "max", scrub: 0.3 },
      });

      gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
        gsap.from(el, {
          autoAlpha: 0,
          y: 28,
          duration: 0.9,
          ease: "power3.out",
          delay: Number(el.dataset.delay || 0),
          clearProps: "transform,opacity,visibility",
          scrollTrigger: { trigger: el, start: "top 90%", once: true },
        });
      });

      gsap.fromTo(
        ".lp-mock",
        { rotateX: 16, scale: 0.94, transformPerspective: 1600 },
        {
          rotateX: 0,
          scale: 1,
          ease: "none",
          scrollTrigger: { start: 0, end: 520, scrub: 0.5 },
        },
      );
    }, root);

    return () => ctx.revert();
  }, [ready, root]);
}
