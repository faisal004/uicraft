"use client";

import { useChristmas } from "@/lib/use-christmas";

import styles from "./christmas-lights.module.css";

const STRANDS = 36;
const bulbs = [
  { x: 16, y: 4.6, tilt: 8, color: "#ff4d4d", delay: 0 },
  { x: 48, y: 9.5, tilt: 3, color: "#ffc53d", delay: -1.2 },
  { x: 80, y: 11, tilt: 0, color: "#3ddc84", delay: -0.6 },
  { x: 112, y: 9.5, tilt: -3, color: "#5b8cff", delay: -1.8 },
  { x: 144, y: 4.6, tilt: -8, color: "#ff7ad9", delay: -0.9 },
];

/** Hangs from the bottom edge of the nearest positioned parent. */
export function ChristmasLights() {
  if (!useChristmas()) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full flex h-5 overflow-x-clip">
      {Array.from({ length: STRANDS }, (_, strand) => (
        <svg key={strand} viewBox="0 0 160 28" width="112" height="19.6" className="shrink-0 overflow-visible">
          <path d="M0 0Q80 22 160 0" fill="none" strokeWidth="1.2" className="stroke-emerald-900 dark:stroke-emerald-700" />
          {bulbs.map(({ x, y, tilt, color, delay }) => (
            <g key={x} transform={`translate(${x} ${y}) rotate(${tilt})`}>
              <rect x="-1.8" y="-1" width="3.6" height="3.6" rx="0.8" className="fill-emerald-900 dark:fill-emerald-700" />
              <path d="M-1.8 2.6C-4.4 6 -3 10 0 12.4C3 10 4.4 6 1.8 2.6Z" fill={color} fillOpacity="0.35" />
              <g className={styles.lit} style={{ animationDelay: `${delay}s` }}>
                <circle cy="7" r="10" fill={color} fillOpacity="0.1" />
                <circle cy="7" r="7" fill={color} fillOpacity="0.18" />
                <path d="M-1.8 2.6C-4.4 6 -3 10 0 12.4C3 10 4.4 6 1.8 2.6Z" fill={color} />
                <ellipse cx="-1" cy="6" rx="0.8" ry="1.7" fill="#fff" fillOpacity="0.8" />
              </g>
            </g>
          ))}
        </svg>
      ))}
    </div>
  );
}
