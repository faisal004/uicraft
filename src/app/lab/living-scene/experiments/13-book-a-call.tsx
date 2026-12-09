"use client";

import { LivingScene } from "../living-scene";

const HOVER = `.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible))`;

const css = `
.bc-sky { inset: 0; background: linear-gradient(180deg, #120f24 0%, #241d3e 65%, #2b2440 100%); }
.bc-scene { inset: 0; width: 100%; height: 100%; }
.bc-pool {
  left: 72%;
  top: 86%;
  width: 34cqw;
  height: 8cqw;
  translate: -50% -50%;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgb(255 214 140 / 0.6), transparent);
  opacity: 0;
  transition: opacity 0.6s var(--ls-ease);
}
.bc-glow {
  left: 72%;
  top: 52%;
  width: 26cqw;
  aspect-ratio: 0.8;
  translate: -50% -50%;
  border-radius: 40%;
  background: radial-gradient(closest-side, rgb(255 220 150 / 0.55), transparent);
  mix-blend-mode: screen;
  opacity: 0;
  transition: opacity 0.6s var(--ls-ease);
}
.bc-light { opacity: 0.08; transition: opacity 0.5s var(--ls-ease); }
.bc-phone { transform-box: fill-box; transform-origin: 50% 0%; }
.bc-ring {
  transform-box: fill-box;
  transform-origin: center;
  fill: none;
  stroke: #ffd58a;
  stroke-width: 5;
  stroke-linecap: round;
  opacity: 0;
}
.bc-lamp { opacity: 0.85; animation: bc-buzz 4s steps(1) infinite; }
@keyframes bc-buzz {
  0%, 100% { opacity: 0.85; }
  47% { opacity: 0.4; }
  49% { opacity: 0.85; }
}

${HOVER} .bc-light { opacity: 0.6; animation: bc-flicker 0.8s steps(1) both; }
${HOVER} .bc-glow { opacity: 0.35; }
@keyframes bc-flicker {
  0% { opacity: 0.08; }
  15% { opacity: 0.6; }
  25% { opacity: 0.1; }
  45% { opacity: 0.55; }
  55% { opacity: 0.2; }
  70%, 100% { opacity: 0.6; }
}

.ls-card[data-phase="hold"] .bc-light { opacity: calc(0.6 + var(--ls-hold) * 0.4); transition: none; }
.ls-card[data-phase="hold"] .bc-glow { opacity: calc(0.35 + var(--ls-hold) * 0.5); transition: none; }
.ls-card[data-phase="hold"] .bc-phone { animation: bc-shake 0.09s linear infinite alternate; }
.ls-card[data-phase="hold"] .bc-ring { animation: bc-ring 0.9s ease-out infinite; }
@keyframes bc-shake {
  from { transform: rotate(calc(var(--ls-hold) * -6deg)); }
  to { transform: rotate(calc(var(--ls-hold) * 6deg)); }
}

.ls-card[data-phase="lit"] .bc-light { opacity: 1; }
.ls-card[data-phase="lit"] .bc-glow { opacity: 1; }
.ls-card[data-phase="lit"] .bc-pool { opacity: 1; }
.ls-card[data-phase="lit"] .bc-phone { animation: bc-burst 1.2s linear 3; }
.ls-card[data-phase="lit"] .bc-ring { animation: bc-ring 0.9s ease-out 4; }
.bc-ring-2 { animation-delay: 0.3s !important; }
@keyframes bc-ring {
  0% { opacity: 0; transform: scale(0.6); }
  25% { opacity: 1; }
  100% { opacity: 0; transform: scale(1.5); }
}
@keyframes bc-burst {
  0%, 40%, 100% { transform: rotate(0deg); }
  5%, 15%, 25%, 35% { transform: rotate(-7deg); }
  10%, 20%, 30% { transform: rotate(7deg); }
}

@media (prefers-reduced-motion: reduce) {
  .bc-lamp, .bc-phone, .bc-ring { animation: none !important; }
  .bc-light { animation: none !important; }
  .ls-card[data-phase="lit"] .bc-ring { opacity: 1; }
}
`;

export default function BookACall() {
  return (
    <LivingScene scene="booth">
      <>
        <style href="living-scene-book-a-call" precedence="default">
          {css}
        </style>
        <div className="bc-sky" />
        <div className="bc-pool" />
        <svg className="bc-scene" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
          <rect x="0" y="770" width="1600" height="130" fill="#1a1626" />
          <rect x="0" y="760" width="1600" height="12" fill="#2c2638" />
          <rect x="1440" y="300" width="12" height="470" fill="#2c2838" />
          <path d="M1446 300 Q 1446 270 1400 270" stroke="#2c2838" strokeWidth="10" fill="none" />
          <circle className="bc-lamp" cx="1396" cy="286" r="16" fill="#ffe2a8" />
          <g transform="translate(1060 300)">
            <rect x="0" y="0" width="190" height="460" rx="10" fill="#b52e2b" />
            <rect x="10" y="-26" width="170" height="40" rx="8" fill="#9a2522" />
            <rect x="40" y="-20" width="110" height="26" rx="4" fill="#f1e6d0" className="bc-light" />
            <text x="95" y="0" textAnchor="middle" fontSize="18" fontWeight="700" fill="#5a1210" fontFamily="system-ui">
              CALL
            </text>
            <rect x="22" y="36" width="146" height="380" fill="#1e1a2a" />
            <rect x="22" y="36" width="146" height="380" fill="#ffdfa0" className="bc-light" />
            {[0, 1, 2, 3, 4].map((row) => (
              <rect key={row} x="22" y={36 + row * 76} width="146" height="5" fill="#b52e2b" />
            ))}
            <rect x="92" y="36" width="6" height="380" fill="#b52e2b" />
            <g className="bc-phone">
              <rect x="104" y="150" width="46" height="70" rx="6" fill="#26222e" />
              <rect x="112" y="128" width="12" height="60" rx="6" fill="#121018" />
            </g>
            <path className="bc-ring" d="M190 140 q 22 30 0 60" />
            <path className="bc-ring bc-ring-2" d="M204 124 q 38 46 0 92" />
            <path className="bc-ring" d="M0 140 q -22 30 0 60" />
            <path className="bc-ring bc-ring-2" d="M-14 124 q -38 46 0 92" />
          </g>
        </svg>
        <div className="bc-glow" />
      </>
    </LivingScene>
  );
}
