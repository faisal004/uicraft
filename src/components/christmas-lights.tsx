"use client";

import { Fragment, useEffect, useState } from "react";

import { useChristmas } from "@/lib/use-christmas";
import { cn } from "@/lib/utils";

import styles from "./christmas-lights.module.css";

const STRANDS = 36;
/** Where each bulb hangs from its strand, in the strand's 160px-wide drawing. */
const SOCKETS = [
  { x: 16, y: 2.9 },
  { x: 48, y: 6.7 },
  { x: 80, y: 8 },
  { x: 112, y: 6.7 },
  { x: 144, y: 2.9 },
];
/** Glass colours: the lit centre, the glass itself and its deep edge. */
const GLASS = [
  { hot: "#ffd9cf", color: "#ff3b30", deep: "#a80f12" },
  { hot: "#fff6d6", color: "#ffb627", deep: "#b86a00" },
  { hot: "#d9ffe4", color: "#22c55e", deep: "#0b6b32" },
  { hot: "#dbe8ff", color: "#3b7bff", deep: "#1238a8" },
  { hot: "#ffe0f5", color: "#ff5cc4", deep: "#a3176f" },
];
const ENVELOPE = "M-2.5 7C-2.6 9.6-6.2 11-6.2 15.6A6.2 6.2 0 0 0 6.2 15.6C6.2 11 2.6 9.6 2.5 7Z";
const FILAMENT = "M-1.1 7.5L-2.4 14.2L-1.2 12.6L0 14.2L1.2 12.6L2.4 14.2L1.1 7.5";

/** The cup hook holding the wire up where two strands meet. */
const CUP_HOOK = "M-2 -5V-0.3A2 2 0 0 0 2 -0.3V-1.5";

type Blink = { className: string; animationDuration: string; animationDelay: string };

/** Ways the string can blink, given a bulb's place along it. All stay well under three flashes a second. */
const PATTERNS: ((index: number, pace: number) => Blink)[] = [
  // Every third bulb, chasing along the string.
  (index, pace) => ({ className: styles.chase, animationDuration: `${1.8 * pace}s`, animationDelay: `${(-(index % 3) / 3) * 1.8 * pace}s` }),
  // Odd and even bulbs take turns.
  (index, pace) => ({ className: styles.turns, animationDuration: `${2.4 * pace}s`, animationDelay: `${(-(index % 2) / 2) * 2.4 * pace}s` }),
  // A slow wave of light.
  (index, pace) => ({ className: styles.wave, animationDuration: `${3.4 * pace}s`, animationDelay: `${((index % 15) / 15) * 3.4 * pace - 10}s` }),
  // One colour after another.
  (index, pace) => ({ className: styles.chase, animationDuration: `${3.6 * pace}s`, animationDelay: `${(-(index % 5) / 5) * 3.6 * pace}s` }),
  // Each bulb twinkles on its own.
  (_, pace) => {
    const duration = (1.8 + Math.random() * 3) * pace;
    return { className: styles.twinkle, animationDuration: `${duration}s`, animationDelay: `${-Math.random() * duration}s` };
  },
  // All lit, with a dark gap running the other way.
  (index, pace) => ({ className: styles.gap, animationDuration: `${2.6 * pace}s`, animationDelay: `${((index % 8) / 8) * 2.6 * pace - 8}s` }),
];

/** A new colour order and blink for every page load, never the same blink twice in a row. */
function hangLights() {
  let previous = -1;
  try {
    previous = Number(sessionStorage.getItem("christmas-lights") ?? -1);
  } catch {}
  const choices = PATTERNS.map((_, index) => index).filter((index) => index !== previous);
  const chosen = choices[Math.floor(Math.random() * choices.length)];
  const pace = 0.85 + Math.random() * 0.45;
  const colors = GLASS.map((_, index) => ({ index, order: Math.random() })).sort((a, b) => a.order - b.order);
  return {
    chosen,
    bulbs: Array.from({ length: STRANDS * SOCKETS.length }, (_, index) => ({ glass: colors[index % colors.length].index, blink: PATTERNS[chosen](index, pace) })),
  };
}

/** String lights along the bottom edge of the nearest positioned parent. The wire hangs from hooks; a bulb swings when the pointer brushes it. */
export function ChristmasLights() {
  return useChristmas() ? <LightString /> : null;
}

function LightString() {
  const [{ chosen, bulbs }] = useState(hangLights);
  useEffect(() => {
    try {
      sessionStorage.setItem("christmas-lights", String(chosen));
    } catch {}
  }, [chosen]);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full flex h-7 overflow-x-clip">
      <svg className="absolute size-0">
        <defs>
          <linearGradient id="bulb-brass" x2="1">
            <stop stopColor="#7a5a1e" />
            <stop offset="0.35" stopColor="#f3d58a" />
            <stop offset="1" stopColor="#6b4c14" />
          </linearGradient>
          {GLASS.map(({ hot, color, deep }, index) => (
            <Fragment key={color}>
              <radialGradient id={`bulb-off-${index}`} cx="0.38" cy="0.5" r="0.75">
                <stop stopColor={color} stopOpacity="0.55" />
                <stop offset="1" stopColor={deep} stopOpacity="0.95" />
              </radialGradient>
              <radialGradient id={`bulb-on-${index}`} cx="0.5" cy="0.5" r="0.6">
                <stop stopColor="#fff" />
                <stop offset="0.28" stopColor={hot} />
                <stop offset="0.7" stopColor={color} />
                <stop offset="1" stopColor={color} />
              </radialGradient>
              <radialGradient id={`bulb-glow-${index}`}>
                <stop stopColor={color} stopOpacity="0.55" />
                <stop offset="0.45" stopColor={color} stopOpacity="0.2" />
                <stop offset="1" stopColor={color} stopOpacity="0" />
              </radialGradient>
            </Fragment>
          ))}
        </defs>
      </svg>
      {Array.from({ length: STRANDS }, (_, strand) => (
        <svg key={strand} viewBox="0 0 160 40" className="h-[27px] w-[108px] shrink-0 overflow-visible">
          <path d="M0 0Q80 16 160 0" fill="none" strokeWidth="1.8" className="stroke-emerald-950 dark:stroke-emerald-800" />
          <path d="M0 -0.5Q80 15.5 160 -0.5" fill="none" strokeWidth="0.5" className="stroke-emerald-600/70 dark:stroke-emerald-500/60" />
          <path d={CUP_HOOK} fill="none" stroke="#5f656e" strokeWidth="1.3" strokeLinecap="round" />
          <path d={CUP_HOOK} fill="none" stroke="#dfe4ea" strokeWidth="0.5" strokeLinecap="round" />
          {SOCKETS.map(({ x, y }, socket) => {
            const { glass, blink: { className, ...timing } } = bulbs[strand * SOCKETS.length + socket];
            return (
              <g key={x} transform={`translate(${x} ${y})`} className={styles.bulb}>
                <g className={styles.swing}>
                  <path d={ENVELOPE} fill={`url(#bulb-off-${glass})`} />
                  <path d={FILAMENT} fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="0.5" strokeLinejoin="round" />
                  <g className={cn(styles.light, className)} style={timing}>
                    <circle cy="15" r="17" fill={`url(#bulb-glow-${glass})`} pointerEvents="none" />
                    <path d={ENVELOPE} fill={`url(#bulb-on-${glass})`} />
                    <path d={FILAMENT} fill="none" stroke="#fffbe8" strokeWidth="0.9" strokeLinejoin="round" />
                  </g>
                  {/* Reflections on the glass, over the light. */}
                  <path d="M-4.4 16.2C-4.7 13.6-3.4 12.2-2.5 10.8" fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="1.1" strokeLinecap="round" />
                  <path d="M4.6 17.2C4.1 18.9 3 19.9 1.6 20.4" fill="none" stroke="#fff" strokeOpacity="0.4" strokeWidth="0.7" strokeLinecap="round" />
                  {/* The screw base in its socket. */}
                  <rect x="-2.7" y="3.6" width="5.4" height="3.8" rx="0.6" fill="url(#bulb-brass)" />
                  <path d="M-2.7 5L2.7 4.6M-2.7 6.4L2.7 6" stroke="#5a3f0f" strokeWidth="0.5" />
                  <path d="M-2.4 -1.4H2.4L3.3 4H-3.3Z" className="fill-emerald-950 dark:fill-emerald-800" />
                </g>
              </g>
            );
          })}
        </svg>
      ))}
    </div>
  );
}
