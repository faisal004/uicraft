"use client";

import type { CSSProperties } from "react";

import { LivingScene } from "../living-scene";

const HOVER = `.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible))`;

const stars = (() => {
  let state = 77;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  return Array.from({ length: 70 }, () => `${(random() * 100).toFixed(2)}cqw ${(random() * 40).toFixed(2)}cqw 0 0.09cqw rgb(255 255 255 / ${(0.3 + random() * 0.7).toFixed(2)})`).join(",");
})();

const smoke = [
  { cx: 1120, r: 60, x: -140 },
  { cx: 1180, r: 70, x: -60 },
  { cx: 1250, r: 66, x: 60 },
  { cx: 1310, r: 58, x: 140 },
  { cx: 1215, r: 80, x: 0 },
];

const css = `
.dp-sky { inset: 0; background: linear-gradient(180deg, #060a16 0%, #0f1a33 60%, #1c2742 100%); }
.dp-stars { top: 0; left: 0; width: 0.01px; height: 0.01px; box-shadow: ${stars}; animation: dp-twinkle 3s ease-in-out infinite alternate; }
@keyframes dp-twinkle { from { opacity: 0.5; } to { opacity: 1; } }
.dp-scene { inset: 0; width: 100%; height: 100%; overflow: visible; }
.dp-rocket { transform-box: view-box; transition: transform 2.4s cubic-bezier(0.6, 0, 0.9, 0.4); }
.dp-shake { transform-box: view-box; }
.dp-flame {
  transform-box: fill-box;
  transform-origin: 50% 0%;
  scale: 1 0;
  transition: scale 0.4s var(--ls-ease);
}
.dp-flame-inner { animation: dp-flicker 0.08s linear infinite alternate; transform-box: fill-box; transform-origin: 50% 0%; }
@keyframes dp-flicker { from { scale: 0.9 0.92; } to { scale: 1.05 1.08; } }
.dp-cloud {
  transform-box: fill-box;
  transform-origin: 50% 100%;
  scale: 0;
  opacity: 0.95;
  transition: scale 0.8s var(--ls-ease), translate 1.4s var(--ls-ease), opacity 1.2s var(--ls-ease);
}
.dp-vent { transform-box: fill-box; transform-origin: 50% 100%; animation: dp-vent 2.4s ease-out infinite; opacity: 0; }
@keyframes dp-vent {
  0% { opacity: 0; transform: translateY(0) scale(0.5); }
  30% { opacity: 0.5; }
  100% { opacity: 0; transform: translateY(-60px) scale(1.4); }
}
.dp-arm { transform-box: view-box; transform-origin: 1360px 420px; transition: rotate 0.8s var(--ls-ease); }

${HOVER} .dp-cloud { scale: 0.45; }
${HOVER} .dp-flame { scale: 1 0.25; }

.ls-card[data-phase="hold"] .dp-cloud { scale: calc(0.45 + var(--ls-hold) * 0.5); transition: none; }
.ls-card[data-phase="hold"] .dp-flame { scale: 1 calc(0.25 + var(--ls-hold) * 0.6); transition: none; }
.ls-card[data-phase="hold"] .dp-shake { animation: dp-shake 0.06s linear infinite alternate; }
.ls-card[data-phase="hold"] .dp-arm { rotate: calc(var(--ls-hold) * -25deg); transition: none; }
@keyframes dp-shake {
  from { transform: translateX(calc(var(--ls-hold) * -3px)); }
  to { transform: translateX(calc(var(--ls-hold) * 3px)); }
}

.ls-card[data-phase="lit"] .dp-rocket { transform: translateY(-1300px); }
.ls-card[data-phase="lit"] .dp-flame { scale: 1.3 2.4; }
.ls-card[data-phase="lit"] .dp-shake { animation: dp-shake-lit 0.05s linear infinite alternate; }
.ls-card[data-phase="lit"] .dp-cloud { scale: 1.25; translate: var(--x) 0; opacity: 0.6; }
.ls-card[data-phase="lit"] .dp-arm { rotate: -40deg; }
@keyframes dp-shake-lit {
  from { transform: translateX(-2px); }
  to { transform: translateX(2px); }
}

@media (prefers-reduced-motion: reduce) {
  .dp-stars, .dp-vent, .dp-flame-inner, .dp-shake { animation: none !important; }
  .dp-rocket { transition-duration: 0.01s; }
  .ls-card[data-phase="lit"] .dp-rocket { transform: none; opacity: 0; }
  .dp-cloud, .dp-flame, .dp-arm { transition-duration: 0.2s !important; }
}
`;

export default function Deploy() {
  return (
    <LivingScene scene="launchpad">
      <>
        <style href="living-scene-deploy" precedence="default">
          {css}
        </style>
        <div className="dp-sky" />
        <div className="dp-stars" />
        <svg className="dp-scene" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
          <rect x="0" y="780" width="1600" height="120" fill="#151c2c" />
          <rect x="1080" y="740" width="270" height="44" fill="#2a3346" />
          <rect x="1340" y="300" width="40" height="440" fill="none" stroke="#3a4560" strokeWidth="8" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((row) => (
            <path key={row} d={`M1340 ${300 + row * 55} L1380 ${355 + row * 55}`} stroke="#3a4560" strokeWidth="5" />
          ))}
          <g className="dp-arm">
            <rect x="1262" y="414" width="100" height="12" fill="#3a4560" />
          </g>
          <circle className="dp-vent" cx="1110" cy="740" r="14" fill="#c9cfdc" />
          <g className="dp-rocket">
            <g className="dp-shake">
              <g className="dp-flame">
                <g className="dp-flame-inner">
                  <path d="M1185 690 Q 1215 900 1245 690Z" fill="#ff8a3c" />
                  <path d="M1197 690 Q 1215 820 1233 690Z" fill="#ffe08a" />
                </g>
              </g>
              <path d="M1215 300 C 1260 360 1262 450 1258 690 H1172 C 1168 450 1170 360 1215 300Z" fill="#e9ecf3" />
              <path d="M1215 300 C 1236 326 1248 350 1254 380 H1176 C 1182 350 1194 326 1215 300Z" fill="#d6453d" />
              <circle cx="1215" cy="450" r="22" fill="#1f2a44" stroke="#9aa6c2" strokeWidth="6" />
              <path d="M1172 600 L1132 700 H1172Z" fill="#d6453d" />
              <path d="M1258 600 L1298 700 H1258Z" fill="#d6453d" />
              <rect x="1190" y="680" width="50" height="14" rx="3" fill="#8a93a8" />
            </g>
          </g>
          {smoke.map((cloud, index) => (
            <circle
              key={index}
              className="dp-cloud"
              cx={cloud.cx}
              cy={760 - cloud.r * 0.4}
              r={cloud.r}
              fill="#cfd5e2"
              style={{ "--x": `${cloud.x}px` } as CSSProperties}
            />
          ))}
        </svg>
      </>
    </LivingScene>
  );
}
