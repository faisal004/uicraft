"use client";

import { useRef } from "react";

import { PANE_CLASS, usePane } from "../_lib/use-pane";
import { useCanvasLoop } from "../_lib/use-canvas-loop";

// UI inception: an app window whose main panel shows the same window, forever (the Droste effect).
//
// The window is 160 × 100 units. Its content panel is the whole window scaled by `s` about the
// centre c = (80, 50), so level k is drawn with  p → c + s^k · rotate(k·twist) · (p − c).
// Zooming is the same formula with k replaced by depth = k − t·levels: at t = 1 every level sits
// where the next one out was at t = 0, so the loop is seamless. Anything that depends on depth
// (tint, twist) must use that same continuous depth, never the integer k, or it pops at the seam.

const W = 160;
const H = 100;

type Settings = {
  playing: boolean;
  progress: number;
  loopSeconds: number;
  levelsPerLoop: number;
  scale: number; // content panel size relative to the window
  twist: number; // degrees of rotation per level
  hueStart: number;
  hueStep: number; // hue shift per level
  saturation: number;
  theme: "dark" | "light";
  radius: number;
  showFixedPoint: boolean;
};

const DEFAULTS: Settings = {
  playing: true,
  progress: 0,
  loopSeconds: 5,
  levelsPerLoop: 1,
  scale: 0.7,
  twist: 0,
  hueStart: 12,
  hueStep: 28,
  saturation: 80,
  theme: "dark",
  radius: 4,
  showFixedPoint: false,
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

// One level of the window in window units. `hue` is continuous so tints morph smoothly with depth.
function drawWindow(ctx: CanvasRenderingContext2D, s: Settings, hue: number, t: number) {
  const dark = s.theme === "dark";
  const mx = (W / 2) * (1 - s.scale); // side margin around the content panel
  const my = (H / 2) * (1 - s.scale); // top/bottom margin
  const sat = s.saturation;
  const accent = `hsl(${hue} ${sat}% ${dark ? 60 : 50}%)`;
  const surface = dark ? `hsl(${hue} 14% 9%)` : `hsl(${hue} 30% 97%)`;
  const chrome = dark ? `hsl(${hue} 12% 14%)` : `hsl(${hue} 20% 91%)`;
  const ink = dark ? `hsl(${hue} 10% 70% / 0.55)` : `hsl(${hue} 15% 30% / 0.45)`;

  // Window body
  roundRect(ctx, 0, 0, W, H, s.radius);
  ctx.fillStyle = surface;
  ctx.fill();
  ctx.save();
  ctx.clip();

  // Title bar with traffic lights and a title
  const bar = my * 0.5;
  ctx.fillStyle = chrome;
  ctx.fillRect(0, 0, W, bar);
  const dot = bar * 0.22;
  ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => {
    ctx.beginPath();
    ctx.arc(bar * 0.6 + i * dot * 3, bar / 2, dot, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
  });
  ctx.fillStyle = ink;
  roundRect(ctx, W / 2 - 14, bar * 0.38, 28, bar * 0.24, 1);
  ctx.fill();

  // Toolbar line under the title bar
  ctx.fillStyle = ink;
  roundRect(ctx, mx, bar + (my - bar) * 0.3, 40, (my - bar) * 0.3, 1);
  ctx.fill();
  ctx.fillStyle = accent;
  roundRect(ctx, W - mx - 14, bar + (my - bar) * 0.2, 14, (my - bar) * 0.5, 1.5);
  ctx.fill();

  // Sidebar: nav items, one highlighted
  const itemH = Math.min(5, (H - 2 * my) / 9);
  for (let i = 0; i < 7; i++) {
    const y = my + 2 + i * itemH * 1.4;
    const active = i === 2;
    if (active) {
      ctx.fillStyle = `hsl(${hue} ${sat}% 50% / 0.18)`;
      roundRect(ctx, 2, y - itemH * 0.2, mx - 4, itemH, 1.2);
      ctx.fill();
    }
    ctx.fillStyle = active ? accent : ink;
    roundRect(ctx, 4, y + itemH * 0.15, (mx - 8) * (0.5 + ((i * 37) % 5) / 10), itemH * 0.35, 0.8);
    ctx.fill();
  }

  // Right rail: small stat cards
  for (let i = 0; i < 3; i++) {
    const y = my + 2 + i * ((H - 2 * my) / 3);
    const h = (H - 2 * my) / 3 - 3;
    ctx.fillStyle = chrome;
    roundRect(ctx, W - mx + 2, y, mx - 4, h, 1.5);
    ctx.fill();
    ctx.fillStyle = i === 0 ? accent : ink;
    roundRect(ctx, W - mx + 4, y + h * 0.25, (mx - 8) * 0.6, h * 0.18, 0.8);
    ctx.fill();
    ctx.fillStyle = ink;
    roundRect(ctx, W - mx + 4, y + h * 0.6, (mx - 8) * 0.85, h * 0.12, 0.8);
    ctx.fill();
  }

  // Footer: a progress bar synced to the loop (t loops, so it stays seamless)
  ctx.fillStyle = chrome;
  roundRect(ctx, mx, H - my + (my * 0.35), W - 2 * mx, my * 0.3, 1);
  ctx.fill();
  ctx.fillStyle = accent;
  roundRect(ctx, mx, H - my + (my * 0.35), (W - 2 * mx) * t, my * 0.3, 1);
  ctx.fill();

  // Content panel outline (the next level is drawn inside it)
  ctx.strokeStyle = accent;
  ctx.lineWidth = 0.6;
  roundRect(ctx, mx, my, W - 2 * mx, H - 2 * my, s.radius * s.scale);
  ctx.stroke();
  ctx.restore();
}

export function UiInception() {
  const settings = useRef<Settings>({ ...DEFAULTS });

  const paneRef = usePane(
    "UI inception",
    (pane) => {
      const s = settings.current;
      const anim = pane.addFolder({ title: "Animation" });
      anim.addBinding(s, "playing");
      anim.addBinding(s, "progress", { min: 0, max: 0.9999, step: 0.0001 });
      anim.addBinding(s, "loopSeconds", { label: "loop (s)", min: 1, max: 20, step: 0.5 });
      anim.addBinding(s, "levelsPerLoop", { label: "levels / loop", min: 1, max: 4, step: 1 });

      const layout = pane.addFolder({ title: "Layout" });
      layout.addBinding(s, "scale", { label: "panel scale", min: 0.4, max: 0.9, step: 0.005 });
      layout.addBinding(s, "twist", { label: "twist (° / level)", min: -45, max: 45, step: 0.5 });
      layout.addBinding(s, "radius", { label: "corner radius", min: 0, max: 12, step: 0.5 });
      layout.addBinding(s, "showFixedPoint", { label: "fixed point" });

      const colour = pane.addFolder({ title: "Colour" });
      colour.addBinding(s, "theme", { options: { Dark: "dark", Light: "light" } });
      colour.addBinding(s, "hueStart", { label: "hue", min: 0, max: 360, step: 1 });
      colour.addBinding(s, "hueStep", { label: "hue / level", min: -120, max: 120, step: 1 });
      colour.addBinding(s, "saturation", { min: 0, max: 100, step: 1 });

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
    const t = reducedMotion ? 0 : s.progress;
    const levels = Math.round(s.levelsPerLoop);
    const twist = (s.twist * Math.PI) / 180;

    ctx.fillStyle = s.theme === "dark" ? "#050507" : "#e9e9ee";
    ctx.fillRect(0, 0, width, height);

    // Fit level 0 (at t = 0) to the screen, centred on the zoom's fixed point.
    const fit = Math.min(width / W, height / H) * 0.86;
    const diag = Math.hypot(width, height) / 2;
    // Start at the smallest level that still covers the whole screen, then draw inward.
    let k = Math.floor(levels * t + Math.log(diag / (fit * (H / 2))) / Math.log(s.scale));
    for (let i = 0; i < 60; i++, k++) {
      const depth = k - levels * t;
      const zoom = fit * s.scale ** depth;
      if (zoom * W < 2) break;
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.rotate(twist * depth);
      ctx.scale(zoom, zoom);
      ctx.translate(-W / 2, -H / 2);
      drawWindow(ctx, s, s.hueStart + depth * s.hueStep, t);
      ctx.restore();
    }

    if (s.showFixedPoint) {
      ctx.strokeStyle = "#ff3b30";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, 6, 0, Math.PI * 2);
      ctx.moveTo(width / 2 - 12, height / 2);
      ctx.lineTo(width / 2 + 12, height / 2);
      ctx.moveTo(width / 2, height / 2 - 12);
      ctx.lineTo(width / 2, height / 2 + 12);
      ctx.stroke();
    }
  });

  return (
    <>
      <canvas ref={canvasRef} className="block h-screen w-full" aria-label="An app window that contains itself, zooming forever" />
      <div ref={paneRef} className={PANE_CLASS} />
    </>
  );
}
