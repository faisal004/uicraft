"use client";

import { useEffect, useState } from "react";
import { Liquid, type Blob, type FrameFn, type Spike, crown, localPoint, rnd, sp, spring, useSim } from "./liquid";
import { audio, bed, bubble, bubbler, crackler, grain, gulp, output, plip, thud } from "./sound";
import { caption, fill } from "./controls";

const ghost = { background: "transparent", border: 0, padding: 0, margin: 0, cursor: "pointer" } as const;

export function FerroHoney() {
  const sim = useSim(() => ({ on: false, head: sp(), tail: sp(), broken: false, ready: false, bed: bed() }));
  const [on, setOn] = useState(false);
  useEffect(() => () => sim().bed.stop(), [sim]);
  const frame: FrameFn = (dt, w, h) => {
    const s = sim();
    const y = h / 2 - 8, half = w / 2 - 80, tx = w / 2 + (s.on ? 1 : -1) * (half - 4);
    if (!s.ready) { s.head.x = s.tail.x = tx; s.ready = true; }
    spring(s.head, tx, 3.2, 0.95, dt); spring(s.tail, s.head.x, 1.4, 1.0, dt);
    const gap = Math.abs(s.head.x - s.tail.x);
    if (!s.broken && gap > 170) { s.broken = true; grain(2400, 3, 0.02, 0.1); bubble(320, 0.08, 0.1); }
    else if (s.broken && gap < 30) { s.broken = false; gulp(); }
    s.bed.set(Math.min(Math.abs(s.head.v) / 300, 1) * 0.1, 140);
    const blobs: Blob[] = [[s.head.x, y, 24], [s.tail.x, y, 21]];
    if (!s.broken) {
      for (let k = 1; k < 9; k++) {
        const f = k / 9, mid = Math.abs(2 * f - 1);
        blobs.push([s.tail.x + (s.head.x - s.tail.x) * f, y, Math.max(2.5, 12 * (1 - gap / 200)) * (0.55 + 0.45 * mid)]);
      }
    }
    return { wells: [[w / 2, y, half + 22, 28]], blobs, k: 16 };
  };
  return (
    <Liquid frame={frame} material="honey" bg={[0.84, 0.8, 0.72]}>
      <button role="switch" aria-checked={on} aria-label="Slow mode" style={{ ...ghost, ...fill }} onClick={() => { audio(); sim().on = !sim().on; setOn(sim().on); }} />
      <div style={caption}>Slow mode {on ? "on" : "off"}</div>
    </Liquid>
  );
}

type Lump = { y: number; vy: number; r: number; temp: number; ph: number };

export function FerroLava() {
  const sim = useSim(() => ({
    p: 0, hold: 0, ready: false,
    lumps: Array.from({ length: 6 }, (_, i): Lump => ({ y: 0, vy: 0, r: 13 + (i % 3) * 4, temp: i / 6, ph: i * 1.7 })),
  }));
  const [pct, setPct] = useState(0);
  const frame: FrameFn = (dt, w, h, t) => {
    const s = sim();
    const cx = w / 2, cy = h / 2 - 6, hh = h / 2 - 34, top = cy - hh + 22, bottom = cy + hh - 22;
    if (!s.ready) { s.lumps.forEach((l, i) => { l.y = bottom - i * 8; }); s.ready = true; }
    if (s.hold > 0) { s.hold -= dt; if (s.hold <= 0) s.p = 0; }
    else { s.p = Math.min(1, s.p + dt / 7); if (s.p >= 1) s.hold = 1.2; }
    const n = Math.round(s.p * 100);
    if (n !== pct) setPct(n);
    const speed = 0.35 + s.p;
    const blobs: Blob[] = [];
    s.lumps.forEach((l, i) => {
      if (l.y > bottom - 25) l.temp = Math.min(1, l.temp + dt * 0.5 * speed);
      if (l.y < top + 25) l.temp = Math.max(0, l.temp - dt * 0.5 * speed);
      const before = l.vy;
      l.vy += (0.5 - l.temp) * 260 * speed * dt;
      l.vy *= Math.exp(-dt * 1.6);
      l.y += l.vy * dt;
      if (l.y < top) { l.y = top; l.vy = Math.abs(l.vy) * 0.2; }
      if (l.y > bottom) { l.y = bottom; l.vy = -Math.abs(l.vy) * 0.2; }
      if (Math.sign(before) !== Math.sign(l.vy) && Math.abs(before) > 25) bubble(rnd(90, 160), 0.2, 0.05);
      blobs.push([cx + Math.sin(t * 0.7 + l.ph) * 14, l.y, l.r * (0.85 + 0.15 * Math.sin(t * 1.3 + i))]);
    });
    blobs.push([cx, bottom + 14, 30]);
    return { wells: [[cx, cy, 46, hh]], blobs, k: 26, thick: 20, glow: 0.4 + 0.6 * s.p };
  };
  return (
    <Liquid frame={frame} material="lava" bg={[0.2, 0.17, 0.16]}>
      <div role="progressbar" aria-label="Loading" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} style={fill} onPointerDown={() => audio()} />
      <div style={{ ...caption, color: "rgba(255,220,190,.6)" }}>Loading {pct}%</div>
    </Liquid>
  );
}

const PADS = [{ label: "Buy", x: 0.32 }, { label: "Share", x: 0.68 }];

export function FerroCursor() {
  const sim = useSim(() => ({ px: 0, py: 0, inside: false, hx: sp(), hy: sp(), tx: sp(), ty: sp(), dx: sp(), dy: sp(), hov: sp(), ready: false, crack: crackler(), bub: bubbler() }));
  const frame: FrameFn = (dt, w, h, t) => {
    const s = sim();
    const tray: [number, number] = [44, h - 44], by = h * 0.42;
    if (!s.ready) { s.hx.x = s.tx.x = s.dx.x = tray[0]; s.hy.x = s.ty.x = s.dy.x = tray[1]; s.ready = true; }
    const gx = s.inside ? s.px : tray[0], gy = s.inside ? s.py : tray[1];
    spring(s.hx, gx, 10, 0.55, dt); spring(s.hy, gy, 10, 0.55, dt);
    spring(s.tx, s.hx.x, 6, 0.6, dt); spring(s.ty, s.hy.x, 6, 0.6, dt);
    spring(s.dx, s.tx.x, 4, 0.6, dt); spring(s.dy, s.ty.x, 4, 0.6, dt);
    const over = s.inside && PADS.some((p) => Math.abs(s.px - w * p.x) < 62 && Math.abs(s.py - by) < 24);
    spring(s.hov, over ? 1 : 0, 9, 0.7, dt);
    const speed = Math.hypot(s.hx.v, s.hy.v);
    s.crack(dt, s.hov.x * 45, 0.02);
    s.bub(dt, Math.min(speed / 40, 25), 220, 700, 0.03);
    return {
      wells: [...PADS.map((p) => [w * p.x, by, 62, 24] as [number, number, number, number]), [tray[0], tray[1], 28, 28]],
      blobs: [[s.hx.x, s.hy.x, 16], [s.tx.x, s.ty.x, 12], [s.dx.x, s.dy.x, 8]],
      spikes: crown(s.hx.x, s.hy.x, 16, 12, s.hov.x * 24, t, t * 0.4, 4),
      glow: s.hov.x * 0.4,
    };
  };
  return (
    <Liquid frame={frame}>
      <div
        style={{ ...fill, cursor: "none" }}
        onPointerMove={(e) => { const [x, y] = localPoint(e, e.currentTarget); sim().px = x; sim().py = y; sim().inside = true; }}
        onPointerLeave={() => { sim().inside = false; }}
        onPointerDown={() => audio()}
      >
        {PADS.map((p) => (
          <button
            key={p.label}
            onClick={() => { thud(140, 80, 0.1, 0.25); bubble(260, 0.1, 0.1); }}
            style={{ ...ghost, cursor: "none", position: "absolute", left: `${p.x * 100}%`, top: "42%", width: 124, height: 48, transform: "translate(-50%, -50%)", font: "600 12px ui-sans-serif, system-ui, sans-serif", letterSpacing: ".2em", textTransform: "uppercase", color: "rgba(52,46,38,.75)" }}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div style={caption}>The liquid is your cursor</div>
    </Liquid>
  );
}

const WORD = "FERRO";
const drawWord = (g: CanvasRenderingContext2D, w: number, h: number) => {
  g.fillStyle = "#fff";
  g.font = `900 ${Math.min(w / 3.6, h * 0.5)}px ui-sans-serif, system-ui, sans-serif`;
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(WORD, w / 2, h / 2 - 10);
};
type Edge = { x: number; y: number; nx: number; ny: number };
type Drip = { x: number; y: number; vy: number; r: number };

function edges(w: number, h: number): Edge[] {
  const c = document.createElement("canvas");
  c.width = Math.round(w); c.height = Math.round(h);
  const g = c.getContext("2d")!;
  drawWord(g, w, h);
  const a = g.getImageData(0, 0, c.width, c.height).data;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= c.width || y >= c.height ? 0 : a[(y * c.width + x) * 4 + 3]);
  const out: Edge[] = [];
  for (let y = 2; y < c.height - 2; y += 4) {
    for (let x = 2; x < c.width - 2; x += 4) {
      if (at(x, y) < 128) continue;
      const gx = at(x + 3, y) - at(x - 3, y), gy = at(x, y + 3) - at(x, y - 3), m = Math.hypot(gx, gy);
      if (m < 60) continue;
      out.push({ x, y, nx: -gx / m, ny: -gy / m });
    }
  }
  return out;
}

export function FerroType() {
  const sim = useSim(() => ({ px: 0, py: 0, inside: false, hov: sp(), key: "", pts: [] as Edge[], drips: [] as Drip[], crack: crackler() }));
  const frame: FrameFn = (dt, w, h) => {
    const s = sim();
    const key = `${Math.round(w)}x${Math.round(h)}`;
    if (key !== s.key) { s.key = key; s.pts = edges(w, h); }
    spring(s.hov, s.inside ? 1 : 0, 7, 0.8, dt);
    const near = s.pts
      .map((p) => ({ p, d: Math.hypot(p.x - s.px, p.y - s.py) }))
      .filter((q) => q.d < 80)
      .sort((a, b) => a.d - b.d)
      .slice(0, 44);
    const spikes: Spike[] = near.map(({ p, d }) => [p.x - p.nx * 3, p.y - p.ny * 3, Math.atan2(p.ny, p.nx), Math.pow(1 - d / 80, 1.5) * 24 * s.hov.x, 3.2]);
    s.crack(dt, near.length * s.hov.x * 1.2, 0.015);
    for (let i = s.drips.length - 1; i >= 0; i--) {
      const d = s.drips[i];
      d.vy += 520 * dt; d.y += d.vy * dt; d.r *= Math.exp(-dt * 0.5);
      if (d.y > h + 20) s.drips.splice(i, 1);
    }
    return { blobs: s.drips.map((d) => [d.x, d.y, d.r] as Blob), spikes: spikes.filter((q) => q[3] > 1), k: 14, thick: 18 };
  };
  const drip = () => {
    audio();
    const bottoms = sim().pts.filter((p) => p.ny > 0.7).sort((a, b) => Math.abs(a.x - sim().px) - Math.abs(b.x - sim().px)).slice(0, 12);
    for (let i = 0; i < 4 && bottoms.length; i++) {
      const p = bottoms[Math.floor(Math.random() * bottoms.length)];
      sim().drips.push({ x: p.x, y: p.y + 2, vy: rnd(0, 60), r: rnd(4, 8) });
      plip();
    }
  };
  return (
    <Liquid frame={frame} mask={(g, w, h) => { g.filter = "blur(5px)"; drawWord(g, w, h); }} maskK={38}>
      <div
        style={{ ...fill, cursor: "crosshair" }}
        onPointerMove={(e) => { const [x, y] = localPoint(e, e.currentTarget); sim().px = x; sim().py = y; sim().inside = true; }}
        onPointerLeave={() => { sim().inside = false; }}
        onPointerDown={drip}
        aria-label="Ferro type: hover to bristle, click to drip"
      />
      <div style={caption}>Hover to bristle · click to drip</div>
    </Liquid>
  );
}

const BPM = 112;
const ROOTS = [55, 43.65, 65.41, 49];

export function FerroVisualizer() {
  const sim = useSim(() => ({ playing: false, an: null as AnalyserNode | null, data: new Uint8Array(128), timer: 0, step: 0, next: 0, bands: new Array(24).fill(0) as number[], bub: bubbler() }));
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => clearInterval(sim().timer), [sim]);
  const start = () => {
    const s = sim();
    const ctx = audio(), out = output();
    if (!ctx || !out) return;
    if (!s.an) {
      s.an = ctx.createAnalyser(); s.an.fftSize = 256; s.an.smoothingTimeConstant = 0.7;
      s.an.connect(out);
    }
    const an = s.an, sixteenth = 60 / BPM / 4;
    const play = (t: number, step: number) => {
      const bar = Math.floor(step / 16) % 4, i = step % 16, root = ROOTS[bar];
      if (i % 4 === 0) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
        g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        o.connect(g); g.connect(an); o.start(t); o.stop(t + 0.32);
      }
      if (i % 4 === 2) {
        const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        const b = ctx.createBuffer(1, 2400, ctx.sampleRate), d = b.getChannelData(0);
        for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1;
        n.buffer = b; f.type = "highpass"; f.frequency.value = 7000;
        g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        n.connect(f); f.connect(g); g.connect(an); n.start(t);
      }
      if ([0, 3, 6, 8, 11, 14].includes(i)) {
        const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = "sawtooth"; o.frequency.value = root * (i === 14 ? 2 : 1);
        f.type = "lowpass"; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(160, t + 0.2);
        g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        o.connect(f); f.connect(g); g.connect(an); o.start(t); o.stop(t + 0.26);
      }
      if (i % 2 === 0) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "triangle"; o.frequency.value = root * 4 * [1, 1.2, 1.5, 2, 1.5, 1.2, 1, 0.75][(i / 2) % 8];
        g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        o.connect(g); g.connect(an); o.start(t); o.stop(t + 0.18);
      }
    };
    s.next = ctx.currentTime + 0.05; s.step = 0;
    s.timer = window.setInterval(() => {
      while (s.next < ctx.currentTime + 0.12) { play(s.next, s.step); s.next += sixteenth; s.step++; }
    }, 25);
    s.playing = true; setPlaying(true);
  };
  const stop = () => { clearInterval(sim().timer); sim().playing = false; setPlaying(false); gulp(); };
  const frame: FrameFn = (dt, w, h, t) => {
    const s = sim();
    const cx = w / 2, cy = h / 2 - 8;
    if (s.an && s.playing) s.an.getByteFrequencyData(s.data);
    for (let i = 0; i < 24; i++) {
      const lo = Math.floor(Math.pow(i / 24, 1.8) * 100) + 1, hi = Math.floor(Math.pow((i + 1) / 24, 1.8) * 100) + 2;
      let m = 0;
      for (let k = lo; k < hi; k++) m = Math.max(m, s.playing ? s.data[k] : 0);
      s.bands[i] += (m / 255 - s.bands[i]) * Math.min(dt * 18, 1);
    }
    const low = s.bands[0];
    const spikes: Spike[] = s.bands.map((b, i) => {
      const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
      const r = 30 + low * 10;
      return [cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, a, r * 0.45 + Math.pow(b, 1.4) * 72 + 4 + 2 * Math.sin(t * 2 + i), 5];
    });
    return { wells: [[cx, cy, 100, 100]], blobs: [[cx, cy, 30 + low * 10]], spikes, glow: low * 0.8 };
  };
  return (
    <Liquid frame={frame}>
      <button aria-label={playing ? "Pause music" : "Play music"} style={{ ...ghost, ...fill }} onClick={() => (sim().playing ? stop() : start())} />
      <div style={caption}>{playing ? "Click to pause" : "Click to play"}</div>
    </Liquid>
  );
}
