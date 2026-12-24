"use client";

import type { CSSProperties } from "react";

import { LivingScene } from "../living-scene";

type Branch = { d: string; width: number };
type Blossom = { x: number; y: number; r: number; t: number; hue: number };

function growTree() {
  let state = 31;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const branches: Branch[] = [];
  const blossoms: Blossom[] = [];

  const grow = (x: number, y: number, angle: number, length: number, width: number, depth: number) => {
    const x2 = x + Math.cos(angle) * length;
    const y2 = y + Math.sin(angle) * length;
    const bend = (random() - 0.5) * length * 0.3;
    const cx = (x + x2) / 2 + Math.cos(angle + Math.PI / 2) * bend;
    const cy = (y + y2) / 2 + Math.sin(angle + Math.PI / 2) * bend;
    branches.push({ d: `M${x.toFixed(1)} ${y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`, width });
    if (depth >= 4) {
      const count = 3 + Math.floor(random() * 3);
      for (let i = 0; i < count; i++) {
        blossoms.push({
          x: x2 + (random() - 0.5) * 46,
          y: y2 + (random() - 0.5) * 40,
          r: 10 + random() * 9,
          t: 0,
          hue: random(),
        });
      }
      return;
    }
    const splits = depth < 2 ? 2 : 2 + Math.floor(random() * 2);
    for (let i = 0; i < splits; i++) {
      const spread = 0.9 - depth * 0.08;
      const next = angle + (i / (splits - 1) - 0.5) * spread * 1.4 + (random() - 0.5) * 0.25;
      grow(x2, y2, next, length * (0.68 + random() * 0.12), width * 0.66, depth + 1);
    }
  };

  grow(1160, 860, -Math.PI / 2, 190, 34, 0);

  const rootX = 1160;
  const rootY = 640;
  const maxDistance = Math.max(...blossoms.map((b) => Math.hypot(b.x - rootX, b.y - rootY)));
  blossoms.forEach((blossom) => {
    blossom.t = (Math.hypot(blossom.x - rootX, blossom.y - rootY) / maxDistance) * 0.8 + random() * 0.12;
  });
  return { branches, blossoms };
}

const tree = growTree();
const petals = tree.blossoms.filter((_, index) => index % 9 === 0);

const css = `
.se-sky { inset: 0; transition: opacity 1.2s var(--ls-ease); }
.se-winter { background: linear-gradient(180deg, #9fb2c6 0%, #d4dde6 70%, #eef2f5 100%); }
.se-spring { background: linear-gradient(180deg, #7ec3ef 0%, #c8e8f7 60%, #f6efd8 100%); opacity: 0; }
.se-scene { inset: 0; width: 100%; height: 100%; }
.se-snow { transition: opacity 1s var(--ls-ease); }
.se-grass { opacity: 0; transition: opacity 1s var(--ls-ease); }
.se-blossom {
  transform-box: fill-box;
  transform-origin: center;
  scale: 0;
  transition: scale 0.6s var(--ls-ease);
  transition-delay: calc(var(--t) * 0.9s);
}
.se-petal {
  transform-box: fill-box;
  transform-origin: center;
  opacity: 0;
}

.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .se-blossom {
  scale: 0.22;
  transition-delay: calc(var(--t) * 0.4s);
}

.ls-card[data-phase="hold"] .se-blossom {
  scale: clamp(0.22, calc((var(--ls-hold) - var(--t) * 0.85) * 5), 1);
  transition: none;
}
.ls-card[data-phase="hold"] .se-spring { opacity: var(--ls-hold); transition: none; }
.ls-card[data-phase="hold"] .se-snow { opacity: calc(1 - var(--ls-hold)); transition: none; }
.ls-card[data-phase="hold"] .se-grass { opacity: var(--ls-hold); transition: none; }

.ls-card[data-phase="lit"] .se-blossom { scale: 1; transition-delay: calc(var(--t) * 0.3s); }
.ls-card[data-phase="lit"] .se-spring { opacity: 1; }
.ls-card[data-phase="lit"] .se-snow { opacity: 0; }
.ls-card[data-phase="lit"] .se-grass { opacity: 1; }
.ls-card[data-phase="lit"] .se-petal {
  animation: se-fall 5.5s linear infinite;
  animation-delay: calc(var(--t) * -5.5s + 0.8s);
}
@keyframes se-fall {
  0% { opacity: 0; transform: translate(0, 0) rotate(0deg); }
  10% { opacity: 1; }
  80% { opacity: 1; }
  100% { opacity: 0; transform: translate(-160px, 320px) rotate(260deg); }
}

@media (prefers-reduced-motion: reduce) {
  .se-blossom { transition-duration: 0.2s !important; transition-delay: 0s !important; }
  .ls-card[data-phase="lit"] .se-petal { animation: none; }
}
`;

export default function Seasons() {
  return (
    <LivingScene scene="orchard" holdMs={2600}>
      <>
        <style href="living-scene-seasons" precedence="default">
          {css}
        </style>
        <div className="se-sky se-winter" />
        <div className="se-sky se-spring" />
        <svg className="se-scene" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
          <path d="M0 820 C 400 790 900 800 1600 780 V900 H0Z" fill="#8bb36a" className="se-grass" />
          <path d="M0 820 C 400 790 900 800 1600 780 V900 H0Z" fill="#f4f7fa" className="se-snow" />
          <g stroke="#4a3426" strokeLinecap="round" fill="none">
            {tree.branches.map((branch, index) => (
              <path key={index} d={branch.d} strokeWidth={branch.width} />
            ))}
          </g>
          {tree.blossoms.map((blossom, index) => (
            <circle
              key={index}
              className="se-blossom"
              cx={blossom.x}
              cy={blossom.y}
              r={blossom.r}
              fill={blossom.hue > 0.55 ? "#ffd1dc" : blossom.hue > 0.2 ? "#ffb3c6" : "#fff4f7"}
              style={{ "--t": blossom.t.toFixed(3) } as CSSProperties}
            />
          ))}
          {petals.map((petal, index) => (
            <ellipse
              key={index}
              className="se-petal"
              cx={petal.x}
              cy={petal.y}
              rx={6}
              ry={4}
              fill="#ffc4d3"
              style={{ "--t": (index / petals.length).toFixed(3) } as CSSProperties}
            />
          ))}
        </svg>
      </>
    </LivingScene>
  );
}
