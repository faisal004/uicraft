"use client";

import { LivingScene } from "../living-scene";

const HOVER = `.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible))`;

const css = `
.pl-sky { inset: 0; background: linear-gradient(180deg, #bcdcef 0%, #e4f0e0 65%, #f3ecd8 100%); }
.pl-sun {
  left: 78%;
  top: 12%;
  width: 10cqw;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(closest-side, #fffbe6, #ffe39a 60%, rgb(255 227 154 / 0));
  opacity: 0.5;
  transition: opacity 1s var(--ls-ease), transform 1.2s var(--ls-ease);
}
.pl-scene { inset: 0; width: 100%; height: 100%; }
.pl-tree {
  transform-box: view-box;
  transform-origin: 1180px 740px;
  scale: 0.08;
  transition: scale 1.1s cubic-bezier(0.34, 1.3, 0.64, 1);
}
.pl-canopy {
  transform-box: fill-box;
  transform-origin: 50% 100%;
  scale: 0;
  transition: scale 0.8s cubic-bezier(0.34, 1.56, 0.64, 1);
  transition-delay: calc(var(--d) * 80ms);
}
.pl-leaf {
  transform-box: fill-box;
  transform-origin: 0% 100%;
  scale: 0;
  transition: scale 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) 0.2s;
}
.pl-sway { transform-box: view-box; transform-origin: 1180px 740px; animation: pl-sway 4s ease-in-out infinite alternate; }
@keyframes pl-sway {
  from { rotate: -1deg; }
  to { rotate: 1.2deg; }
}

${HOVER} .pl-tree { scale: 0.35; }
${HOVER} .pl-leaf { scale: 1; }

.ls-card[data-phase="hold"] .pl-tree { scale: calc(0.35 + var(--ls-hold) * 0.4); transition: none; }
.ls-card[data-phase="hold"] .pl-leaf { scale: 1; }
.ls-card[data-phase="hold"] .pl-sun { opacity: calc(0.5 + var(--ls-hold) * 0.5); transition: none; }

.ls-card[data-phase="lit"] .pl-tree { scale: 1; }
.ls-card[data-phase="lit"] .pl-leaf { scale: 0; transition-delay: 0s; }
.ls-card[data-phase="lit"] .pl-canopy { scale: 1; }
.ls-card[data-phase="lit"] .pl-sun { opacity: 1; transform: scale(1.15); }

@media (prefers-reduced-motion: reduce) {
  .pl-sway { animation: none; }
  .pl-tree, .pl-canopy, .pl-leaf, .pl-sun { transition-duration: 0.2s !important; transition-delay: 0s !important; }
}
`;

const canopy = [
  { cx: 1180, cy: 430, r: 120, fill: "#4f9a4a", d: 0 },
  { cx: 1080, cy: 480, r: 90, fill: "#5aa653", d: 1 },
  { cx: 1285, cy: 475, r: 95, fill: "#5aa653", d: 2 },
  { cx: 1130, cy: 370, r: 80, fill: "#68b35d", d: 3 },
  { cx: 1240, cy: 365, r: 78, fill: "#68b35d", d: 4 },
  { cx: 1185, cy: 320, r: 60, fill: "#7cc36d", d: 5 },
];

export default function Plant() {
  return (
    <LivingScene scene="sapling">
      <>
        <style href="living-scene-plant" precedence="default">
          {css}
        </style>
        <div className="pl-sky" />
        <div className="pl-sun" />
        <svg className="pl-scene" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
          <path d="M0 760 C 400 730 900 750 1600 720 V900 H0Z" fill="#8a6a4a" />
          <path d="M0 790 C 500 770 1000 790 1600 770 V900 H0Z" fill="#76583c" />
          <ellipse cx="1180" cy="748" rx="90" ry="18" fill="#5c432c" />
          <g className="pl-sway">
            <g className="pl-tree">
              <path d="M1170 740 C 1172 640 1164 560 1176 470 L 1188 470 C 1196 560 1192 640 1194 740Z" fill="#6b4a2f" />
              <path d="M1180 560 C 1140 530 1110 520 1090 500" stroke="#6b4a2f" strokeWidth="12" fill="none" strokeLinecap="round" />
              <path d="M1184 520 C 1220 500 1250 490 1275 470" stroke="#6b4a2f" strokeWidth="12" fill="none" strokeLinecap="round" />
              <path className="pl-leaf" d="M1182 470 C 1230 420 1290 430 1300 440 C 1260 470 1220 480 1182 470Z" fill="#6dbb5f" />
              <path className="pl-leaf" d="M1180 480 C 1130 440 1070 450 1060 460 C 1100 490 1140 495 1180 480Z" fill="#5aa653" />
              {canopy.map((blob) => (
                <circle
                  key={blob.d}
                  className="pl-canopy"
                  cx={blob.cx}
                  cy={blob.cy}
                  r={blob.r}
                  fill={blob.fill}
                  style={{ ["--d" as string]: blob.d }}
                />
              ))}
            </g>
          </g>
        </svg>
      </>
    </LivingScene>
  );
}
