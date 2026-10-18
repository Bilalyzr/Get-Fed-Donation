"use client";

import { useEffect, useRef, useState } from "react";

// CountUp (reactbits.dev pattern) — number animates from 0 to value on view.
// IntersectionObserver starts the animation, with a synchronous in-viewport
// fallback so numbers can never stay stuck at 0 in throttled webviews.

export function CountUp({
  value,
  duration = 1.6,
  decimals = 0,
  suffix = "",
  prefix = "",
  className = "",
}: {
  value: number;
  duration?: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(0);
  const started = useRef(false);

  const prevValue = useRef(0);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    let rafId = 0;

    function animateTo(targetVal: number) {
      const fromVal = prevValue.current;
      prevValue.current = targetVal;
      if (fromVal === targetVal) {
        setDisplay(targetVal);
        return;
      }
      const start = performance.now();
      const tick = (now: number) => {
        const progress = Math.min((now - start) / (duration * 1000), 1);
        const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
        setDisplay(fromVal + (targetVal - fromVal) * eased);
        if (progress < 1) {
          rafId = requestAnimationFrame(tick);
        } else {
          setDisplay(targetVal);
        }
      };
      rafId = requestAnimationFrame(tick);
    }

    if (started.current) {
      animateTo(value);
      return () => cancelAnimationFrame(rafId);
    }

    function runInitial() {
      if (started.current) return;
      started.current = true;
      animateTo(value);
    }

    // Fallback: already within the viewport on mount → run immediately.
    const rect = node.getBoundingClientRect();
    const inViewport =
      rect.top < window.innerHeight * 0.95 && rect.bottom > 0;
    if (inViewport) {
      runInitial();
      return () => cancelAnimationFrame(rafId);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          runInitial();
          observer.disconnect();
        }
      },
      { threshold: 0.3 }
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [value, duration]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {prefix}
      {display.toLocaleString("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}
      {suffix}
    </span>
  );
}
