"use client";

import { useEffect, useRef, useState, type ComponentProps, type MouseEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const sizes = {
  sm: "h-11 min-w-[110px] px-4 text-sm [--corner:14px]",
  md: "h-14 min-w-[140px] px-5 text-base [--corner:18px]",
  lg: "h-18 min-w-[180px] px-7 text-xl [--corner:23px]",
};

type ButtonState = "idle" | "pending" | "done" | "failed";

export type FishingButtonProps = Omit<ComponentProps<"button">, "onClick" | "ref" | "type"> & {
  onConfirm: (form: HTMLFormElement | null) => Promise<unknown> | void;
  onFinished?: () => void;
  pendingLabel?: string;
  doneLabel?: string;
  failedLabel?: string;
  size?: keyof typeof sizes;
  type?: "button" | "submit";
};

export function FishingButton({
  onConfirm,
  onFinished,
  pendingLabel = "Downloading",
  doneLabel = "Downloaded",
  failedLabel = "Try again",
  size = "md",
  type = "button",
  className,
  children,
  ...props
}: FishingButtonProps) {
  const [state, setState] = useState<ButtonState>("idle");
  const root = useRef<HTMLButtonElement>(null);
  const face = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof createScene> | null>(null);
  const running = useRef(false);
  const ready = state === "idle" || state === "failed";

  useEffect(() => {
    if (!root.current || !face.current || !canvas.current) return;
    const current = createScene(root.current, face.current, canvas.current);
    scene.current = current;
    return () => current.stop();
  }, []);

  async function confirm(form: HTMLFormElement | null) {
    const stage = scene.current;
    if (!stage || running.current) return;
    running.current = true;
    setState("pending");

    let request: Promise<unknown>;
    try {
      request = Promise.resolve(onConfirm(form));
    } catch (error) {
      request = Promise.reject(error);
    }
    const outcome = request.then(
      () => true,
      () => false,
    );

    await stage.begin();
    const worked = await outcome;
    if (worked) await stage.succeed(() => setState("done"));
    else await stage.fail(() => setState("failed"));
    running.current = false;
    if (worked) onFinished?.();
  }

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    const { form, formNoValidate } = event.currentTarget;
    if (type === "submit") event.preventDefault();
    if (!ready) return;
    if (type === "submit" && form && !form.noValidate && !formNoValidate && !form.reportValidity()) return;
    void confirm(form);
  }

  const labels: Record<ButtonState, ReactNode> = {
    idle: children,
    pending: pendingLabel,
    done: doneLabel,
    failed: failedLabel,
  };

  return (
    <>
      <button
        {...props}
        ref={root}
        type={type}
        data-state={state}
        aria-busy={state === "pending" || undefined}
        aria-disabled={!ready || undefined}
        onClick={handleClick}
        className={cn(
          "group relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-(--corner) font-medium whitespace-nowrap text-(--on-tone) outline-none select-none",
          "[--done:#eefaf6] [--on-done:#0c4363] [--on-tone:#ffffff] [--tone:#125a86]",
          "[filter:drop-shadow(0_1px_1px_rgb(0_0_0/0.25))_drop-shadow(0_4px_8px_rgb(0_0_0/0.16))] transition-[scale] duration-150 active:scale-[0.98] aria-disabled:cursor-default aria-disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:scale-100",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "disabled:pointer-events-none disabled:opacity-50",
          sizes[size],
          className,
        )}
      >
        <span
          ref={face}
          aria-hidden="true"
          className={cn(
            "absolute inset-0 [clip-path:inset(0_var(--side,0px)_round_var(--round,var(--corner)))]",
            state === "done" ? "bg-(--done)" : "bg-(--tone)",
          )}
        >
          <span className="absolute inset-0 bg-linear-to-b from-white/18 via-transparent to-black/18" />
          <span className="absolute inset-0 bg-white/10 opacity-0 transition-opacity group-hover:opacity-100 group-aria-disabled:opacity-0" />
          <span className="absolute inset-y-0 right-(--side,0px) left-(--side,0px) rounded-(--round,var(--corner)) shadow-[inset_0_1px_0_rgb(255_255_255/0.35),inset_0_0_0_1px_rgb(0_0_0/0.18),inset_0_-2px_1px_rgb(0_0_0/0.22)]" />
        </span>
        <canvas
          ref={canvas}
          aria-hidden="true"
          className="pointer-events-none absolute -top-7 -left-7 h-[calc(100%+3.5rem)] w-[calc(100%+3.5rem)] max-w-none"
        />
        <span className="relative grid justify-items-center">
          {(Object.keys(labels) as ButtonState[]).map((key) => (
            <span
              key={key}
              className={cn(
                "col-start-1 row-start-1 inline-flex items-center gap-2 transition-[opacity,scale,visibility] duration-200 motion-reduce:transition-none",
                key === "done" && "text-(--on-done)",
                key !== state && "invisible scale-95 opacity-0",
                key === "pending" && "hidden motion-reduce:inline-flex",
              )}
            >
              {labels[key]}
            </span>
          ))}
        </span>
      </button>
      <span role="status" className="sr-only">
        {state === "idle" ? "" : labels[state]}
      </span>
    </>
  );
}

const BLEED = 28;
const ACROSS = 140;
const CORNER = 18;
const START = 1400;
const END = 1700;
const FAIL = 2100;
const LOOP = 0.01;
const SHOW = 0.8;
const OPEN = [0.6, 0.92];
const MIDDLE = 70;
const WATER = 25;

type Pose = { start: number; time: number; end: number; fail: number };
type View = { x: number; y: number; w: number; h: number; corner: number };
type Colors = { tone: string; done: string };
type Tween = { start: number; duration: number; draw: (progress: number) => void; done: () => void };

function createScene(root: HTMLElement, face: HTMLElement, canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const pose: Pose = { start: 0, time: 0, end: 0, fail: 0 };
  let colors: Colors = { tone: "", done: "" };
  let tween: Tween | null = null;
  let closed = 0;
  let busy = false;
  let waiting = false;
  let last = 0;
  let frame = 0;

  function render() {
    const width = root.clientWidth;
    const height = root.clientHeight;
    if (!width || !height) return;
    const unit = height / 56;
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const pixelWidth = Math.round((width + BLEED * 2) * ratio);
    const pixelHeight = Math.round((height + BLEED * 2) * ratio);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

    const spare = Math.max(0, width - ACROSS * unit);
    const side = (closed * spare) / 2;
    const corner = mix(parseFloat(getComputedStyle(root).borderTopLeftRadius) || 0, CORNER * unit, closed);
    face.style.setProperty("--side", `${side.toFixed(2)}px`);
    face.style.setProperty("--round", `${corner.toFixed(2)}px`);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pixelWidth, pixelHeight);
    const shown = easeInOut(part(pose.start, 0.2, 0.42)) * (1 - part(pose.fail, 0.68, 0.86)) * (1 - part(pose.end, 0.9, 1));
    canvas.style.opacity = shown.toFixed(3);
    if (!busy || shown === 0) return;

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.translate(BLEED + (width - ACROSS * unit) / 2, BLEED);
    ctx.scale(unit, unit);
    const wide = (width - side * 2) / unit;
    const view = { x: (ACROSS - wide) / 2, y: 0, w: wide, h: 56, corner: corner / unit };
    drawScene(ctx, view, pose, colors);
  }

  function tick(now: number) {
    const elapsed = Math.min(0.04, (now - last) / 1000);
    last = now;
    if (tween) {
      const { start, duration, draw, done } = tween;
      const progress = Math.min(1, Math.max(0, (now - start) / duration));
      draw(progress);
      if (progress === 1) {
        tween = null;
        done();
      }
    } else if (waiting) {
      pose.time += elapsed;
    }
    render();
    frame = busy ? requestAnimationFrame(tick) : 0;
  }

  function start() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function play(duration: number, draw: Tween["draw"]) {
    return new Promise<void>((done) => {
      tween = { start: performance.now(), duration, draw, done };
      start();
    });
  }

  async function finishLoop() {
    const from = pose.time;
    const to = Math.ceil(from / LOOP - 0.001) * LOOP;
    if (to > from) {
      await play((to - from) * 1000, (progress) => {
        pose.time = mix(from, to, progress);
      });
    }
    waiting = false;
  }

  return {
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
    async begin() {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      Object.assign(pose, { start: 0, time: 0, end: 0, fail: 0 });
      colors = { tone: getComputedStyle(face).backgroundColor, done: resolve(root, "--done") };
      busy = true;
      await play(START, (progress) => {
        pose.start = progress;
        closed = easeInOut(part(progress, 0, 0.3));
      });
      waiting = true;
    },
    async succeed(onShow: () => void) {
      if (!busy) {
        onShow();
        return;
      }
      await finishLoop();
      let shown = false;
      await play(END, (progress) => {
        pose.end = progress;
        closed = 1 - easeInOut(part(progress, OPEN[0], OPEN[1]));
        if (progress >= SHOW && !shown) {
          shown = true;
          onShow();
        }
      });
      busy = false;
    },
    async fail(onBack: () => void) {
      if (!busy) {
        onBack();
        return;
      }
      await finishLoop();
      let shown = false;
      await play(FAIL, (progress) => {
        pose.fail = progress;
        closed = 1 - easeInOut(part(progress, 0.72, 1));
        if (progress >= 0.84 && !shown) {
          shown = true;
          onBack();
        }
      });
      busy = false;
    },
  };
}

function resolve(root: HTMLElement, name: string) {
  const probe = document.createElement("span");
  probe.style.color = `var(${name})`;
  root.append(probe);
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
}

function drawScene(ctx: CanvasRenderingContext2D, view: View, { start, time, end, fail }: Pose, { tone, done }: Colors) {
  const clock = start * 1.4 + time + end * 1.6 + fail * 1.8;
  const pull = end + fail;
  const level = mix(mix(62, WATER, easeOut(part(start, 0.26, 0.6))), 62, easeInOut(part(fail, 0.6, 0.8)));
  const rough = 0.8 + bump(part(pull, 0.02, 0.4)) * 1.8;
  const surface = (x: number) => level + (Math.sin(x * 0.11 + clock * 2.6) + Math.sin(x * 0.19 - clock * 1.9) * 0.6) * rough;

  const cast = easeOut(part(start, 0.56, 0.8));
  const nibble = Math.max(0, Math.sin(time * 2.3) * Math.sin(time * 14)) ** 2 * 2.6;
  const strike = bump(part(pull, 0, 0.18)) * 10;
  const lift = easeOut(part(pull, 0.18, 0.46));
  const slip = part(fail, 0.52, 0.66) ** 2;
  const float = mix(mix(-22, surface(MIDDLE), cast) + nibble + strike, -20, lift);
  const catchY = mix(48, end > 0 ? 29 : 15, lift) + slip * 60;

  const sway = Math.sin(pull * 26) * 0.16 * (1 - part(pull, 0.3, 0.56)) + slip * 0.9;
  const drawCatch = () => {
    if (end > 0) {
      drawFile(ctx, done);
      return;
    }
    ctx.scale(0.8, 0.8);
    drawBoot(ctx);
  };

  ctx.save();
  clipView(ctx, view);
  ctx.fillStyle = shade(ctx, 0, 0, 0, 34, [
    [0, "#ffc58f"],
    [0.55, "#ffe3bd"],
    [1, "#fff3dc"],
  ]);
  ctx.fillRect(view.x, 0, view.w, 56);
  ctx.fillStyle = "rgb(255 250 225 / 0.9)";
  disc(ctx, 113, 13, 6);

  drawFarWater(ctx, view, surface);
  if (pull < 0.5) drawLine(ctx, float, mix(float + 8, 44 + strike * 0.4, cast));
  if (lift > 0) {
    ctx.save();
    ctx.translate(MIDDLE, catchY);
    ctx.rotate(sway);
    drawCatch();
    ctx.restore();
    if (slip === 0) drawPulledLine(ctx, catchY - (end > 0 ? 15 : 11));
  }
  drawNearWater(ctx, view, surface, tone);
  drawFish(ctx, clock, level, pull, view);
  if (pull < 0.5) drawFloat(ctx, float);
  if (lift > 0) drawDrips(ctx, pull, surface(MIDDLE), catchY);
  if (slip > 0) drawSplash(ctx, part(fail, 0.6, 0.74), level);

  const grow = easeInOut(part(end, 0.6, 0.92));
  const above = part(lift, 0.55, 0.95) * (1 - part(slip, 0.15, 0.4));
  if (above > 0 && grow < 0.2) {
    ctx.save();
    ctx.globalAlpha = above;
    ctx.translate(MIDDLE, catchY);
    ctx.rotate(sway);
    drawCatch();
    ctx.restore();
  }
  if (grow > 0) growPaper(ctx, { x: MIDDLE - 11, y: 14, w: 22, h: 29 }, view, grow, done);
  ctx.restore();
}

function waterPath(ctx: CanvasRenderingContext2D, view: View, surface: (x: number) => number, offset: number) {
  ctx.beginPath();
  ctx.moveTo(view.x, 60);
  for (let x = view.x; x <= view.x + view.w + 3; x += 3) ctx.lineTo(x, surface(x + offset) - offset * 0.05);
  ctx.lineTo(view.x + view.w + 3, 60);
  ctx.closePath();
}

function drawFarWater(ctx: CanvasRenderingContext2D, view: View, surface: (x: number) => number) {
  waterPath(ctx, view, surface, 40);
  ctx.fillStyle = "#8cc9d6";
  ctx.fill();
}

function drawNearWater(ctx: CanvasRenderingContext2D, view: View, surface: (x: number) => number, tone: string) {
  waterPath(ctx, view, surface, 0);
  ctx.save();
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = tone;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = shade(ctx, 0, WATER, 0, 56, [
    [0, "rgb(150 235 240 / 0.5)"],
    [0.4, "rgb(80 180 200 / 0.12)"],
    [1, "rgb(0 10 40 / 0.45)"],
  ]);
  ctx.fill();
  ctx.clip();
  for (let ray = 0; ray < 5; ray++) {
    const x = view.x + ray * 34 + Math.sin(surface(ray * 30) * 0.6) * 3;
    ctx.fillStyle = "rgb(220 255 250 / 0.09)";
    ctx.beginPath();
    ctx.moveTo(x, 16);
    ctx.lineTo(x + 9, 16);
    ctx.lineTo(x - 6, 60);
    ctx.lineTo(x - 24, 60);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = "rgb(255 255 255 / 0.8)";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (let x = view.x; x <= view.x + view.w + 3; x += 3) ctx.lineTo(x, surface(x));
  ctx.stroke();
}

function drawFish(ctx: CanvasRenderingContext2D, clock: number, level: number, pull: number, view: View) {
  const shown = part(level, 40, 26) * (1 - part(pull, 0, 0.14));
  if (shown <= 0) return;
  ctx.save();
  ctx.globalAlpha = shown;
  for (const [speed, y, size, phase] of [
    [19, 40, 1, 0],
    [-14, 47, 0.75, 70],
    [11, 34, 0.55, 120],
  ]) {
    const span = ACROSS + 40;
    const x = ((((phase + clock * speed) % span) + span) % span) - 20;
    if (x < view.x - 20) continue;
    ctx.save();
    ctx.translate(x, y + Math.sin(clock * 2 + phase) * 1.5);
    ctx.scale(Math.sign(speed) * size, size);
    const wag = Math.sin(clock * 12 + phase) * 2;
    ctx.fillStyle = shade(ctx, 0, -5, 0, 5, [
      [0, "#ffb26b"],
      [0.5, "#f0763a"],
      [1, "#ffe2b8"],
    ]);
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.quadraticCurveTo(2, -7, -6, -0.6);
    ctx.lineTo(-12, -4.5 + wag);
    ctx.lineTo(-10.5, wag * 0.6);
    ctx.lineTo(-12, 4.5 + wag);
    ctx.lineTo(-6, 0.6);
    ctx.quadraticCurveTo(2, 6.5, 9, 0);
    ctx.fill();
    ctx.fillStyle = "#1c2430";
    disc(ctx, 5.2, -1, 0.9);
    ctx.restore();
  }
  ctx.restore();
}

function drawLine(ctx: CanvasRenderingContext2D, float: number, hook: number) {
  ctx.strokeStyle = "rgb(40 40 50 / 0.75)";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(MIDDLE, -24);
  ctx.lineTo(MIDDLE, hook);
  ctx.stroke();
  ctx.strokeStyle = "#dfe6ee";
  ctx.lineWidth = 1.1;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(MIDDLE, hook - 2);
  ctx.lineTo(MIDDLE, hook + 2);
  ctx.arc(MIDDLE - 2.4, hook + 2, 2.4, 0, Math.PI * 0.95);
  ctx.stroke();
  ctx.lineCap = "butt";
}

function drawPulledLine(ctx: CanvasRenderingContext2D, y: number) {
  ctx.strokeStyle = "rgb(40 40 50 / 0.8)";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(MIDDLE, -24);
  ctx.lineTo(MIDDLE, y + 1);
  ctx.stroke();
}

function drawFloat(ctx: CanvasRenderingContext2D, y: number) {
  ctx.save();
  ctx.translate(MIDDLE, y);
  ctx.fillStyle = "#2b2f3a";
  ctx.fillRect(-0.6, -11, 1.2, 6);
  ctx.fillStyle = "#fffaf0";
  disc(ctx, 0, 0, 5.4);
  ctx.fillStyle = "#e23c2e";
  ctx.beginPath();
  ctx.arc(0, 0, 5.4, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = radial(ctx, -1.8, -2.2, 0, 8, [
    [0, "rgb(255 255 255 / 0.75)"],
    [0.35, "rgb(255 255 255 / 0)"],
    [1, "rgb(40 0 0 / 0.5)"],
  ]);
  disc(ctx, 0, 0, 5.4);
  ctx.restore();
}

function drawFile(ctx: CanvasRenderingContext2D, paper: string) {
  ctx.fillStyle = "rgb(10 30 50 / 0.28)";
  ctx.fillRect(-9.8, -13, 22, 29);
  ctx.fillStyle = paper;
  ctx.beginPath();
  ctx.moveTo(-11, -15);
  ctx.lineTo(4, -15);
  ctx.lineTo(11, -8);
  ctx.lineTo(11, 14);
  ctx.lineTo(-11, 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgb(20 70 100 / 0.35)";
  ctx.beginPath();
  ctx.moveTo(4, -15);
  ctx.lineTo(4, -8);
  ctx.lineTo(11, -8);
  ctx.fill();
  ctx.fillStyle = "rgb(20 70 100 / 0.55)";
  [10, 14, 14, 9].forEach((line, index) => ctx.fillRect(-7, -5 + index * 4.4, line, 1.5));
}

function drawBoot(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = shade(ctx, -9, 0, 12, 0, [
    [0, "#4d3220"],
    [0.4, "#8f6240"],
    [1, "#3e2617"],
  ]);
  ctx.beginPath();
  ctx.moveTo(-8, -14);
  ctx.lineTo(3, -14);
  ctx.lineTo(3.4, -1);
  ctx.bezierCurveTo(8, 1, 14, 2, 14, 9);
  ctx.lineTo(-8.5, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#23150c";
  ctx.beginPath();
  ctx.roundRect(-9.5, 8.5, 24.5, 3.4, 1);
  ctx.roundRect(-9.5, 10, 7, 5, 1);
  ctx.fill();
  ctx.fillStyle = "#c69a6d";
  ctx.fillRect(-8.6, -14.6, 12.2, 2.8);
  ctx.strokeStyle = "#e8d3b0";
  ctx.lineWidth = 0.9;
  for (let lace = 0; lace < 3; lace++) {
    ctx.beginPath();
    ctx.moveTo(-1, -8 + lace * 3.4);
    ctx.lineTo(4, -9.4 + lace * 3.4);
    ctx.stroke();
  }
}

function drawDrips(ctx: CanvasRenderingContext2D, pull: number, level: number, catchY: number) {
  ctx.fillStyle = "rgb(205 245 250 / 0.95)";
  for (let drop = 0; drop < 6; drop++) {
    const fall = part(pull, 0.26 + drop * 0.035, 0.46 + drop * 0.035);
    if (fall <= 0 || fall >= 1) continue;
    const y = mix(catchY + 13, level + 24, fall * fall);
    ctx.beginPath();
    ctx.ellipse(MIDDLE - 8 + ((drop * 7) % 17), y, 0.9, 1.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSplash(ctx: CanvasRenderingContext2D, amount: number, level: number) {
  if (amount <= 0 || amount >= 1) return;
  ctx.fillStyle = `rgb(225 250 252 / ${1 - amount})`;
  for (let drop = 0; drop < 11; drop++) {
    const lean = (drop - 5) / 5;
    const x = MIDDLE + lean * 26 * amount;
    const y = level - Math.sin(amount * Math.PI) * (9 + ((drop * 7) % 11));
    disc(ctx, x, y, 1 + (drop % 3) * 0.4);
  }
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function clipView(ctx: CanvasRenderingContext2D, { x, y, w, h, corner }: View) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, corner);
  ctx.clip();
}

function growPaper(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number; w: number; h: number },
  view: View,
  amount: number,
  paper: string,
) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, amount * 12);
  ctx.fillStyle = "rgb(0 0 0 / 0.18)";
  const x = mix(from.x, view.x, amount);
  const y = mix(from.y, view.y, amount);
  const w = mix(from.w, view.w, amount);
  const h = mix(from.h, view.h, amount);
  ctx.fillRect(x + 1, y + 2, w, h);
  ctx.fillStyle = paper;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

function shade(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  stops: [number, string][],
) {
  const fill = ctx.createLinearGradient(fromX, fromY, toX, toY);
  for (const [offset, color] of stops) fill.addColorStop(offset, color);
  return fill;
}

function radial(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  inner: number,
  outer: number,
  stops: [number, string][],
) {
  const fill = ctx.createRadialGradient(x, y, inner, x, y, outer);
  for (const [offset, color] of stops) fill.addColorStop(offset, color);
  return fill;
}

function part(value: number, from: number, to: number) {
  return Math.min(1, Math.max(0, (value - from) / (to - from)));
}

function mix(from: number, to: number, amount: number) {
  return from + (to - from) * amount;
}

function bump(value: number) {
  return Math.sin(value * Math.PI);
}

function easeOut(value: number) {
  return 1 - (1 - value) ** 3;
}

function easeInOut(value: number) {
  return value < 0.5 ? 4 * value ** 3 : 1 - (2 - 2 * value) ** 3 / 2;
}
