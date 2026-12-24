"use client";

import { useEffect, useRef } from "react";

import { PANE_CLASS, samplePalette, usePane } from "../_lib/use-pane";
import { useCanvasLoop } from "../_lib/use-canvas-loop";

// Glyph field: a grid where a field decides what every cell shows.
//
// - Pattern vs content: the field (ripples, spiral, noise...) is a number per cell, sampled once at
//   the cell centre. The glyph set is just a lookup from that number to a picture.
// - Atlas: every glyph is drawn once into an offscreen canvas, already coloured for its step, and the
//   grid copies cells out of it with drawImage. Changing the glyph set or colours redraws the atlas.
// - Unlit state: dot-matrix glyphs draw their off dots dimly, like real hardware.

type GlyphSet = "dot-matrix" | "ascii" | "blocks" | "braille" | "dots" | "bars";
type Field = "ripples" | "spiral" | "noise" | "wave" | "radar";

type Settings = {
  field: Field;
  glyphs: GlyphSet;
  cell: number;
  frequency: number;
  speed: number;
  arms: number;
  rippleWidth: number;
  low: string;
  high: string;
  background: string;
  unlit: number;
  invert: boolean;
  contrast: number;
};

const DEFAULTS: Settings = {
  field: "ripples",
  glyphs: "dot-matrix",
  cell: 14,
  frequency: 4,
  speed: 1,
  arms: 3,
  rippleWidth: 0.06,
  low: "#1a2b6d",
  high: "#7cf7ff",
  background: "#05060a",
  unlit: 0.12,
  invert: false,
  contrast: 1,
};

// 5 × 7 dot-matrix digits, one string of 35 bits per digit.
const DOT_DIGITS = [
  "01110100011001110101110011000101110",
  "00100011000010000100001000010001110",
  "01110100010000100010001000100011111",
  "11111000100010000010000011000101110",
  "00010001100101010010111110001000010",
  "11111100001111000001000011000101110",
  "00110010001000011110100011000101110",
  "11111000010001000100010000100001000",
  "01110100011000101110100011000101110",
  "01110100011000101111000010001001100",
];
const TEXT_RAMPS: Partial<Record<GlyphSet, string[]>> = {
  ascii: [..." .:-=+*#%@"],
  blocks: [..." ░▒▓█"],
  braille: [..."⠀⠁⠃⠇⡇⡏⡟⡿⣿"],
  bars: [..." ▁▂▃▄▅▆▇█"],
};

function glyphCount(set: GlyphSet) {
  if (set === "dot-matrix") return 10;
  if (set === "dots") return 7;
  return TEXT_RAMPS[set]!.length;
}

// Draw every glyph of a set once, each coloured for its step.
function buildAtlas(s: Settings, cell: number, dpr: number) {
  const count = glyphCount(s.glyphs);
  const px = Math.max(2, Math.round(cell * dpr));
  const canvas = document.createElement("canvas");
  canvas.width = px * count;
  canvas.height = px;
  const ctx = canvas.getContext("2d")!;
  for (let i = 0; i < count; i++) {
    const colour = samplePalette([s.low, s.high], count === 1 ? 1 : i / (count - 1));
    const x0 = i * px;
    if (s.glyphs === "dot-matrix") {
      const pitch = px / 8;
      const r = pitch * 0.38;
      const ox = x0 + (px - pitch * 5) / 2 + pitch / 2;
      const oy = (px - pitch * 7) / 2 + pitch / 2;
      for (let b = 0; b < 35; b++) {
        const on = DOT_DIGITS[i][b] === "1";
        if (!on && s.unlit <= 0) continue;
        ctx.globalAlpha = on ? 1 : s.unlit;
        ctx.fillStyle = on ? colour : s.high;
        ctx.beginPath();
        ctx.arc(ox + (b % 5) * pitch, oy + Math.floor(b / 5) * pitch, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (s.glyphs === "dots") {
      const r = (px / 2) * (i / (count - 1)) * 0.9;
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(x0 + px / 2, px / 2, r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = colour;
      ctx.font = `${Math.round(px * 0.95)}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(TEXT_RAMPS[s.glyphs]![i], x0 + px / 2, px / 2 + px * 0.04);
    }
  }
  return { canvas, px, count };
}

// Smooth value noise in 3D (x, y, time), roughly 0..1.
function hash(x: number, y: number, z: number) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fy = y - yi;
  const fz = z - zi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const w = fz * fz * (3 - 2 * fz);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const plane = (zz: number) =>
    lerp(
      lerp(hash(xi, yi, zz), hash(xi + 1, yi, zz), u),
      lerp(hash(xi, yi + 1, zz), hash(xi + 1, yi + 1, zz), u),
      v,
    );
  return lerp(plane(zi), plane(zi + 1), w);
}

export function GlyphField() {
  const settings = useRef<Settings>({ ...DEFAULTS });
  const stateRef = useRef({
    time: 0,
    pointer: { x: 0.5, y: 0.5, active: false },
    ripples: [] as { x: number; y: number; born: number }[],
    atlas: null as ReturnType<typeof buildAtlas> | null,
    atlasKey: "",
  });

  const paneRef = usePane("Glyph field", (pane) => {
    const s = settings.current;
    const f = pane.addFolder({ title: "Field" });
    f.addBinding(s, "field", {
      options: { "Cursor ripples": "ripples", Spiral: "spiral", Noise: "noise", Wave: "wave", Radar: "radar" },
    });
    f.addBinding(s, "frequency", { min: 0.5, max: 20, step: 0.1 });
    f.addBinding(s, "speed", { min: -4, max: 4, step: 0.05 });
    f.addBinding(s, "arms", { min: 1, max: 12, step: 1 });
    f.addBinding(s, "rippleWidth", { label: "click ripple width", min: 0.01, max: 0.3, step: 0.005 });
    f.addBinding(s, "contrast", { min: 0.2, max: 3, step: 0.01 });
    f.addBinding(s, "invert");

    const g = pane.addFolder({ title: "Glyphs" });
    g.addBinding(s, "glyphs", {
      options: {
        "Dot-matrix digits": "dot-matrix",
        ASCII: "ascii",
        Blocks: "blocks",
        Braille: "braille",
        Dots: "dots",
        Bars: "bars",
      },
    });
    g.addBinding(s, "cell", { label: "cell (px)", min: 6, max: 48, step: 1 });
    g.addBinding(s, "unlit", { label: "unlit dots", min: 0, max: 0.5, step: 0.01 });

    const c = pane.addFolder({ title: "Colour" });
    c.addBinding(s, "low");
    c.addBinding(s, "high");
    c.addBinding(s, "background");

    pane.addButton({ title: "Reset" }).on("click", () => {
      Object.assign(s, DEFAULTS);
      pane.refresh();
    });
  });

  const canvasRef = useCanvasLoop(({ ctx, width, height, dt }) => {
    const s = settings.current;
    const state = stateRef.current;
    state.time += dt * s.speed;
    const time = state.time;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const key = `${s.glyphs}|${s.cell}|${s.low}|${s.high}|${s.unlit}|${dpr}`;
    if (key !== state.atlasKey || !state.atlas) {
      state.atlasKey = key;
      state.atlas = buildAtlas(s, s.cell, dpr);
    }
    const { canvas: atlas, px, count } = state.atlas;

    ctx.fillStyle = s.background;
    ctx.fillRect(0, 0, width, height);

    const cell = s.cell;
    const cols = Math.ceil(width / cell);
    const rows = Math.ceil(height / cell);
    const unit = Math.min(width, height);
    const ox = (width - cols * cell) / 2;
    const oy = (height - rows * cell) / 2;
    const p = state.pointer;
    state.ripples = state.ripples.filter((r) => time - r.born < 6);
    const freq = s.frequency;

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        // Sample the field once, at the cell centre, in units of the shorter screen side.
        const x = (ox + (col + 0.5) * cell) / unit;
        const y = (oy + (row + 0.5) * cell) / unit;
        const cx = width / 2 / unit;
        const cy = height / 2 / unit;
        let v: number;
        switch (s.field) {
          case "ripples": {
            const px0 = p.active ? (p.x * width) / unit : cx;
            const py0 = p.active ? (p.y * height) / unit : cy;
            const d = Math.hypot(x - px0, y - py0);
            v = (0.5 + 0.5 * Math.cos(d * freq * 6 - time * 4)) * (0.35 + 0.65 * Math.exp(-d * 1.2));
            for (const r of state.ripples) {
              const age = time - r.born;
              const dr = Math.hypot(x - r.x, y - r.y) - age * 0.35;
              v += Math.exp(-(dr * dr) / (s.rippleWidth * s.rippleWidth)) * Math.max(0, 1 - age / 6);
            }
            break;
          }
          case "spiral": {
            const dx = x - cx;
            const dy = y - cy;
            v = 0.5 + 0.5 * Math.cos(Math.atan2(dy, dx) * s.arms + Math.hypot(dx, dy) * freq * 4 - time * 2);
            break;
          }
          case "noise":
            v = noise3(x * freq, y * freq, time * 0.4) * 0.65 + noise3(x * freq * 2.3, y * freq * 2.3, time * 0.7) * 0.35;
            break;
          case "wave":
            v = 0.5 + 0.25 * Math.sin(x * freq * 3 + time * 1.5) + 0.25 * Math.sin(y * freq * 2.1 - time * 1.1 + x * 2);
            break;
          case "radar": {
            const dx = x - cx;
            const dy = y - cy;
            const a = (Math.atan2(dy, dx) - time * 1.5) / (Math.PI * 2);
            const sweep = ((a % 1) + 1) % 1;
            const rings = 0.5 + 0.5 * Math.cos(Math.hypot(dx, dy) * freq * 6);
            v = sweep ** 6 * (0.6 + 0.4 * rings);
            break;
          }
        }
        v = (v - 0.5) * s.contrast + 0.5;
        if (s.invert) v = 1 - v;
        const step = Math.min(count - 1, Math.max(0, Math.floor(v * count)));
        ctx.drawImage(atlas, step * px, 0, px, px, ox + col * cell, oy + row * cell, cell, cell);
      }
    }
  });

  // Pointer tracking and click ripples (in the same units as the field).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const state = stateRef.current;
    const move = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      state.pointer = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, active: true };
    };
    const leave = () => {
      state.pointer.active = false;
    };
    const down = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const unit = Math.min(r.width, r.height);
      state.ripples.push({ x: (e.clientX - r.left) / unit, y: (e.clientY - r.top) / unit, born: state.time });
    };
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerleave", leave);
    canvas.addEventListener("pointerdown", down);
    return () => {
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("pointerdown", down);
    };
  }, [canvasRef]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="block h-screen w-full cursor-crosshair"
        aria-label="A grid of glyphs driven by a moving field; move and click to make ripples"
      />
      <div ref={paneRef} className={PANE_CLASS} />
      <p className="pointer-events-none fixed bottom-3 left-3 font-mono text-[11px] text-white/50">
        move to steer · click to drop a ripple
      </p>
    </>
  );
}
