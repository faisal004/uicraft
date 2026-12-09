"use client";

import { LivingScene } from "../living-scene";

const css = `
.wc-sky {
  inset: 0;
  background: linear-gradient(180deg, #5f8fc4 0%, #a9cbe8 60%, #e8f0e0 100%);
}
.wc-grey {
  inset: 0;
  background: linear-gradient(180deg, #6d7682 0%, #9aa3ab 60%, #b8bcb8 100%);
  transition: opacity 1.4s var(--ls-ease);
}
.wc-sun {
  left: 70%;
  top: 14%;
  width: 12cqw;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(closest-side, #fffbe8, #ffe29a 55%, rgb(255 226 154 / 0));
  opacity: 0;
  transform: scale(0.7);
  transition: opacity 1.2s var(--ls-ease), transform 1.6s var(--ls-ease);
}
.wc-rainbow {
  left: 48%;
  top: 30%;
  width: 60cqw;
  aspect-ratio: 2;
  border-radius: 60cqw 60cqw 0 0;
  background: radial-gradient(circle at 50% 100%, transparent 54%, rgb(255 80 80 / 0.35) 55%, rgb(255 190 60 / 0.35) 57%, rgb(255 240 90 / 0.3) 59%, rgb(80 210 120 / 0.3) 61%, rgb(80 150 255 / 0.3) 63%, rgb(150 90 230 / 0.25) 65%, transparent 67%);
  opacity: 0;
  transition: opacity 1.8s var(--ls-ease) 0.6s;
}
.wc-land {
  inset: 0;
  width: 100%;
  height: 100%;
  filter: saturate(0.25) brightness(0.8);
  transition: filter 1.4s var(--ls-ease);
}
.wc-clouds {
  inset: 0;
  overflow: hidden;
}
.wc-cloud {
  position: absolute;
  top: -8%;
  width: 72%;
  height: 52%;
  background:
    radial-gradient(40% 55% at 30% 60%, #8a929c, transparent 70%),
    radial-gradient(45% 60% at 60% 45%, #7d8590, transparent 72%),
    radial-gradient(50% 50% at 80% 70%, #949ba4, transparent 70%),
    radial-gradient(60% 50% at 45% 85%, #6f7782, transparent 70%);
  filter: blur(6px);
  transition: transform 1.6s var(--ls-ease), opacity 1.6s var(--ls-ease);
}
.wc-cloud-left { left: -6%; }
.wc-cloud-right { right: -6%; transform: scaleX(-1); }
.wc-rain {
  inset: -20% 0 0 0;
  background: repeating-linear-gradient(105deg, transparent 0 14px, rgb(220 230 245 / 0.35) 14px 15px, transparent 15px 33px);
  -webkit-mask-image: linear-gradient(180deg, transparent 10%, #000 40%, #000 90%, transparent);
  mask-image: linear-gradient(180deg, transparent 10%, #000 40%, #000 90%, transparent);
  animation: wc-fall 0.5s linear infinite;
  transition: opacity 0.6s var(--ls-ease);
}
@keyframes wc-fall {
  to { transform: translate3d(-3cqw, 10cqw, 0); }
}
.wc-fog {
  left: -20%;
  width: 140%;
  height: 26%;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgb(235 238 240 / 0.85), rgb(235 238 240 / 0));
  filter: blur(10px);
  animation: wc-drift 14s ease-in-out infinite alternate;
  transition: opacity 1.4s var(--ls-ease), translate 1.6s var(--ls-ease);
}
.wc-fog-1 { top: 50%; }
.wc-fog-2 { top: 62%; animation-duration: 19s; animation-direction: alternate-reverse; }
.wc-fog-3 { top: 74%; animation-duration: 11s; }
@keyframes wc-drift {
  from { transform: translateX(-6%); }
  to { transform: translateX(6%); }
}
.wc-window { fill: #3a3a3a; transition: fill 0.8s var(--ls-ease); }

.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .wc-rain,
.ls-card[data-phase="hold"] .wc-rain,
.ls-card[data-phase="lit"] .wc-rain { opacity: 0; }
.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .wc-cloud-left { transform: translateX(-12%); }
.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .wc-cloud-right { transform: scaleX(-1) translateX(-12%); }
.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .wc-fog { opacity: 0.55; }
.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .wc-grey { opacity: 0.7; }
.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .wc-land { filter: saturate(0.55) brightness(0.88); }

.ls-card[data-phase="hold"] .wc-cloud-left { transform: translateX(calc(-12% - var(--ls-hold) * 50%)); transition: none; }
.ls-card[data-phase="hold"] .wc-cloud-right { transform: scaleX(-1) translateX(calc(-12% - var(--ls-hold) * 50%)); transition: none; }
.ls-card[data-phase="hold"] .wc-fog { opacity: calc(0.55 - var(--ls-hold) * 0.5); translate: calc(var(--ls-hold) * 30%) 0; transition: none; }
.ls-card[data-phase="hold"] .wc-grey { opacity: calc(0.7 - var(--ls-hold) * 0.6); transition: none; }
.ls-card[data-phase="hold"] .wc-sun { opacity: calc(var(--ls-hold) * 0.8); transition: none; }

.ls-card[data-phase="lit"] .wc-cloud-left { transform: translateX(-75%); opacity: 0.4; }
.ls-card[data-phase="lit"] .wc-cloud-right { transform: scaleX(-1) translateX(-75%); opacity: 0.4; }
.ls-card[data-phase="lit"] .wc-fog { opacity: 0; translate: 40% 0; }
.ls-card[data-phase="lit"] .wc-grey { opacity: 0; }
.ls-card[data-phase="lit"] .wc-sun { opacity: 1; transform: scale(1); }
.ls-card[data-phase="lit"] .wc-rainbow { opacity: 1; }
.ls-card[data-phase="lit"] .wc-land { filter: none; }
.ls-card[data-phase="lit"] .wc-window { fill: #ffd27a; }

@media (prefers-reduced-motion: reduce) {
  .wc-rain, .wc-fog { animation: none; }
  .wc-cloud, .wc-fog, .wc-grey, .wc-sun, .wc-land, .wc-rainbow { transition-duration: 0.2s !important; transition-delay: 0s !important; }
}
`;

export default function WeatherClear() {
  return (
    <LivingScene scene="valley">
      <>
        <style href="living-scene-weather-clear" precedence="default">
          {css}
        </style>
        <div className="wc-sky" />
        <div className="wc-grey" />
        <div className="wc-sun" />
        <div className="wc-rainbow" />
        <svg className="wc-land" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
          <path d="M0 560 C 260 470 420 520 640 500 S 1100 420 1600 480 V900 H0Z" fill="#7d9a6a" />
          <path d="M0 650 C 300 600 520 640 800 600 S 1300 560 1600 620 V900 H0Z" fill="#5f8a4f" />
          <path d="M0 760 C 400 720 700 760 1000 720 S 1400 700 1600 740 V900 H0Z" fill="#4a7440" />
          <g transform="translate(1120 560)">
            <rect x="0" y="0" width="150" height="90" fill="#e9dcc5" />
            <path d="M-14 2 L75 -58 L164 2Z" fill="#9b4d3a" />
            <rect x="20" y="28" width="30" height="30" className="wc-window" />
            <rect x="100" y="28" width="30" height="30" className="wc-window" />
            <rect x="62" y="44" width="26" height="46" fill="#6b4a33" />
          </g>
          <g fill="#3d6a35">
            <circle cx="960" cy="610" r="46" />
            <circle cx="1010" cy="630" r="36" />
            <rect x="954" y="630" width="10" height="50" fill="#5b4632" />
            <circle cx="1380" cy="600" r="40" />
            <rect x="1375" y="620" width="10" height="44" fill="#5b4632" />
          </g>
        </svg>
        <div className="wc-fog wc-fog-1" />
        <div className="wc-fog wc-fog-2" />
        <div className="wc-fog wc-fog-3" />
        <div className="wc-clouds">
          <div className="wc-cloud wc-cloud-left" />
          <div className="wc-cloud wc-cloud-right" />
        </div>
        <div className="wc-rain" />
      </>
    </LivingScene>
  );
}
