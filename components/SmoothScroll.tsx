"use client";

import { useEffect } from "react";
import Lenis from "lenis";

// ---------------------------------------------------------------------------
// SmoothScroll — Lenis-powered inertial wheel scrolling for the whole app.
//
// - Disabled entirely under prefers-reduced-motion (native scroll remains).
// - Touch devices keep their native scroll (smoothWheel only).
// - rAF loop pauses when the tab is hidden; everything torn down on unmount.
// ---------------------------------------------------------------------------

export function SmoothScroll({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    if (reduced || coarse) return;

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 1.6,
    });

    let raf = 0;
    let active = false;

    const loop = (time: number) => {
      lenis.raf(time);
      if (lenis.isScrolling && !document.hidden) {
        raf = requestAnimationFrame(loop);
      } else {
        active = false;
        raf = 0;
      }
    };

    const kick = () => {
      if (!active && !document.hidden) {
        active = true;
        raf = requestAnimationFrame(loop);
      }
    };

    window.addEventListener("wheel", kick, { passive: true });
    window.addEventListener("keydown", kick, { passive: true });
    lenis.on("scroll", kick);

    const onVisibility = () => {
      if (document.hidden && active) {
        active = false;
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("wheel", kick);
      window.removeEventListener("keydown", kick);
      document.removeEventListener("visibilitychange", onVisibility);
      lenis.destroy();
    };
  }, []);

  return <>{children}</>;
}
