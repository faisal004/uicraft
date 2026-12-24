"use client";

import { useEffect, useRef, useState, type ComponentProps, type MouseEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const sizes = {
  sm: "h-11 min-w-[95px] px-4 text-sm [--corner:11px]",
  md: "h-14 min-w-[120px] px-5 text-base [--corner:14px]",
  lg: "h-18 min-w-[155px] px-7 text-xl [--corner:18px]",
};

type ButtonState = "idle" | "pending" | "done" | "failed";

export type TableButtonProps = Omit<ComponentProps<"button">, "onClick" | "ref" | "type"> & {
  onConfirm: (form: HTMLFormElement | null) => Promise<unknown> | void;
  onFinished?: () => void;
  pendingLabel?: string;
  doneLabel?: string;
  failedLabel?: string;
  size?: keyof typeof sizes;
  type?: "button" | "submit";
};

export function TableButton({
  onConfirm,
  onFinished,
  pendingLabel = "Reserving",
  doneLabel = "Table for 2",
  failedLabel = "Try again",
  size = "md",
  type = "button",
  className,
  children,
  ...props
}: TableButtonProps) {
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
          "[--done:#fffaf0] [--on-done:#7c1828] [--on-tone:#ffffff] [--tone:#a3263a]",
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
const ACROSS = 120;
const CORNER = 12;
const START = 1700;
const END = 1500;
const FAIL = 1500;
const LOOP = 0.01;
const SHOW = 0.76;
const OPEN = [0.58, 0.92];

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
  const pulled = part(fail, 0.3, 0.62) ** 2 * 190;
  const lit = easeOut(part(start, 0.88, 1)) * (1 - part(fail, 0.04, 0.1));
  const flicker = 1 + Math.sin(time * 17) * 0.05 + Math.sin(time * 7.3) * 0.08 + Math.sin(time * 41) * 0.03;
  const drop = part(end, 0.04, 0.24);
  const knock = part(end, 0.24, 0.42);
  const jump = knock > 0 && knock < 1 ? Math.sin(knock * Math.PI * 3) * (1 - knock) * 1.4 : 0;

  ctx.save();
  clipView(ctx, view);
  drawWood(ctx, view);

  ctx.save();
  ctx.translate(pulled, 0);
  drawCloth(ctx, view, easeInOut(part(start, 0.3, 0.6)), tone);

  const plate = easeOut(part(start, 0.56, 0.7));
  if (plate > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, plate * 2);
    ctx.translate(60, 28);
    ctx.scale(mix(1.5, 1, plate), mix(1.5, 1, plate));
    drawPlate(ctx, lit, flicker);
    ctx.restore();
  }
  drawCutlery(ctx, mix(-60, 31, easeOut(part(start, 0.66, 0.84))), jump, pulled * 0.004, drawFork);
  drawCutlery(ctx, mix(180, 88, easeOut(part(start, 0.7, 0.88))), -jump, -pulled * 0.005, drawKnife);
  drawCandle(ctx, easeOut(part(start, 0.78, 0.92)), lit, flicker, fail);
  ctx.restore();

  const dusk = lit * (1 - easeInOut(part(end, 0.3, 0.6)));
  if (dusk > 0) {
    ctx.fillStyle = radial(ctx, 106, 14, 2, 105 * flicker, [
      [0, `rgb(255 190 90 / ${0.3 * dusk})`],
      [0.3, `rgb(255 170 80 / ${0.1 * dusk})`],
      [0.55, `rgb(40 14 36 / ${0.18 * dusk})`],
      [1, `rgb(24 8 34 / ${0.62 * dusk})`],
    ]);
    ctx.fillRect(view.x, 0, view.w, 56);
  }

  if (drop > 0) {
    const fall = drop * drop;
    const grow = easeInOut(part(end, 0.58, 0.92));
    if (grow < 0.2) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, drop * 3);
      ctx.translate(60, 28);
      ctx.fillStyle = `rgb(30 10 10 / ${0.15 + fall * 0.25})`;
      const away = mix(9, 1.6, fall);
      ctx.fillRect(-16 + away * 0.6, -10 + away, 32, 20);
      ctx.scale(mix(2.1, 1, fall), mix(2.1, 1, fall));
      ctx.rotate(mix(-0.35, 0, fall));
      drawCard(ctx, done, tone);
      ctx.restore();
    }
    if (grow > 0) growPaper(ctx, { x: 44, y: 18, w: 32, h: 20 }, view, grow, done);
  }
  ctx.restore();
}

function drawWood(ctx: CanvasRenderingContext2D, view: View) {
  ctx.fillStyle = shade(ctx, 0, 0, 0, 56, [
    [0, "#8a5a34"],
    [0.5, "#74482a"],
    [1, "#5c351c"],
  ]);
  ctx.fillRect(view.x, 0, view.w, 56);
  ctx.lineWidth = 0.5;
  for (let line = 0; line < 16; line++) {
    const y = line * 3.7 + 1;
    ctx.strokeStyle = line % 4 === 0 ? "rgb(30 12 4 / 0.55)" : "rgb(40 18 6 / 0.25)";
    ctx.beginPath();
    for (let x = view.x; x <= view.x + view.w; x += 8) ctx.lineTo(x, y + Math.sin(x * 0.05 + line * 2) * 0.8);
    ctx.stroke();
  }
}

function drawCloth(ctx: CanvasRenderingContext2D, view: View, unrolled: number, tone: string) {
  if (unrolled <= 0) return;
  const left = view.x + 5;
  const width = (view.w - 10) * unrolled;
  ctx.fillStyle = "rgb(20 6 0 / 0.4)";
  ctx.fillRect(left + 0.8, 5.6, width, 47);
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, 4.5, width, 47);
  ctx.clip();
  ctx.fillStyle = "#fbf5ea";
  ctx.fillRect(left, 4, width, 48);
  ctx.fillStyle = tone;
  ctx.globalAlpha = 0.42;
  for (let x = -72; x < 200; x += 9.4) ctx.fillRect(x, 4, 4.7, 48);
  for (let y = 4.5; y < 52; y += 9.4) ctx.fillRect(left, y, width, 4.7);
  ctx.globalAlpha = 1;
  ctx.fillStyle = shade(ctx, 0, 4, 0, 52, [
    [0, "rgb(255 255 255 / 0.25)"],
    [0.4, "rgb(255 255 255 / 0)"],
    [1, "rgb(60 10 10 / 0.16)"],
  ]);
  ctx.fillRect(left, 4, width, 48);
  ctx.restore();

  if (unrolled >= 1) return;
  const roll = mix(10, 4, unrolled);
  const x = left + width;
  ctx.fillStyle = "rgb(20 6 0 / 0.35)";
  ctx.fillRect(x + roll, 6, 3, 47);
  ctx.fillStyle = "#f4eadb";
  ctx.fillRect(x, 3.5, roll, 49);
  ctx.fillStyle = tone;
  ctx.globalAlpha = 0.45;
  for (let y = 4.5; y < 52; y += 9.4) ctx.fillRect(x, y, roll, 4.7);
  ctx.globalAlpha = 1;
  ctx.fillStyle = shade(ctx, x, 0, x + roll, 0, [
    [0, "rgb(60 10 10 / 0.45)"],
    [0.4, "rgb(255 255 255 / 0.5)"],
    [1, "rgb(60 10 10 / 0.6)"],
  ]);
  ctx.fillRect(x, 3.5, roll, 49);
}

function drawPlate(ctx: CanvasRenderingContext2D, lit: number, flicker: number) {
  const long = 1.4 + lit * flicker * 2.4;
  ctx.fillStyle = "rgb(40 10 20 / 0.32)";
  disc(ctx, -long, long * 0.7, 20.4);
  ctx.fillStyle = shade(ctx, -14, -16, 14, 18, [
    [0, "#ffffff"],
    [0.6, "#f1eee8"],
    [1, "#c9c4bb"],
  ]);
  disc(ctx, 0, 0, 20);
  ctx.strokeStyle = "#c39a4a";
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.arc(0, 0, 18.4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = shade(ctx, -10, -12, 10, 12, [
    [0, "#cdc8be"],
    [0.4, "#efece6"],
    [1, "#ffffff"],
  ]);
  disc(ctx, 0, 0, 13.4);
}

function drawCutlery(
  ctx: CanvasRenderingContext2D,
  x: number,
  jump: number,
  turn: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  ctx.save();
  ctx.translate(x, 28 + jump);
  ctx.rotate(turn);
  ctx.translate(-1, 1.4);
  ctx.fillStyle = "rgb(40 10 20 / 0.35)";
  draw(ctx);
  ctx.translate(1, -1.4);
  ctx.fillStyle = shade(ctx, -3, 0, 3, 0, [
    [0, "#8d939c"],
    [0.4, "#ffffff"],
    [1, "#7b818b"],
  ]);
  draw(ctx);
  ctx.restore();
}

function drawFork(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  for (const tine of [-2.9, -0.95, 1]) ctx.roundRect(tine, -18, 1.2, 10, 0.6);
  ctx.roundRect(-2.9, -10, 5.1, 5.5, [0, 0, 2.5, 2.5]);
  ctx.roundRect(-1.1, -6, 1.6, 12, 0.6);
  ctx.roundRect(-1.7, 4, 2.8, 14, 1.4);
  ctx.fill();
}

function drawKnife(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(1.4, -18);
  ctx.bezierCurveTo(-2.6, -16, -2.6, -6, -2, 2);
  ctx.lineTo(1.4, 2);
  ctx.closePath();
  ctx.roundRect(-1.5, 2.6, 3, 15.4, 1.4);
  ctx.fill();
}

function drawCandle(ctx: CanvasRenderingContext2D, placed: number, lit: number, flicker: number, fail: number) {
  if (placed <= 0) return;
  ctx.save();
  ctx.globalAlpha = placed;
  ctx.translate(106, 14);
  ctx.fillStyle = "rgb(40 10 20 / 0.35)";
  disc(ctx, 0.9, 1.4, 6.4);
  ctx.fillStyle = shade(ctx, -5, -5, 5, 5, [
    [0, "#ffe6a4"],
    [0.5, "#c58d2f"],
    [1, "#74480d"],
  ]);
  disc(ctx, 0, 0, 6.2);
  ctx.fillStyle = "#fff4dc";
  disc(ctx, 0, 0, 3.8);
  ctx.fillStyle = "#4a3324";
  disc(ctx, 0, 0, 0.7);
  if (lit > 0) {
    ctx.globalAlpha = lit;
    ctx.fillStyle = radial(ctx, 0, 0, 0, 8 * flicker, [
      [0, "#ffffff"],
      [0.25, "#ffe27a"],
      [0.5, "rgb(255 150 40 / 0.6)"],
      [1, "rgb(255 120 20 / 0)"],
    ]);
    disc(ctx, 0, 0, 8 * flicker);
  }
  const smoke = part(fail, 0.06, 0.4);
  if (smoke > 0 && smoke < 1) {
    ctx.globalAlpha = (1 - smoke) * 0.8;
    ctx.strokeStyle = "#8b8590";
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let step = 0; step <= 14; step++) {
      ctx.lineTo(Math.sin(step * 0.7 + smoke * 9) * step * 0.22 - step * 0.8 * smoke, -step * 1.7 * smoke);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawCard(ctx: CanvasRenderingContext2D, paper: string, ink: string) {
  ctx.fillStyle = paper;
  ctx.fillRect(-16, -10, 32, 20);
  ctx.fillStyle = "rgb(80 50 30 / 0.16)";
  ctx.fillRect(-16, -10, 32, 5);
  ctx.fillStyle = "rgb(80 50 30 / 0.35)";
  ctx.fillRect(-16, -5, 32, 0.6);
  ctx.fillStyle = ink;
  ctx.fillRect(-9, -0.5, 18, 2);
  ctx.fillRect(-5.5, 4, 11, 1.4);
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

function easeOut(value: number) {
  return 1 - (1 - value) ** 3;
}

function easeInOut(value: number) {
  return value < 0.5 ? 4 * value ** 3 : 1 - (2 - 2 * value) ** 3 / 2;
}
