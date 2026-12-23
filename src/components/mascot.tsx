"use client";

import { useEffect, useId, useRef } from "react";

import { ChristmasCap, SnowDrift, Snowfall } from "@/components/mascot-christmas";
import { useChristmas } from "@/lib/use-christmas";
import { cn } from "@/lib/utils";

import styles from "./mascot.module.css";

export function Mascot({ className, size = 20 }: {
  className?: string;
  size?: number;
}) {
  const id = useId();
  const christmas = useChristmas();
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
        eyes?.style.setProperty("transform", `translate(${2.8 * dx / distance}px, ${3.8 * dy / distance}px)`);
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
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={cn("overflow-visible", styles.mascot, className)}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${id}-body`} gradientUnits="userSpaceOnUse" cx="42" cy="46" r="70">
          <stop stopColor="#6d92ff" />
          <stop offset="0.5" stopColor="#2f59df" />
          <stop offset="1" stopColor="#1b369f" />
        </radialGradient>
        <radialGradient id={`${id}-shine`}>
          <stop stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-glow`}>
          <stop stopColor="#a3bbff" stopOpacity="0.7" />
          <stop offset="1" stopColor="#a3bbff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-eye`} x2="0" y2="1">
          <stop offset="0.45" stopColor="#fff" />
          <stop offset="1" stopColor="#c3d2ff" />
        </linearGradient>
        <clipPath id={`${id}-tile`}>
          <rect width="100" height="100" rx="25" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-tile)`}>
        <rect width="100" height="100" className="fill-white dark:fill-[#0c0c0e]" />
        <rect
          x="1.5" y="1.5" width="97" height="97" rx="23.5"
          fill="none" strokeWidth="3"
          className="stroke-black/15 dark:stroke-white/20"
        />
        {christmas ? <Snowfall /> : null}
        <g className={styles.body}>
          <g>
            <path d="M6 56C9 36 11 24 19 22C27 20 36 29 44 44Z" fill={`url(#${id}-body)`} />
            <path d="M17 48C15 36 16 28 20 27C25 26.5 31 33 36 42Z" fill="#a3bbff" />
          </g>
          <g className={styles.ear}>
            <path d="M94 54C92 34 90 22 82 20C74 18 65 27 58 43Z" fill={`url(#${id}-body)`} />
            <path d="M85 47C87 34 86 26 81 25C76 25 70 32 65 41Z" fill="#a3bbff" />
          </g>
          <path d="M-6 112V84C-6 52 18 34 48 32C80 30 106 50 106 82V112Z" fill={`url(#${id}-body)`} />
          <ellipse cx="34" cy="43" rx="22" ry="7.5" fill={`url(#${id}-shine)`} transform="rotate(-16 34 43)" />
          <ellipse cx="50" cy="103" rx="46" ry="15" fill={`url(#${id}-glow)`} />
          <g transform="rotate(-6 53 62)">
            <g className={styles.eyes} fill={`url(#${id}-eye)`}>
              <ellipse cx="38" cy="62" rx="7.8" ry="11" />
              <ellipse cx="68" cy="62" rx="7.8" ry="11" />
              <g ref={gaze} className={styles.gaze} fill="#0b0d14">
                <ellipse cx="38.5" cy="62.5" rx="4.6" ry="6.8" />
                <ellipse cx="67.5" cy="62.5" rx="4.6" ry="6.8" />
                <circle cx="37" cy="59.5" r="1.7" fill="#fff" />
                <circle cx="66" cy="59.5" r="1.7" fill="#fff" />
              </g>
            </g>
            <path d="M46.5 75.5Q50 80 53 75.5Q56 80 59.5 75.5" fill="none" stroke="#0f1f66" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
      </g>
      {christmas ? (
        <>
          <g className={styles.body}>
            <ChristmasCap id={id} />
          </g>
          <g clipPath={`url(#${id}-tile)`}>
            <Snowfall front />
            <SnowDrift id={id} />
          </g>
        </>
      ) : null}
    </svg>
  );
}
