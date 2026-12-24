"use client";

import { LivingScene } from "../living-scene";

const HOVER = `.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible))`;

const css = `
.sb-sky { inset: 0; background: linear-gradient(180deg, #a9d2ea 0%, #d8ecf4 60%, #f3f0e2 100%); }
.sb-scene { inset: 0; width: 100%; height: 100%; overflow: visible; }
.sb-cloud { animation: sb-drift 40s linear infinite alternate; }
@keyframes sb-drift { to { transform: translateX(120px); } }
.sb-flag {
  transform-box: view-box;
  transform-origin: 1236px 520px;
  rotate: 90deg;
  transition: rotate 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.sb-letter {
  transform: translateX(-160px);
  opacity: 0;
  transition: transform 0.7s var(--ls-ease), opacity 0.4s var(--ls-ease);
}
.sb-bird { transform-box: view-box; }
.sb-head {
  transform-box: fill-box;
  transform-origin: 30% 90%;
}
.sb-wing {
  transform-box: fill-box;
  transform-origin: 20% 80%;
}

${HOVER} .sb-flag { rotate: 62deg; }
${HOVER} .sb-head { animation: sb-look 0.9s ease-in-out infinite alternate; }
@keyframes sb-look {
  from { transform: rotate(-8deg); }
  to { transform: rotate(10deg); }
}

.ls-card[data-phase="hold"] .sb-flag {
  rotate: calc(62deg - var(--ls-hold) * 62deg);
  transition: none;
}
.ls-card[data-phase="hold"] .sb-letter {
  transform: translateX(calc(-160px + var(--ls-hold) * 120px));
  opacity: var(--ls-hold);
  transition: none;
}
.ls-card[data-phase="hold"] .sb-bird { animation: sb-crouch 0.25s ease-in-out infinite alternate; }
@keyframes sb-crouch { to { transform: translateY(4px); } }

.ls-card[data-phase="lit"] .sb-flag { rotate: 0deg; }
.ls-card[data-phase="lit"] .sb-letter { transform: translateX(0); opacity: 0; transition-delay: 0s, 0.5s; }
.ls-card[data-phase="lit"] .sb-bird { animation: sb-fly 2.6s cubic-bezier(0.45, 0, 0.7, 0.4) 0.25s forwards; }
.ls-card[data-phase="lit"] .sb-wing { animation: sb-flap 0.18s ease-in-out infinite alternate; }
@keyframes sb-fly {
  0% { transform: translate(0, 0); }
  15% { transform: translate(20px, -40px); }
  100% { transform: translate(700px, -620px); }
}
@keyframes sb-flap {
  from { transform: rotate(-35deg); }
  to { transform: rotate(30deg); }
}

@media (prefers-reduced-motion: reduce) {
  .sb-cloud { animation: none; }
  .sb-flag, .sb-letter { transition-duration: 0.2s !important; }
  .ls-card[data-phase="lit"] .sb-bird { animation: none; opacity: 0; }
  .sb-head, .sb-wing, .sb-bird { animation: none !important; }
}
`;

export default function Subscribe() {
  return (
    <LivingScene scene="mailbox">
      <>
        <style href="living-scene-subscribe" precedence="default">
          {css}
        </style>
        <div className="sb-sky" />
        <svg className="sb-scene" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
          <g className="sb-cloud" fill="#fff" opacity="0.85">
            <ellipse cx="900" cy="170" rx="110" ry="34" />
            <ellipse cx="960" cy="150" rx="70" ry="36" />
            <ellipse cx="1350" cy="240" rx="90" ry="26" />
          </g>
          <path d="M0 740 C 400 700 900 720 1600 690 V900 H0Z" fill="#9cc47e" />
          <path d="M0 800 C 500 770 1000 790 1600 770 V900 H0Z" fill="#84b066" />
          <rect x="1132" y="560" width="22" height="220" fill="#7a5a3f" />
          <g className="sb-letter">
            <rect x="1020" y="508" width="70" height="46" rx="4" fill="#fffaf0" stroke="#d9cdb4" strokeWidth="3" />
            <path d="M1020 510 L1055 535 L1090 510" fill="none" stroke="#d9cdb4" strokeWidth="3" />
          </g>
          <path d="M1060 480 H1210 V580 H1060 V530 A 50 50 0 0 1 1110 480Z" fill="#2f5f8a" />
          <path d="M1060 530 A 50 50 0 0 1 1160 530 V580 H1060Z" fill="#244c70" />
          <path d="M1110 480 H1210 A 50 50 0 0 1 1210 580 H1110Z" fill="#3a6f9e" />
          <g className="sb-flag">
            <rect x="1228" y="430" width="10" height="95" rx="3" fill="#c23b32" />
            <rect x="1228" y="430" width="46" height="30" rx="3" fill="#e0483d" />
          </g>
          <g className="sb-bird">
            <g transform="translate(1150 445)">
              <ellipse cx="0" cy="0" rx="26" ry="18" fill="#3c3a4a" />
              <path className="sb-wing" d="M-12 -6 Q 10 -30 24 -6 Z" fill="#2a2836" />
              <g className="sb-head">
                <circle cx="22" cy="-16" r="12" fill="#3c3a4a" />
                <circle cx="26" cy="-18" r="2.5" fill="#fff" />
                <path d="M33 -16 L44 -13 L33 -11Z" fill="#f0a830" />
              </g>
              <path d="M-24 2 L-42 -6 L-38 8Z" fill="#2a2836" />
              <path d="M-4 17 V30 M6 17 V30" stroke="#f0a830" strokeWidth="3" />
            </g>
          </g>
        </svg>
      </>
    </LivingScene>
  );
}
