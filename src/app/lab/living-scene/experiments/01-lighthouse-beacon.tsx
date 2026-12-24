"use client";

import { LivingScene } from "../living-scene";

function starField(seed: number, count: number) {
  let state = seed;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const stars: string[] = [];
  while (stars.length < count) {
    const x = random();
    const y = random() * 0.6;
    if (x > 0.68 && x < 0.8 && y > 0.12) continue;
    if (x > 0.78 && y > 0.42) continue;
    if (x > 0.55 && y > 0.52) continue;
    const size = random() > 0.85 ? 0.16 : 0.09;
    stars.push(`${(x * 100).toFixed(2)}cqw ${(y * 56.25).toFixed(2)}cqw 0 ${size}cqw rgb(255 248 230 / ${(0.5 + random() * 0.5).toFixed(2)})`);
  }
  return stars.join(",");
}

const stars = [starField(11, 28), starField(23, 28), starField(47, 28)];

const css = `
.lb-stars {
  inset: 0;
}
.lb-stars span {
  position: absolute;
  top: 0;
  left: 0;
  width: 0.01px;
  height: 0.01px;
  border-radius: 50%;
  animation: lb-twinkle 3.6s ease-in-out infinite alternate;
  transition: opacity 1.2s var(--ls-ease);
}
.lb-stars span:nth-child(2) { animation-duration: 4.4s; animation-delay: -1.3s; }
.lb-stars span:nth-child(3) { animation-duration: 2.9s; animation-delay: -2.1s; }
@keyframes lb-twinkle {
  0% { opacity: 0.25; }
  100% { opacity: 1; }
}

.lb-sea {
  left: 0;
  top: 62%;
  width: 56%;
  height: 38%;
  overflow: hidden;
  mix-blend-mode: screen;
  opacity: 0.55;
  -webkit-mask-image: linear-gradient(90deg, #000 70%, transparent);
  mask-image: linear-gradient(90deg, #000 70%, transparent);
}
.lb-sea i {
  position: absolute;
  inset: 0 -20% 0 -20%;
  background: repeating-linear-gradient(180deg, transparent 0 0.9cqw, rgb(120 150 200 / 0.18) 0.9cqw 1cqw);
  animation: lb-drift 9s linear infinite alternate;
}
.lb-sea i:nth-child(2) {
  background: repeating-linear-gradient(180deg, transparent 0 1.4cqw, rgb(160 180 220 / 0.12) 1.4cqw 1.5cqw);
  animation-duration: 13s;
  animation-direction: alternate-reverse;
}
@keyframes lb-drift {
  from { transform: translate3d(-6%, 0, 0); }
  to { transform: translate3d(6%, 0.3cqw, 0); }
}

.lb-warm {
  inset: 0;
  background:
    radial-gradient(60cqw 40cqw at 74% 20.5%, rgb(255 190 110 / 0.9), transparent 70%),
    linear-gradient(180deg, rgb(255 150 90 / 0.25), rgb(255 190 120 / 0.1));
  mix-blend-mode: soft-light;
  opacity: 0;
  transition: opacity 1s var(--ls-ease);
}

.lb-glow {
  left: 74%;
  top: 20.5%;
  width: 64cqw;
  aspect-ratio: 1;
  translate: -50% -50%;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgb(255 222 160 / 0.85), rgb(255 180 90 / 0.28) 35%, transparent);
  mix-blend-mode: screen;
  opacity: 0;
  scale: 0.6;
  transition: opacity 0.7s var(--ls-ease), scale 1s var(--ls-ease);
}

.lb-core {
  left: 74%;
  top: 20.5%;
  width: 5.5cqw;
  aspect-ratio: 1;
  translate: -50% -50%;
  border-radius: 50%;
  background: radial-gradient(closest-side, #fffbea, rgb(255 220 150 / 0.8) 40%, transparent);
  mix-blend-mode: screen;
  opacity: 0;
  transition: opacity 0.4s var(--ls-ease);
}

.lb-plane {
  left: 74%;
  top: 20.5%;
  width: 0;
  height: 0;
  transform: scaleY(0.24);
  mix-blend-mode: screen;
  opacity: 0;
  transition: opacity 0.8s var(--ls-ease);
}
.lb-beam {
  position: absolute;
  left: -130cqw;
  top: -130cqw;
  width: 260cqw;
  height: 260cqw;
  border-radius: 50%;
  background: conic-gradient(
    from 0deg,
    transparent 0deg,
    rgb(255 226 170 / 0.55) 7deg,
    rgb(255 244 214 / 0.95) 10deg,
    rgb(255 226 170 / 0.55) 13deg,
    transparent 22deg 180deg,
    rgb(255 226 170 / 0.4) 187deg,
    rgb(255 244 214 / 0.7) 190deg,
    rgb(255 226 170 / 0.4) 193deg,
    transparent 202deg
  );
  -webkit-mask-image: radial-gradient(closest-side, #000 2%, rgb(0 0 0 / 0.55) 25%, transparent 70%);
  mask-image: radial-gradient(closest-side, #000 2%, rgb(0 0 0 / 0.55) 25%, transparent 70%);
  animation: lb-sweep 7s linear infinite;
  animation-play-state: paused;
  will-change: transform;
}
@keyframes lb-sweep {
  to { transform: rotate(1turn); }
}

.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .lb-core {
  opacity: 0.9;
  animation: lb-flicker 0.9s steps(1, end) both;
}
@keyframes lb-flicker {
  0% { opacity: 0; }
  12% { opacity: 0.8; }
  20% { opacity: 0.1; }
  34% { opacity: 0.6; }
  42% { opacity: 0.15; }
  58% { opacity: 0.9; }
  66% { opacity: 0.5; }
  100% { opacity: 0.9; }
}
.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .lb-glow {
  opacity: 0.45;
  scale: 0.8;
  transition-delay: 0.45s;
}
.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .lb-plane {
  opacity: 0.35;
  transition-delay: 0.6s;
}
.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .lb-beam,
.ls-card[data-phase="hold"] .lb-beam,
.ls-card[data-phase="lit"] .lb-beam {
  animation-play-state: running;
}
.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .lb-warm {
  opacity: 0.3;
}
.ls-card:not([data-phase="hold"], [data-phase="lit"]):has(.ls-cta:is(:hover, :focus-visible)) .ls-lit {
  opacity: 0.18;
}

.ls-card[data-phase="hold"] .lb-core {
  opacity: 1;
  animation: none;
}
.ls-card[data-phase="hold"] .lb-glow {
  opacity: calc(0.45 + var(--ls-hold) * 0.55);
  scale: calc(0.8 + var(--ls-hold) * 0.3);
  transition: none;
}
.ls-card[data-phase="hold"] .lb-plane {
  opacity: calc(0.35 + var(--ls-hold) * 0.6);
  transition: none;
}
.ls-card[data-phase="hold"] .lb-warm {
  opacity: calc(0.3 + var(--ls-hold) * 0.5);
  transition: none;
}
.ls-card[data-phase="hold"] .ls-lit {
  opacity: max(0.18, calc(var(--ls-hold) * 0.75));
  transition: none;
}

.ls-card[data-phase="lit"] .lb-core {
  opacity: 1;
  animation: none;
}
.ls-card[data-phase="lit"] .lb-glow {
  opacity: 1;
  scale: 1.1;
  transition-delay: 0s;
}
.ls-card[data-phase="lit"] .lb-plane {
  opacity: 1;
  transition-delay: 0s;
}
.ls-card[data-phase="lit"] .lb-warm {
  opacity: 0.85;
  transition-delay: 0s;
}
.ls-card[data-phase="lit"] .lb-stars span {
  opacity: 0.45;
  animation-play-state: paused;
}

@media (prefers-reduced-motion: reduce) {
  .lb-plane { display: none; }
  .lb-stars span,
  .lb-sea i { animation: none; }
  .lb-core,
  .lb-glow,
  .lb-warm { transition-duration: 0.2s !important; transition-delay: 0s !important; }
  .lb-core { animation: none !important; }
}
`;

export default function LighthouseBeacon() {
  return (
    <LivingScene scene="lighthouse" showLights={false}>
      <>
        <style href="living-scene-lighthouse-beacon" precedence="default">
          {css}
        </style>
        <div className="lb-warm" />
        <div className="lb-stars">
          {stars.map((shadow, index) => (
            <span key={index} style={{ boxShadow: shadow }} />
          ))}
        </div>
        <div className="lb-sea">
          <i />
          <i />
        </div>
        <div className="lb-glow" />
        <div className="lb-plane">
          <div className="lb-beam" />
        </div>
        <div className="lb-core" />
      </>
    </LivingScene>
  );
}
