"use client";

import type { CSSProperties } from "react";

import { LivingScene } from "../living-scene";

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

type Building = { x: number; w: number; h: number; windows: { x: number; y: number; t: number }[] };

function buildTown() {
  const random = seeded(5);
  const buildings: Building[] = [];
  let x = 560;
  while (x < 1600) {
    const w = 70 + random() * 90;
    const h = 160 + random() * 300;
    const windows: Building["windows"] = [];
    for (let wy = 900 - h + 26; wy < 860; wy += 38) {
      for (let wx = x + 14; wx < x + w - 22; wx += 26) {
        if (random() > 0.35) windows.push({ x: wx, y: wy, t: random() });
      }
    }
    buildings.push({ x, w, h, windows });
    x += w + 6 + random() * 14;
  }
  return buildings;
}

const town = buildTown();

const starShadow = (() => {
  const random = seeded(19);
  return Array.from({ length: 60 }, () => {
    const x = random() * 100;
    const y = random() * 30;
    return `${x.toFixed(2)}cqw ${y.toFixed(2)}cqw 0 0.1cqw rgb(255 250 235 / ${(0.4 + random() * 0.6).toFixed(2)})`;
  }).join(",");
})();

const css = `
.dn-sky {
  inset: 0;
  transition: opacity 1.4s var(--ls-ease);
}
.dn-day { background: linear-gradient(180deg, #7fb8f0 0%, #b9dcf5 55%, #fde7c6 100%); }
.dn-dusk { background: linear-gradient(180deg, #2b2f6b 0%, #8a4f7d 50%, #f39a62 85%, #ffd39a 100%); opacity: 0; }
.dn-night { background: linear-gradient(180deg, #050816 0%, #111a3a 60%, #2a2f55 100%); opacity: 0; }
.dn-sun {
  left: 30%;
  top: 30%;
  width: 9cqw;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(closest-side, #fff7dc, #ffd68a 60%, rgb(255 200 120 / 0));
  box-shadow: 0 0 6cqw 2cqw rgb(255 220 150 / 0.45);
  transition: transform 1.6s var(--ls-ease), opacity 1.2s var(--ls-ease);
}
.dn-stars {
  top: 0;
  left: 0;
  width: 0.01px;
  height: 0.01px;
  box-shadow: ${starShadow};
  opacity: 0;
  transition: opacity 1.6s var(--ls-ease);
}
.dn-town { inset: 0; width: 100%; height: 100%; }
.dn-building { fill: #2c3550; transition: fill 1.4s var(--ls-ease); }
.dn-window {
  fill: #ffcf7a;
  opacity: 0;
  transition: opacity 0.35s var(--ls-ease);
  transition-delay: calc(var(--t) * 1.2s);
}

.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .dn-dusk,
.ls-card[data-phase="hold"] .dn-dusk { opacity: 1; }
.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .dn-sun { transform: translateY(14cqw); }
.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .dn-window[data-early] { opacity: 1; }
.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .dn-building { fill: #1d2340; }

.ls-card[data-phase="hold"] .dn-night { opacity: calc(var(--ls-hold) * 0.9); transition: none; }
.ls-card[data-phase="hold"] .dn-stars { opacity: var(--ls-hold); transition: none; }
.ls-card[data-phase="hold"] .dn-sun { transform: translateY(calc(14cqw + var(--ls-hold) * 20cqw)); transition: none; }
.ls-card[data-phase="hold"] .dn-window {
  opacity: clamp(0, calc((var(--ls-hold) - var(--t)) * 8), 1);
  transition: none;
}

.ls-card[data-phase="lit"] .dn-night { opacity: 1; }
.ls-card[data-phase="lit"] .dn-dusk { opacity: 0.35; }
.ls-card[data-phase="lit"] .dn-stars { opacity: 1; }
.ls-card[data-phase="lit"] .dn-sun { transform: translateY(40cqw); opacity: 0; }
.ls-card[data-phase="lit"] .dn-building { fill: #121731; }
.ls-card[data-phase="lit"] .dn-window { opacity: 1; }

@media (prefers-reduced-motion: reduce) {
  .dn-sky, .dn-sun, .dn-stars, .dn-building, .dn-window { transition-duration: 0.2s !important; transition-delay: 0s !important; }
  .dn-sun { display: none; }
}
`;

export default function DayToNight() {
  return (
    <LivingScene scene="town">
      <>
        <style href="living-scene-day-to-night" precedence="default">
          {css}
        </style>
        <div className="dn-sky dn-day" />
        <div className="dn-sky dn-dusk" />
        <div className="dn-sky dn-night" />
        <div className="dn-stars" />
        <div className="dn-sun" />
        <svg className="dn-town" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
          {town.map((building, b) => (
            <g key={b}>
              <rect className="dn-building" x={building.x} y={900 - building.h} width={building.w} height={building.h} />
              {building.windows.map((window, w) => (
                <rect
                  key={w}
                  className="dn-window"
                  x={window.x}
                  y={window.y}
                  width={12}
                  height={18}
                  rx={1.5}
                  data-early={window.t < 0.25 || undefined}
                  style={{ "--t": (window.t * 0.9).toFixed(3) } as CSSProperties}
                />
              ))}
            </g>
          ))}
        </svg>
      </>
    </LivingScene>
  );
}
