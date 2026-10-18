"use client";

import { useRef } from "react";

// SpotlightCard (reactbits.dev pattern) — a radial spotlight tracks the
// cursor across the card surface.

export function SpotlightCard({
  children,
  className = "",
  spotlightColor = "rgba(22, 163, 74, 0.14)",
}: {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  function onMove(event: React.MouseEvent<HTMLDivElement>) {
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    node.style.setProperty("--fws-spot-x", `${(((event.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`);
    node.style.setProperty("--fws-spot-y", `${(((event.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`);
    node.style.setProperty("--fws-spot-opacity", "1");
  }

  function onLeave() {
    ref.current?.style.setProperty("--fws-spot-opacity", "0");
  }

  return (
    <div
      ref={ref}
      className={`fws-spotlight-card relative overflow-hidden ${className}`}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      style={{
        ["--fws-spot-x" as string]: "50%",
        ["--fws-spot-y" as string]: "0%",
        ["--fws-spot-color" as string]: spotlightColor,
        ["--fws-spot-opacity" as string]: 0,
      }}
    >
      {children}
    </div>
  );
}
