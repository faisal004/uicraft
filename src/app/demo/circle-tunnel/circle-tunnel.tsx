"use client";

import { useRef } from "react";

import { PANE_CLASS, samplePalette, usePane } from "../_lib/use-pane";
import { useCanvasLoop } from "../_lib/use-canvas-loop";

// Circle tunnel: rings of touching circles that zoom forever.
//
// The ratio comes from the layout. N circles touching around a ring of radius R each have radius
// ρ = R·sin(π/N), so the ring spans R − ρ to R + ρ. The next ring in fits exactly when its outer edge
// equals this ring's inner edge: (R + ρ)/r = R − ρ, so r = (1 + sin(π/N)) / (1 − sin(π/N)).
//
// Every cell takes one value from a field (spiral, rings, pinwheel) sampled at its centre in world
// space, so the pattern stays still while the cells stream through it.

const PALETTES: Record<string, string[]> = {
  Ember: ["#2a0a12", "#a3162f", "#ff4b2b", "#ffb347", "#fff1c1"],
  Ocean: ["#03122b", "#0b3d91", "#1f8ef1", "#7ce0ff", "#e8fbff"],
  Candy: ["#ff5fa2", "#ffd166", "#06d6a0", "#118ab2", "#8338ec"],
  Mono: ["#161616", "#5a5a5a", "#b8b8b8", "#ffffff"],
  Acid: ["#0d0221", "#2a1b6e", "#00ff9f", "#d6ff00"],
};

type Settings = {
  playing: boolean;
  progress: number;
  loopSeconds: number;
  loopLevels: number;
  cellsPerRing: number;
  stagger: boolean;
  gap: number;
  shape: "circle" | "square" | "hexagon" | "petal";
  field: "spiral" | "log spiral" | "rings" | "pinwheel" | "checker";
  arms: number;
  twist: number;
  spiralTurns: number;
  spinCells: number;
  steps: number;
  sizeByValue: number;
  palette: string;
  background: string;
  baseRadius: number;
};

const DEFAULTS: Settings = {
  playing: true,
  progress: 0,
  loopSeconds: 6,
  loopLevels: 2,
  cellsPerRing: 18,
  stagger: true,
  gap: 0.1,
  shape: "circle",
  field: "log spiral",
  arms: 2,
  twist: 3,
  spiralTurns: 1,
  spinCells: 0,
  steps: 5,
  sizeByValue: 0.35,
  palette: "Ember",
  background: "#07070a",
  baseRadius: 0.5,
};

function drawShape(ctx: CanvasRenderingContext2D, shape: Settings["shape"], x: number, y: number, r: number, angle: number) {
  ctx.beginPath();
  if (shape === "circle") {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  } else {
    const sides = shape === "square" ? 4 : shape === "hexagon" ? 6 : 2;
    if (shape === "petal") {
      ctx.ellipse(x, y, r, r * 0.45, angle, 0, Math.PI * 2);
    } else {
      const rr = shape === "square" ? r * 0.92 : r;
      for (let i = 0; i <= sides; i++) {
        const a = angle + (i / sides) * Math.PI * 2 + (shape === "square" ? Math.PI / 4 : 0);
        const px = x + Math.cos(a) * rr;
        const py = y + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    }
  }
  ctx.fill();
}

export function CircleTunnel() {
  const settings = useRef<Settings>({ ...DEFAULTS });

  const paneRef = usePane(
    "Circle tunnel",
    (pane) => {
      const s = settings.current;
      const anim = pane.addFolder({ title: "Animation" });
      anim.addBinding(s, "playing");
      anim.addBinding(s, "progress", { min: 0, max: 0.9999, step: 0.0001 });
      anim.addBinding(s, "loopSeconds", { label: "loop (s)", min: 1, max: 20, step: 0.5 });
      anim.addBinding(s, "loopLevels", { label: "rings / loop", min: 1, max: 6, step: 1 });
      anim.addBinding(s, "spiralTurns", { label: "field turns", min: -4, max: 4, step: 1 });
      anim.addBinding(s, "spinCells", { label: "spin (cells)", min: -6, max: 6, step: 1 });

      const rings = pane.addFolder({ title: "Rings" });
      rings.addBinding(s, "cellsPerRing", { label: "cells / ring", min: 5, max: 60, step: 1 });
      rings.addBinding(s, "stagger");
      rings.addBinding(s, "gap", { min: 0, max: 0.8, step: 0.01 });
      rings.addBinding(s, "shape", {
        options: { Circle: "circle", Square: "square", Hexagon: "hexagon", Petal: "petal" },
      });
      rings.addBinding(s, "baseRadius", { label: "base radius", min: 0.1, max: 1.5, step: 0.01 });

      const field = pane.addFolder({ title: "Field" });
      field.addBinding(s, "field", {
        options: {
          Spiral: "spiral",
          "Log spiral": "log spiral",
          Rings: "rings",
          Pinwheel: "pinwheel",
          Checker: "checker",
        },
      });
      field.addBinding(s, "arms", { min: 0, max: 12, step: 1 });
      field.addBinding(s, "twist", { min: -15, max: 15, step: 0.05 });
      field.addBinding(s, "steps", { min: 1, max: 12, step: 1 });
      field.addBinding(s, "sizeByValue", { label: "size by value", min: 0, max: 1, step: 0.01 });

      const colour = pane.addFolder({ title: "Colour" });
      colour.addBinding(s, "palette", { options: Object.fromEntries(Object.keys(PALETTES).map((k) => [k, k])) });
      colour.addBinding(s, "background");

      pane.addButton({ title: "Reset" }).on("click", () => {
        Object.assign(s, DEFAULTS);
        pane.refresh();
      });
    },
    { liveRefresh: true },
  );

  const canvasRef = useCanvasLoop(({ ctx, width, height, dt, reducedMotion }) => {
    const s = settings.current;
    if (s.playing) s.progress = (s.progress + dt / s.loopSeconds) % 1;
    const t = reducedMotion ? 0.3 : s.progress;

    const N = Math.round(s.cellsPerRing);
    const half = Math.sin(Math.PI / N);
    const ratio = (1 + half) / (1 - half);
    // With staggered rings, odd rings sit half a cell round; only an even number of rings per loop
    // lands every ring back on a ring with the same offset.
    let levels = Math.round(s.loopLevels);
    if (s.stagger && levels % 2) levels += 1;

    const cx = width / 2;
    const cy = height / 2;
    const unit = Math.min(width, height) / 2;
    const diag = Math.hypot(width, height) / 2;
    const base = s.baseRadius * unit;
    const zoom = ratio ** (levels * t);
    const spin = ((Math.round(s.spinCells) * Math.PI * 2) / N) * t;
    const phase = t * Math.round(s.spiralTurns) * Math.PI * 2;
    const steps = Math.max(1, Math.round(s.steps));
    const palette = PALETTES[s.palette] ?? PALETTES.Ember;
    const colours = Array.from({ length: steps }, (_, i) => samplePalette(palette, steps === 1 ? 1 : i / (steps - 1)));

    ctx.fillStyle = s.background;
    ctx.fillRect(0, 0, width, height);

    const inner = Math.ceil(Math.log(base / 0.3) / Math.log(ratio)) + levels;
    const outer = Math.ceil(Math.log((diag * 1.5) / base) / Math.log(ratio));
    for (let L = -inner; L <= outer; L++) {
      const R = base * ratio ** L * zoom;
      const cellR = R * half;
      if (cellR < 0.3 || R - cellR > diag * 1.2) continue;
      const offset = s.stagger && ((L % 2) + 2) % 2 === 1 ? Math.PI / N : 0;
      const dist = R / unit;
      for (let k = 0; k < N; k++) {
        const angle = (k / N) * Math.PI * 2 + offset + spin;
        // Field value from this cell's centre in world space.
        let v: number;
        switch (s.field) {
          case "spiral":
            v = Math.cos(angle * s.arms + dist * s.twist - phase);
            break;
          case "log spiral":
            v = Math.cos(angle * s.arms + Math.log(dist) * s.twist - phase);
            break;
          case "rings":
            v = Math.cos(Math.log(dist) * s.twist * 2 - phase);
            break;
          case "pinwheel":
            v = Math.cos(angle * Math.max(1, s.arms) - phase);
            break;
          case "checker":
            v = Math.cos(angle * Math.max(1, s.arms) - phase) * Math.cos(Math.log(dist) * s.twist * 2 - phase);
            break;
        }
        const step = Math.min(Math.floor((v * 0.5 + 0.5) * steps), steps - 1);
        const level = steps === 1 ? 1 : step / (steps - 1);
        const size = cellR * (1 - s.gap) * (1 - s.sizeByValue * (1 - level));
        if (size < 0.2) continue;
        ctx.fillStyle = colours[step];
        drawShape(ctx, s.shape, cx + Math.cos(angle) * R, cy + Math.sin(angle) * R, size, angle);
      }
    }
  });

  return (
    <>
      <canvas ref={canvasRef} className="block h-screen w-full" aria-label="Rings of shapes zooming forever" />
      <div ref={paneRef} className={PANE_CLASS} />
    </>
  );
}
