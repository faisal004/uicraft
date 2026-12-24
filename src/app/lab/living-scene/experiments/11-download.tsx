"use client";

import { LivingScene } from "../living-scene";

const HOVER = `.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible))`;

const css = `
.dl-sky { inset: 0; background: linear-gradient(180deg, #f4b98a 0%, #f7d6a8 45%, #fbe7c6 62%); }
.dl-sun {
  left: 64%;
  top: 40%;
  width: 14cqw;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(closest-side, #fff2d6, #ffcf8a 70%, rgb(255 207 138 / 0));
}
.dl-sea { left: 0; right: 0; top: 62%; bottom: 0; background: linear-gradient(180deg, #5d7f9e, #2f4a66); }
.dl-glint {
  left: 0;
  right: 0;
  top: 62%;
  bottom: 0;
  background: repeating-linear-gradient(180deg, transparent 0 1.2cqw, rgb(255 230 190 / 0.25) 1.2cqw 1.3cqw);
  animation: dl-glint 6s linear infinite alternate;
}
@keyframes dl-glint { to { transform: translateX(4cqw); } }
.dl-scene { inset: 0; width: 100%; height: 100%; overflow: visible; }
.dl-ship {
  transform-box: view-box;
  transition: transform 3.2s cubic-bezier(0.55, 0, 0.75, 0.3);
}
.dl-hull { animation: dl-bob 3.4s ease-in-out infinite; transform-box: fill-box; transform-origin: 50% 100%; }
@keyframes dl-bob {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  50% { transform: translateY(6px) rotate(-0.6deg); }
}
.dl-puff {
  transform-box: fill-box;
  transform-origin: center;
  opacity: 0;
}
.dl-horn {
  transform-box: fill-box;
  transform-origin: 0% 50%;
  opacity: 0;
  fill: none;
  stroke: #fff6e8;
  stroke-width: 4;
  stroke-linecap: round;
}
.dl-wake { opacity: 0; transition: opacity 0.8s var(--ls-ease); }

${HOVER} .dl-puff,
.ls-card[data-phase="hold"] .dl-puff,
.ls-card[data-phase="lit"] .dl-puff {
  animation: dl-puff 2.4s ease-out infinite;
}
.dl-puff:nth-child(2) { animation-delay: 0.8s !important; }
.dl-puff:nth-child(3) { animation-delay: 1.6s !important; }
@keyframes dl-puff {
  0% { opacity: 0; transform: translate(0, 0) scale(0.4); }
  20% { opacity: 0.9; }
  100% { opacity: 0; transform: translate(-90px, -150px) scale(1.8); }
}
${HOVER} .dl-horn {
  animation: dl-horn 1.2s ease-out 2;
}
.dl-horn:nth-of-type(2) { animation-delay: 0.18s !important; }
@keyframes dl-horn {
  0% { opacity: 0; transform: scale(0.6); }
  30% { opacity: 1; }
  100% { opacity: 0; transform: scale(1.6); }
}

.ls-card[data-phase="hold"] .dl-ship {
  transform: translateX(calc(var(--ls-hold) * 40px));
  transition: none;
}
.ls-card[data-phase="hold"] .dl-wake { opacity: var(--ls-hold); transition: none; }
.ls-card[data-phase="hold"] .dl-hull { animation-duration: 1.4s; }

.ls-card[data-phase="lit"] .dl-ship { transform: translateX(1400px); }
.ls-card[data-phase="lit"] .dl-wake { opacity: 1; }

@media (prefers-reduced-motion: reduce) {
  .dl-glint, .dl-hull { animation: none; }
  .dl-ship { transition-duration: 0.01s; }
  .ls-card[data-phase="lit"] .dl-ship { transform: none; opacity: 0; }
}
`;

export default function Download() {
  return (
    <LivingScene scene="harbor">
      <>
        <style href="living-scene-download" precedence="default">
          {css}
        </style>
        <div className="dl-sky" />
        <div className="dl-sun" />
        <div className="dl-sea" />
        <div className="dl-glint" />
        <svg className="dl-scene" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
          <g className="dl-ship">
            <g className="dl-hull">
              <path className="dl-wake" d="M840 612 C 760 618 700 630 620 650 L 640 655 C 720 640 780 630 840 626Z" fill="#e9f2f8" />
              <path d="M840 520 H1340 L1300 610 H880Z" fill="#2b3442" />
              <rect x="840" y="602" width="460" height="10" fill="#b8423a" />
              <g>
                {[0, 1, 2, 3, 4, 5].map((column) =>
                  [0, 1].map((row) => (
                    <rect
                      key={`${column}-${row}`}
                      x={880 + column * 62}
                      y={470 - row * 46}
                      width={58}
                      height={42}
                      rx={3}
                      fill={["#d9653b", "#3f7fb3", "#e3b23c", "#4f9a6b", "#c4473f", "#7a6cc0"][(column + row * 2) % 6]}
                    />
                  )),
                )}
              </g>
              <rect x="1260" y="430" width="60" height="90" fill="#eae3d6" />
              <rect x="1268" y="442" width="44" height="14" fill="#3b4b5e" />
              <rect x="1284" y="380" width="22" height="50" fill="#b8423a" />
              <g>
                <circle className="dl-puff" cx="1295" cy="370" r="20" fill="#f4efe8" />
                <circle className="dl-puff" cx="1295" cy="370" r="20" fill="#f4efe8" />
                <circle className="dl-puff" cx="1295" cy="370" r="20" fill="#f4efe8" />
              </g>
              <path className="dl-horn" d="M1330 420 q 18 14 0 28" />
              <path className="dl-horn" d="M1348 408 q 30 26 0 52" />
            </g>
          </g>
          <path d="M0 640 H420 V900 H0Z" fill="#3b3330" />
          <rect x="0" y="628" width="440" height="16" fill="#5a4a40" />
          {[40, 140, 240, 340].map((x) => (
            <rect key={x} x={x} y="600" width="14" height="40" fill="#2a2421" />
          ))}
        </svg>
      </>
    </LivingScene>
  );
}
