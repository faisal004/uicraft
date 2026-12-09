"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Liquid, type FrameFn, type Spike, clamp, crown, localPoint, rnd, sp, spring, useSim } from "./liquid";
import { audio, bed, bubble, bubbler, chord, crackler, grain, gulp, hum, plip, thud } from "./sound";

export const fill: CSSProperties = { position: "absolute", inset: 0 };
export const caption: CSSProperties = {
  position: "absolute", left: 0, right: 0, bottom: 14, textAlign: "center", pointerEvents: "none",
  font: "500 10.5px/1 ui-sans-serif, system-ui, sans-serif", letterSpacing: ".22em", textTransform: "uppercase", color: "rgba(52,46,38,.55)",
};
const ghost: CSSProperties = {
  background: "transparent", border: 0, padding: 0, margin: 0, cursor: "pointer", color: "rgba(52,46,38,.7)",
  font: "500 10.5px/1 ui-sans-serif, system-ui, sans-serif", letterSpacing: ".18em", textTransform: "uppercase",
};

export function FerroSlider() {
  const sim = useSim(() => ({ v: 0.35, head: sp(), tail: sp(), drop: sp(), drag: false, after: 0, ready: false, x0: 0, x1: 1, hum: hum(), bub: bubbler() }));
  const [val, setVal] = useState(35);
  useEffect(() => () => sim().hum.stop(), [sim]);
  const set = (v: number) => { sim().v = clamp(v, 0, 1); setVal(Math.round(sim().v * 100)); };
  const frame: FrameFn = (dt, w, h, t) => {
    const s = sim();
    s.x0 = 56; s.x1 = w - 56;
    const y = h / 2 - 8, tx = s.x0 + s.v * (s.x1 - s.x0);
    if (!s.ready) { s.head.x = s.tail.x = s.drop.x = tx; s.ready = true; }
    spring(s.head, tx, 22, 0.55, dt); spring(s.tail, s.head.x, 11, 0.6, dt); spring(s.drop, s.tail.x, 7, 0.5, dt);
    const speed = Math.abs(s.head.v);
    s.after = Math.max(0, s.after - dt);
    s.hum.set(s.drag || s.after > 0 ? 0.012 + 0.04 * s.v : 0, 55 + 140 * s.v);
    s.bub(dt, Math.min(speed / 30, 30), 200, 620, 0.035);
    const r = 20;
    return {
      wells: [[w / 2, y, (s.x1 - s.x0) / 2 + 26, 26]],
      blobs: [[s.head.x, y, r], [s.tail.x, y, r * 0.8], [s.drop.x, y, r * 0.55]],
      spikes: crown(s.head.x, y, r, 12, s.v * 30 * (1 - Math.min(speed / 600, 0.8)), t, t * 0.2),
      glow: s.v * 0.5,
    };
  };
  return (
    <Liquid frame={frame}>
      <div
        role="slider" tabIndex={0} aria-label="Volume" aria-valuemin={0} aria-valuemax={100} aria-valuenow={val}
        style={{ ...fill, cursor: "ew-resize", outline: "none" }}
        onPointerDown={(e) => { audio(); e.currentTarget.setPointerCapture(e.pointerId); sim().drag = true; set((localPoint(e, e.currentTarget)[0] - sim().x0) / (sim().x1 - sim().x0)); }}
        onPointerMove={(e) => { if (sim().drag) set((localPoint(e, e.currentTarget)[0] - sim().x0) / (sim().x1 - sim().x0)); }}
        onPointerUp={() => { sim().drag = false; sim().after = 0.5; }}
        onKeyDown={(e) => {
          const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 0.05 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -0.05 : 0;
          if (d) { e.preventDefault(); audio(); set(sim().v + d); sim().after = 0.5; }
        }}
      />
      <div style={caption}>Volume {val}%</div>
    </Liquid>
  );
}

const MODES = ["Day", "Dusk", "Night", "Void"];
const NOTES = [196, 247, 294, 392];
type Drop = { x: number; y: number; vx: number; vy: number; r: number };

export function FerroSegmented() {
  const sim = useSim(() => ({ sel: 0, head: sp(), tail: sp(), drops: [] as Drop[], arrived: true, ready: false, y: 0, w: 1 }));
  const [sel, setSel] = useState(0);
  const pick = (i: number) => {
    audio();
    if (i === sim().sel) return;
    const dir = Math.sign(i - sim().sel), n = 1 + Math.abs(i - sim().sel);
    for (let k = 0; k < n; k++) sim().drops.push({ x: sim().head.x, y: sim().y, vx: -dir * rnd(120, 320), vy: rnd(-160, 160), r: rnd(5, 9) });
    sim().sel = i; sim().arrived = false; setSel(i);
    thud(150, 90, 0.08, 0.18);
    bubble(NOTES[i], 0.12, 0.12);
  };
  const frame: FrameFn = (dt, w, h, t) => {
    const s = sim();
    const n = MODES.length, y = h / 2 - 12;
    s.y = y; s.w = w;
    const cx = (i: number) => (w * (i + 1)) / (n + 1);
    if (!s.ready) { s.head.x = s.tail.x = cx(0); s.ready = true; }
    spring(s.head, cx(s.sel), 16, 0.5, dt); spring(s.tail, s.head.x, 8, 0.7, dt);
    if (!s.arrived && Math.abs(s.head.x - cx(s.sel)) < 3) { s.arrived = true; bubble(160, 0.14, 0.12); }
    for (let i = s.drops.length - 1; i >= 0; i--) {
      const d = s.drops[i];
      d.vx += (s.head.x - d.x) * 20 * dt; d.vy += (y - d.y) * 20 * dt;
      d.vx *= Math.exp(-dt * 2.5); d.vy *= Math.exp(-dt * 2.5);
      d.x += d.vx * dt; d.y += d.vy * dt;
      if (Math.hypot(d.x - s.head.x, d.y - y) < 18) { s.drops.splice(i, 1); plip(); }
    }
    const speed = Math.abs(s.head.v);
    return {
      wells: MODES.map((_, i) => [cx(i), y, 30, 30] as [number, number, number, number]),
      blobs: [[s.head.x, y, 19], [s.tail.x, y, 14], ...s.drops.map((d) => [d.x, d.y, d.r] as [number, number, number])],
      spikes: crown(s.head.x, y, 19, 9, 12 * (1 - Math.min(speed / 250, 1)), t),
    };
  };
  return (
    <Liquid frame={frame}>
      <div role="radiogroup" aria-label="Mode" style={fill}>
        {MODES.map((m, i) => (
          <button
            key={m} role="radio" aria-checked={sel === i} onClick={() => pick(i)}
            style={{ ...ghost, position: "absolute", left: `${((i + 1) / (MODES.length + 1)) * 100}%`, top: "calc(50% - 46px)", width: 72, height: 88, transform: "translateX(-50%)", display: "flex", alignItems: "flex-end", justifyContent: "center", fontWeight: sel === i ? 700 : 500 }}
          >
            {m}
          </button>
        ))}
      </div>
    </Liquid>
  );
}

export function FerroHold() {
  const sim = useSim(() => ({ p: 0, holding: false, done: 0, burst: 0, hum: hum(), crack: crackler() }));
  const [label, setLabel] = useState("Hold to delete");
  useEffect(() => () => sim().hum.stop(), [sim]);
  const frame: FrameFn = (dt, w, h, t) => {
    const s = sim();
    if (s.done > 0) {
      s.done -= dt;
      if (s.done <= 0) { s.p = 0; setLabel("Hold to delete"); }
    } else if (s.holding) {
      s.p += dt / 1.5;
      if (s.p >= 1) {
        s.p = 1; s.holding = false; s.done = 1.6; s.burst = 1;
        chord([329.63, 493.88, 659.25, 987.77], 1.8, 0.05);
        thud(70, 40, 0.3, 0.35);
        setLabel("Deleted");
      }
    } else s.p = Math.max(0, s.p - dt * 3);
    s.burst *= Math.exp(-dt * 3);
    s.hum.set(s.holding ? 0.01 + 0.05 * s.p : 0, 50 + 200 * s.p);
    s.crack(dt, s.holding ? s.p * 70 : 0, 0.018);
    const cx = w / 2, cy = h / 2 - 10, r = 24 + 14 * s.p;
    return {
      wells: [[cx, cy, 70, 70]],
      blobs: [[cx, cy, r]],
      spikes: crown(cx, cy, r, 18, s.p * 40 + s.burst * 30, t, t * (0.2 + s.p)),
      glow: s.p * 0.7 + s.burst,
    };
  };
  const release = () => {
    if (!sim().holding) return;
    sim().holding = false;
    if (sim().p > 0.05 && sim().p < 1) gulp();
  };
  return (
    <Liquid frame={frame}>
      <button
        aria-label={label}
        style={{ ...ghost, ...fill }}
        onPointerDown={(e) => { audio(); e.currentTarget.setPointerCapture(e.pointerId); if (sim().done <= 0) { sim().holding = true; grain(1900, 0.7, 0.01, 0.06); } }}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); audio(); if (sim().done <= 0) sim().holding = true; } }}
        onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") release(); }}
      />
      <div style={caption}>{label}</div>
    </Liquid>
  );
}

const RANGE = (135 * Math.PI) / 180;

export function FerroDial() {
  const sim = useSim(() => ({ target: -RANGE, head: sp(-RANGE), tail: sp(-RANGE), drag: false, step: 0, cx: 0, cy: 0, bub: bubbler() }));
  const [val, setVal] = useState(0);
  const frame: FrameFn = (dt, w, h, t) => {
    const s = sim();
    s.cx = w / 2; s.cy = h / 2 - 8;
    spring(s.head, s.target, 18, 0.6, dt); spring(s.tail, s.head.x, 9, 0.65, dt);
    const v = (s.head.x + RANGE) / (2 * RANGE);
    const step = Math.round(v * 20);
    if (step !== s.step) { s.step = step; grain(2600, 4, 0.006, 0.08); }
    const om = s.head.v;
    s.bub(dt, Math.min(Math.abs(om) * 6, 30), 220, 700, 0.035);
    const R = 60, at = (a: number) => [s.cx + R * Math.sin(a), s.cy - R * Math.cos(a)];
    const [hx, hy] = at(s.head.x), [tx, ty] = at(s.tail.x);
    const out = s.head.x - Math.PI / 2;
    const spikes: Spike[] = [];
    for (let k = -3; k <= 3; k++) {
      const a = out + k * 0.32 - om * 0.12;
      spikes.push([hx + Math.cos(a) * 10, hy + Math.sin(a) * 10, a, 14 + 34 * v * (1 + 0.1 * Math.sin(t * 3 + k)), 4.5]);
    }
    return { wells: [[s.cx, s.cy, 96, 96]], blobs: [[hx, hy, 19], [tx, ty, 14]], spikes, glow: v * 0.5 };
  };
  const aim = (e: React.PointerEvent<HTMLDivElement>) => {
    const [x, y] = localPoint(e, e.currentTarget);
    sim().target = clamp(Math.atan2(x - sim().cx, -(y - sim().cy)), -RANGE, RANGE);
    setVal(Math.round(((sim().target + RANGE) / (2 * RANGE)) * 20));
  };
  return (
    <Liquid frame={frame}>
      <div
        role="slider" tabIndex={0} aria-label="Gain" aria-valuemin={0} aria-valuemax={20} aria-valuenow={val}
        style={{ ...fill, cursor: "grab", outline: "none" }}
        onPointerDown={(e) => { audio(); e.currentTarget.setPointerCapture(e.pointerId); sim().drag = true; aim(e); }}
        onPointerMove={(e) => { if (sim().drag) aim(e); }}
        onPointerUp={() => { sim().drag = false; }}
        onKeyDown={(e) => {
          const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
          if (!d) return;
          e.preventDefault(); audio();
          const nv = clamp(val + d, 0, 20);
          sim().target = -RANGE + (nv / 20) * 2 * RANGE; setVal(nv);
        }}
      />
      <div style={{ ...caption, bottom: "auto", top: "calc(50% - 14px)", fontSize: 13 }}>{val}</div>
      <div style={caption}>Gain</div>
    </Liquid>
  );
}

export function FerroMercury() {
  const tiltRef = useRef<HTMLDivElement>(null);
  const sim = useSim(() => ({ on: false, tilt: sp(-1), x: -1000, v: 0, gamma: null as number | null, lim: 0, bed: bed() }));
  const [on, setOn] = useState(false);
  useEffect(() => {
    const f = (e: DeviceOrientationEvent) => { if (e.gamma != null) sim().gamma = e.gamma; };
    window.addEventListener("deviceorientation", f);
    return () => { window.removeEventListener("deviceorientation", f); sim().bed.stop(); };
  }, [sim]);
  const frame: FrameFn = (dt, w, h) => {
    const s = sim();
    const y = h / 2 - 8, half = w / 2 - 80, r = 22;
    s.lim = half - r + 20;
    spring(s.tilt, s.gamma != null ? clamp(s.gamma / 25, -1, 1) : s.on ? 1 : -1, 6, 0.8, dt);
    if (s.x < -900) s.x = -s.lim;
    s.v += 1100 * s.tilt.x * dt;
    s.v *= Math.exp(-dt * 0.9);
    s.x += s.v * dt;
    if (Math.abs(s.x) > s.lim) {
      const hit = Math.abs(s.v);
      s.x = Math.sign(s.x) * s.lim; s.v *= -0.22;
      if (hit > 60) { thud(95, 45, 0.14, Math.min(hit / 700, 0.45), Math.sign(s.x) * 0.6); grain(900, 1, 0.03, Math.min(hit / 4000, 0.08)); }
    }
    const nowOn = s.x > 0;
    if (nowOn !== on) setOn(nowOn);
    s.bed.set(Math.min(Math.abs(s.v) / 600, 1) * 0.14, 110 + Math.abs(s.v) * 0.7);
    if (tiltRef.current) tiltRef.current.style.transform = `rotate(${s.tilt.x * 4}deg) scale(1.05)`;
    const cx = w / 2 + s.x;
    return {
      wells: [[w / 2, y, half + 20, 26]],
      blobs: [[cx, y, r], [cx - s.v * 0.025, y, r * 0.85]],
      k: 14,
      thick: 22,
    };
  };
  return (
    <div style={{ overflow: "hidden", background: "#cccccf" }}>
    <div ref={tiltRef}>
      <Liquid frame={frame} material="mercury" bg={[0.8, 0.8, 0.81]}>
        <button
          role="switch" aria-checked={on} aria-label="Mercury switch"
          style={{ ...ghost, ...fill }}
          onClick={() => { audio(); sim().on = !sim().on; }}
        />
        <div style={caption}>{on ? "On" : "Off"} · tilt your phone or click</div>
      </Liquid>
    </div>
    </div>
  );
}
