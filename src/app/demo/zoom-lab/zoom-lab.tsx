"use client";

import { useRef, useState, type ReactNode } from "react";

import { useCanvasLoop } from "../_lib/use-canvas-loop";

// Zoom lab: four small experiments that explain why an infinite zoom loop works.

const TILE_COLOURS = ["#1d2a6b", "#3a5bd9", "#59c3ff", "#d9f6ff"];

// Tile centres around a side × side square outline, 1 unit apart.
function ring(side: number) {
  const out: [number, number][] = [];
  const h = (side - 1) / 2;
  for (let i = 0; i < side; i++) {
    const p = -h + i;
    out.push([p, -h], [p, h]);
    if (i > 0 && i < side - 1) out.push([-h, p], [h, p]);
  }
  return out;
}

// A square-ring tunnel coloured by a spiral field, drawn into the given box.
function drawTunnel(
  ctx: CanvasRenderingContext2D,
  box: { x: number; y: number; w: number; h: number },
  opts: { scale: number; phase: number; side?: number; ratio?: number },
) {
  const side = opts.side ?? 7;
  const ratio = opts.ratio ?? side / (side - 2);
  const tiles = ring(side);
  const unit = Math.min(box.w, box.h) / 2 / (side * 1.5);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
  ctx.fillStyle = "#06070c";
  ctx.fillRect(box.x, box.y, box.w, box.h);
  for (let L = -16; L <= 8; L++) {
    const sc = ratio ** L * opts.scale;
    const size = 0.86 * sc * unit;
    if (size < 0.4) continue;
    for (const [tx, ty] of tiles) {
      const dist = Math.hypot(tx, ty) * sc * 0.1;
      const v = Math.cos(Math.atan2(ty, tx) + dist * 5 - opts.phase);
      const step = Math.min(3, Math.floor((v * 0.5 + 0.5) * 4));
      ctx.fillStyle = TILE_COLOURS[step];
      ctx.fillRect(cx + tx * sc * unit - size / 2, cy + ty * sc * unit - size / 2, size, size);
    }
  }
  ctx.restore();
}

function Section({ n, title, children, intro }: { n: number; title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-white/10 py-12">
      <p className="font-mono text-xs text-white/40">0{n}</p>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">{title}</h2>
      <div className="mt-3 max-w-2xl space-y-3 text-[15px] leading-7 text-white/65">{intro}</div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  return (
    <label className="flex items-center gap-3 font-mono text-xs text-white/70">
      <span className="w-36 shrink-0">{props.label}</span>
      <input
        type="range"
        className="w-full accent-sky-400"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
      <span className="w-14 shrink-0 text-right text-white">{props.format ? props.format(props.value) : props.value}</span>
    </label>
  );
}

// 01: find the ratio that makes rings nest.
function RatioLab() {
  const [side, setSide] = useState(7);
  const [ratio, setRatio] = useState(1.25);
  const correct = side / (side - 2);
  // Inner ring's outer edge minus this ring's inner edge, in tiles. > 0 overlaps, < 0 leaves a gap.
  const misfit = side / 2 / ratio - (side - 2) / 2;
  const status = Math.abs(misfit) < 0.02 ? "fit" : misfit > 0 ? "overlap" : "gap";

  const canvasRef = useCanvasLoop(({ ctx, width, height }) => {
    ctx.fillStyle = "#06070c";
    ctx.fillRect(0, 0, width, height);
    const tiles = ring(side);
    const unit = Math.min(width, height) / 2 / (side * 0.62);
    const colour = status === "fit" ? "#4ade80" : status === "overlap" ? "#f43f5e" : "#fbbf24";
    ctx.globalAlpha = 0.55;
    for (let L = -10; L <= 2; L++) {
      const sc = ratio ** L;
      const size = 0.9 * sc * unit;
      if (size < 0.5) continue;
      ctx.fillStyle = L === 0 ? "#ffffff" : colour;
      for (const [tx, ty] of tiles) {
        ctx.fillRect(width / 2 + tx * sc * unit - size / 2, height / 2 + ty * sc * unit - size / 2, size, size);
      }
    }
    ctx.globalAlpha = 1;
  });

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_320px]">
      <canvas ref={canvasRef} className="aspect-square w-full rounded-xl" />
      <div className="space-y-4">
        <Slider label="tiles per side" value={side} min={4} max={13} step={1} onChange={setSide} />
        <Slider label="ratio r" value={ratio} min={1.05} max={2.2} step={0.005} onChange={setRatio} format={(v) => v.toFixed(3)} />
        <p className="font-mono text-sm">
          {status === "fit" && <span className="text-green-400">Perfect fit. Rings nest edge to edge.</span>}
          {status === "overlap" && <span className="text-rose-400">Overlap: {Math.round(misfit * 100)}% of a tile.</span>}
          {status === "gap" && <span className="text-amber-300">Gap: {Math.round(-misfit * 100)}% of a tile.</span>}
        </p>
        <p className="text-sm leading-6 text-white/60">
          A ring&apos;s outer edge is {side}/2 tiles from the centre and its inner edge is {side - 2}/2. The next ring in fits
          when ({side}/2) / r = ({side - 2}/2), so r = {side}/{side - 2} = {correct.toFixed(3)}.
        </p>
        <button
          type="button"
          className="rounded-md bg-white/10 px-3 py-1.5 font-mono text-xs text-white hover:bg-white/20"
          onClick={() => setRatio(Number(correct.toFixed(3)))}
        >
          Snap to {side}/{side - 2}
        </button>
      </div>
    </div>
  );
}

// 02: linear vs exponential zoom.
function SpeedLab() {
  const state = useRef({ t: 0 });
  const ratio = 1.4;
  const levels = 2;
  const end = ratio ** levels;

  const canvasRef = useCanvasLoop(({ ctx, width, height, dt }) => {
    state.current.t = (state.current.t + dt / 4) % 1;
    const t = state.current.t;
    const gap = 12;
    const w = (width - gap) / 2;
    const h = height - 36;
    const linear = 1 + (end - 1) * t;
    const exp = end ** t;
    drawTunnel(ctx, { x: 0, y: 0, w, h }, { scale: linear, phase: t * Math.PI * 2 });
    drawTunnel(ctx, { x: w + gap, y: 0, w, h }, { scale: exp, phase: t * Math.PI * 2 });

    // Apparent speed = how fast the scale changes relative to itself, d(ln scale)/dt.
    const linSpeed = (end - 1) / linear;
    const expSpeed = Math.log(end);
    const max = end - 1;
    ctx.fillStyle = "#06070c";
    ctx.fillRect(0, h, width, 36);
    const bar = (x: number, speed: number, label: string) => {
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fillRect(x, h + 14, w, 8);
      ctx.fillStyle = "#59c3ff";
      ctx.fillRect(x, h + 14, (w * speed) / max, 8);
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      ctx.font = "11px ui-monospace, Menlo, monospace";
      ctx.fillText(label, x, h + 10);
    };
    bar(0, linSpeed, "linear  1 + k·t   → zoom speed");
    bar(w + gap, expSpeed, "exponential  r^(n·t)   → zoom speed");
  });

  return <canvas ref={canvasRef} className="aspect-[2/1.1] w-full rounded-xl" />;
}

// 03: sample per cell vs per pixel.
function SamplingLab() {
  const [perCell, setPerCell] = useState(false);
  const state = useRef({ time: 0 });

  const canvasRef = useCanvasLoop(({ ctx, width, height, dt }) => {
    state.current.time += dt;
    const cell = 32;
    const px = perCell ? cell : 4;
    ctx.fillStyle = "#06070c";
    ctx.fillRect(0, 0, width, height);
    const cx = width / 2;
    const cy = height / 2;
    for (let y = 0; y < height; y += px) {
      for (let x = 0; x < width; x += px) {
        // Per cell: sample at the cell centre. Per pixel: sample at this small block.
        const sx = perCell ? x + cell / 2 : x + px / 2;
        const sy = perCell ? y + cell / 2 : y + px / 2;
        const dx = sx - cx;
        const dy = sy - cy;
        const v = Math.cos(Math.atan2(dy, dx) + Math.hypot(dx, dy) * 0.025 - state.current.time);
        ctx.fillStyle = TILE_COLOURS[Math.min(3, Math.floor((v * 0.5 + 0.5) * 4))];
        ctx.fillRect(x, y, px, px);
      }
    }
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.lineWidth = 2;
    for (let x = 0; x <= width; x += cell) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += cell) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  });

  return (
    <div className="space-y-4">
      <div className="flex gap-2 font-mono text-xs">
        {[
          ["Per pixel", false],
          ["Per cell", true],
        ].map(([label, value]) => (
          <button
            key={String(label)}
            type="button"
            onClick={() => setPerCell(value as boolean)}
            className={`rounded-md px-3 py-1.5 ${perCell === value ? "bg-sky-400 text-black" : "bg-white/10 text-white hover:bg-white/20"}`}
          >
            {label as string}
          </button>
        ))}
      </div>
      <canvas ref={canvasRef} className="aspect-[2/1] w-full rounded-xl" />
    </div>
  );
}

// 04: a loop closes only when every period is whole.
function SeamLab() {
  const [levels, setLevels] = useState(2);
  const [turns, setTurns] = useState(1);
  const state = useRef({ t: 0 });
  const ratio = 1.4;
  // Rings land on rings only for whole levels; the field closes only for whole turns.
  const seamless = Math.abs(levels - Math.round(levels)) < 1e-6 && Math.abs(turns - Math.round(turns)) < 1e-6;

  const canvasRef = useCanvasLoop(({ ctx, width, height, dt }) => {
    state.current.t = (state.current.t + dt / 4) % 1;
    const third = (width - 24) / 3;
    const h = height - 22;
    const frame = (t: number) => ({ scale: ratio ** (levels * t), phase: t * turns * Math.PI * 2 });
    drawTunnel(ctx, { x: 0, y: 0, w: third, h }, frame(state.current.t));
    drawTunnel(ctx, { x: third + 12, y: 0, w: third, h }, frame(0.9999));
    drawTunnel(ctx, { x: 2 * third + 24, y: 0, w: third, h }, frame(0));
    ctx.fillStyle = "#06070c";
    ctx.fillRect(0, h, width, 22);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.font = "11px ui-monospace, Menlo, monospace";
    ctx.fillText("live loop", 0, h + 15);
    ctx.fillText("last frame (t → 1)", third + 12, h + 15);
    ctx.fillText("first frame (t = 0)", 2 * third + 24, h + 15);
  });

  return (
    <div className="space-y-4">
      <canvas ref={canvasRef} className="aspect-[3/1.1] w-full rounded-xl" />
      <div className="grid gap-3 md:grid-cols-2">
        <Slider label="rings per loop" value={levels} min={0.5} max={4} step={0.1} onChange={setLevels} format={(v) => v.toFixed(1)} />
        <Slider label="spiral turns" value={turns} min={0} max={3} step={0.1} onChange={setTurns} format={(v) => v.toFixed(1)} />
      </div>
      <p className="font-mono text-sm">
        {seamless ? (
          <span className="text-green-400">Seamless: last and first frames match.</span>
        ) : (
          <span className="text-rose-400">Seam: the last and first frames differ, so the loop jumps.</span>
        )}
      </p>
    </div>
  );
}

export function ZoomLab() {
  return (
    <div className="mx-auto max-w-5xl px-5 pb-24 pt-16">
      <p className="font-mono text-xs uppercase tracking-[0.18em] text-white/40">Zoom lab</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">How an infinite zoom loops</h1>
      <p className="mt-4 max-w-2xl text-lg leading-8 text-white/60">
        Four small experiments. Each one isolates a single idea you need to make a zoom that never ends and never jumps.
      </p>

      <Section
        n={1}
        title="The ratio comes from the layout"
        intro={
          <p>
            Every ring is the ring inside it scaled up by the same ratio r. Pick r by hand and the rings overlap or leave
            gaps. The right r falls out of the geometry: the inner ring&apos;s outer edge has to land exactly on this
            ring&apos;s inner edge.
          </p>
        }
      >
        <RatioLab />
      </Section>

      <Section
        n={2}
        title="Zoom exponentially, not linearly"
        intro={
          <p>
            Both tunnels go from scale 1 to r² and loop. The linear one adds the same amount every frame, so it rushes at
            the start, crawls at the end, then snaps back to rushing. You feel a pulse. The exponential one multiplies by
            the same amount every frame, so every ring takes the same time to pass and the speed never changes.
          </p>
        }
      >
        <SpeedLab />
      </Section>

      <Section
        n={3}
        title="Decide once per cell"
        intro={
          <p>
            A field (here a spiral) gives a value at every point. Sample it per pixel and a cell can be split between two
            values, which looks like a smooth image cut by a grid. Sample it once at each cell&apos;s centre and every cell
            commits to one value, which is what makes mosaics, LED walls and digit tiles read clearly.
          </p>
        }
      >
        <SamplingLab />
      </Section>

      <Section
        n={4}
        title="A loop closes when every period is whole"
        intro={
          <p>
            The loop restarts at t = 0, so the frame just before the restart has to equal the first frame. Zoom by a
            whole number of rings and every ring lands on a ring. Turn the spiral a whole number of times and it lands
            on itself. Make either one fractional and compare the last and first frames.
          </p>
        }
      >
        <SeamLab />
      </Section>
    </div>
  );
}
