"use client";

import { useEffect, useRef, useState, type ComponentProps, type MouseEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const sizes = {
  sm: "h-11 min-w-[118px] px-4 text-sm [--corner:8px]",
  md: "h-14 min-w-[150px] px-5 text-base [--corner:10px]",
  lg: "h-18 min-w-[193px] px-7 text-xl [--corner:13px]",
};

type ButtonState = "idle" | "pending" | "done" | "failed";

export type PressButtonProps = Omit<ComponentProps<"button">, "onClick" | "ref" | "type"> & {
  onConfirm: (form: HTMLFormElement | null) => Promise<unknown> | void;
  onFinished?: () => void;
  pendingLabel?: string;
  doneLabel?: string;
  failedLabel?: string;
  size?: keyof typeof sizes;
  type?: "button" | "submit";
};

export function PressButton({
  onConfirm,
  onFinished,
  pendingLabel = "Publishing",
  doneLabel = "Published",
  failedLabel = "Try again",
  size = "md",
  type = "button",
  className,
  children,
  ...props
}: PressButtonProps) {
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
          "[--done:#f5efdf] [--on-done:#181c26] [--on-tone:#ffffff] [--tone:#222938]",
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
              data-label={key}
              className={cn(
                "col-start-1 row-start-1 inline-flex items-center gap-2 transition-[opacity,scale,visibility] duration-200 motion-reduce:transition-none",
                key === "done" && "text-(--on-done) duration-0 [clip-path:inset(-30%_calc(100%-var(--printed,100%))_-30%_0)]",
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
const ACROSS = 150;
const CORNER = 8;
const START = 1150;
const END = 1700;
const FAIL = 1500;
const LOOP = 0.01;
const SHOW = 0.25;
const OPEN = [0, 0.22];
const ROLLER = 13;
const SPEED = 80;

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

    const label = root.querySelector<HTMLElement>("[data-label=done]");
    if (label) {
      const roller = root.getBoundingClientRect().left + (width - ACROSS * unit) / 2 + rollerAt(view, pose) * unit;
      label.style.setProperty("--printed", `${Math.max(0, roller - label.getBoundingClientRect().left).toFixed(1)}px`);
    }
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

function rollerAt(view: View, { end }: Pose) {
  const home = ACROSS / 2;
  const left = view.x - 8;
  if (end < 0.26) return mix(home, left, easeInOut(part(end, 0, 0.24)));
  return mix(left, view.x + view.w + 8, easeInOut(part(end, 0.26, 0.84)));
}

function drawScene(ctx: CanvasRenderingContext2D, view: View, pose: Pose, { done }: Colors) {
  const { start, time, end, fail } = pose;
  const right = view.x + view.w;
  const feed = easeInOut(part(start, 0.5, 1));
  const back = easeInOut(part(fail, 0.42, 0.66));
  const jam = easeOut(part(fail, 0, 0.26)) * (1 - back);
  const lead = mix(mix(view.x - 6, right + 8, feed), view.x - 6, back);
  const run = feed * (view.w + 14) + time * SPEED - back * (view.w + 14);
  const spread = easeInOut(part(end, 0.06, 0.3)) * 8;
  const lowered = easeOut(part(start, 0.24, 0.48)) * (1 - part(fail, 0.6, 0.72));
  const shake = jam > 0 && fail < 0.42 ? Math.sin(fail * 150) * 0.9 : 0;
  const roller = rollerAt(view, pose) + shake;

  ctx.save();
  clipView(ctx, view);
  drawBed(ctx, view);
  drawPaper(ctx, view, lead, run, spread, done);
  if (jam > 0) drawJam(ctx, roller, jam, done);
  if (lead > view.x) {
    ctx.fillStyle = shade(ctx, roller + ROLLER - 2, 0, roller + ROLLER + 9, 0, [
      [0, "rgb(20 16 10 / 0.42)"],
      [1, "rgb(20 16 10 / 0)"],
    ]);
    ctx.fillRect(roller + ROLLER - 2, 0, 11, 56);
  }
  ctx.restore();

  if (end < 0.9) {
    ctx.save();
    ctx.translate(roller, 28 + (lowered - 1) * 6);
    ctx.scale(mix(1.15, 1, lowered), mix(1.15, 1, lowered));
    ctx.translate(-roller, -28);
    ctx.globalAlpha = part(lowered, 0, 0.6) * (1 - part(end, 0.8, 0.9));
    drawRoller(ctx, roller, end > 0 ? run / ROLLER + roller / ROLLER : run / ROLLER + shake);
    ctx.restore();
  }
}

function drawBed(ctx: CanvasRenderingContext2D, view: View) {
  ctx.fillStyle = shade(ctx, 0, 0, 0, 56, [
    [0, "#4b525e"],
    [0.12, "#272c36"],
    [0.88, "#1b1f28"],
    [1, "#3a404c"],
  ]);
  ctx.fillRect(view.x, 0, view.w, 56);
  for (const y of [3.4, 52.6]) {
    for (let x = view.x + 7; x < view.x + view.w; x += 17) {
      ctx.fillStyle = "#11141a";
      disc(ctx, x, y, 1.5);
      ctx.fillStyle = "#8d95a3";
      disc(ctx, x - 0.2, y - 0.3, 1);
    }
  }
  ctx.fillStyle = "rgb(255 255 255 / 0.07)";
  for (let x = view.x; x < view.x + view.w; x += 6) ctx.fillRect(x, 7, 0.6, 42);
}

function drawPaper(ctx: CanvasRenderingContext2D, view: View, lead: number, run: number, spread: number, paper: string) {
  const width = lead - view.x;
  if (width <= 0) return;
  ctx.fillStyle = "rgb(0 0 0 / 0.45)";
  ctx.fillRect(view.x, 8.4 - spread, width + 0.8, 41 + spread * 2);
  ctx.fillStyle = paper;
  ctx.fillRect(view.x, 7 - spread, width, 42 + spread * 2);
  ctx.save();
  ctx.beginPath();
  ctx.rect(view.x, 0, width, 56);
  ctx.clip();
  ctx.globalAlpha = 1 - spread / 8;
  for (let x = view.x + (((run % 8) + 8) % 8) - 8; x < lead; x += 8) {
    ctx.fillStyle = "#20242d";
    disc(ctx, x, 10.6, 1.35);
    disc(ctx, x, 45.4, 1.35);
  }
  ctx.fillStyle = "rgb(70 60 40 / 0.22)";
  ctx.fillRect(view.x, 13.6, width, 0.4);
  ctx.fillRect(view.x, 42, width, 0.4);
  for (let x = view.x + (((run % 48) + 48) % 48) - 48; x < lead; x += 48) {
    ctx.fillStyle = "rgb(70 60 40 / 0.35)";
    for (let y = 14; y < 42; y += 4) ctx.fillRect(x, y, 0.6, 2);
  }
  ctx.restore();
}

function drawJam(ctx: CanvasRenderingContext2D, roller: number, jam: number, paper: string) {
  const folds = 6;
  const reach = 40 * jam;
  const from = roller - ROLLER - reach + 4;
  const step = reach / folds;
  for (let index = 0; index < folds; index++) {
    const x = from + index * step;
    const rise = jam * (2 + index * 1.1) * (index % 2 ? 1 : 0.5);
    const next = jam * (2 + (index + 1) * 1.1) * (index % 2 ? 0.5 : 1);
    ctx.beginPath();
    ctx.moveTo(x, 7 - rise);
    ctx.lineTo(x + step, 7 - next);
    ctx.lineTo(x + step, 49 + next);
    ctx.lineTo(x, 49 + rise);
    ctx.closePath();
    ctx.fillStyle = paper;
    ctx.fill();
    ctx.fillStyle = index % 2 ? "rgb(50 40 25 / 0.42)" : "rgb(255 255 255 / 0.35)";
    ctx.fill();
  }
}

function drawRoller(ctx: CanvasRenderingContext2D, x: number, turn: number) {
  ctx.fillStyle = shade(ctx, x - 4, 0, x + 4, 0, [
    [0, "#5b626e"],
    [0.4, "#f4f6f9"],
    [1, "#4d535f"],
  ]);
  ctx.beginPath();
  ctx.roundRect(x - 4, -9, 8, 74, 2);
  ctx.fill();

  ctx.fillStyle = shade(ctx, x - ROLLER, 0, x + ROLLER, 0, [
    [0, "#0d0f14"],
    [0.25, "#3c424e"],
    [0.38, "#8f97a6"],
    [0.5, "#454b58"],
    [0.85, "#15181f"],
    [1, "#2c313b"],
  ]);
  ctx.beginPath();
  ctx.roundRect(x - ROLLER, -4, ROLLER * 2, 64, 2.5);
  ctx.fill();

  for (let bar = 0; bar < 14; bar++) {
    const angle = turn + (bar * Math.PI * 2) / 14;
    const facing = Math.cos(angle);
    if (facing <= 0.05) continue;
    const at = x + Math.sin(angle) * (ROLLER - 0.6);
    const row = 6 + ((bar * 5) % 9);
    ctx.fillStyle = `rgb(205 214 230 / ${0.42 * facing})`;
    ctx.fillRect(at - facing, row, 2 * facing, 13);
    ctx.fillRect(at - facing, row + 16, 2 * facing, 7);
    ctx.fillRect(at - facing, row + 26, 2 * facing, 11);
  }

  for (const y of [-4, 56.5]) {
    ctx.fillStyle = shade(ctx, x - ROLLER, 0, x + ROLLER, 0, [
      [0, "#6d420a"],
      [0.35, "#ffe5a0"],
      [0.6, "#c58c2c"],
      [1, "#6d420a"],
    ]);
    ctx.fillRect(x - ROLLER, y, ROLLER * 2, 3.5);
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
