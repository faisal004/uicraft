"use client";

import { useEffect, useId, useRef } from "react";

import styles from "./mascot.module.css";

export function Mascot({ className, size = 20 }: {
  className?: string;
  size?: number;
}) {
  const id = useId();
  const root = useRef<SVGSVGElement>(null);
  const gaze = useRef<SVGGElement>(null);

  useEffect(() => {
    const face = root.current;
    const eyes = gaze.current;
    if (!face || !eyes) return;

    const canTrack = window.matchMedia("(any-pointer: fine) and (prefers-reduced-motion: no-preference)");
    let frame = 0;
    let pointerX = 0;
    let pointerY = 0;

    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      eyes?.style.removeProperty("transform");
    }

    function follow(event: PointerEvent) {
      if (!canTrack.matches || event.pointerType === "touch") return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (frame) return;

      frame = requestAnimationFrame(() => {
        frame = 0;
        const bounds = face?.getBoundingClientRect();
        if (!bounds?.width) return;
        const dx = pointerX - bounds.left - bounds.width / 2;
        const dy = pointerY - bounds.top - bounds.height / 2;
        const distance = Math.max(32, Math.hypot(dx, dy));
        eyes?.style.setProperty("transform", `translate(${1.45 * dx / distance}px, ${1.25 * dy / distance}px)`);
      });
    }

    function leave(event: PointerEvent) {
      if (!event.relatedTarget) reset();
    }

    window.addEventListener("pointermove", follow, { passive: true });
    window.addEventListener("pointerout", leave, { passive: true });
    window.addEventListener("blur", reset);
    canTrack.addEventListener("change", reset);
    return () => {
      reset();
      window.removeEventListener("pointermove", follow);
      window.removeEventListener("pointerout", leave);
      window.removeEventListener("blur", reset);
      canTrack.removeEventListener("change", reset);
    };
  }, []);

  return (
    <svg
      ref={root}
      viewBox="0 0 16 16"
      width={size}
      height={size}
      className={className}
      style={{ isolation: "isolate" }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-rim`} x2="0" y2="1">
          <stop stopColor="#a2bdff" />
          <stop offset="1" stopColor="#213fb0" />
        </linearGradient>
        <filter id={`${id}-grain`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="3" stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
          <feComposite in2="SourceAlpha" operator="in" />
        </filter>
      </defs>
      <rect x="0.4" y="0.4" width="15.2" height="15.2" rx="4.25" fill="#2f59df" stroke="#1f2f9e" strokeWidth="0.8" />
      <rect
        x="1.15" y="1.15" width="13.7" height="13.7" rx="3.5"
        filter={`url(#${id}-grain)`}
        opacity="0.85"
        style={{ mixBlendMode: "overlay" }}
      />
      <rect x="1.15" y="1.15" width="13.7" height="13.7" rx="3.5" fill="none" stroke={`url(#${id}-rim)`} strokeWidth="0.65" />
      <g ref={gaze} className={styles.gaze}>
        <g className={styles.eyes} fill="#f8faff">
          <ellipse cx="5.9" cy="7.5" rx="1.34" ry="2.5" />
          <ellipse cx="10.1" cy="7.5" rx="1.34" ry="2.5" />
        </g>
      </g>
    </svg>
  );
}
