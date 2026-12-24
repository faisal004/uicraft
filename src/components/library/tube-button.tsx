"use client";

import { useEffect, useRef, useState, type ComponentProps, type MouseEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const sizes = {
  sm: "h-11 min-w-[118px] px-4 text-sm [--corner:22px]",
  md: "h-14 min-w-[150px] px-5 text-base [--corner:28px]",
  lg: "h-18 min-w-[193px] px-7 text-xl [--corner:36px]",
};

type ButtonState = "idle" | "pending" | "done" | "failed";

export type TubeButtonProps = Omit<ComponentProps<"button">, "onClick" | "ref" | "type"> & {
  onConfirm: (form: HTMLFormElement | null) => Promise<unknown> | void;
  onFinished?: () => void;
  pendingLabel?: string;
  doneLabel?: string;
  failedLabel?: string;
  size?: keyof typeof sizes;
  type?: "button" | "submit";
};

export function TubeButton({
  onConfirm,
  onFinished,
  pendingLabel = "Sending",
  doneLabel = "Sent",
  failedLabel = "Try again",
  size = "md",
  type = "button",
  className,
  children,
  ...props
}: TubeButtonProps) {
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
          "[--done:#fbf3de] [--on-done:#0d3f3a] [--on-tone:#ffffff] [--tone:#0f5650]",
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
const ACROSS = 150;
const CORNER = 28;
const START = 1350;
const END = 1700;
const FAIL = 1900;
const LOOP = 0.7;
const SHOW = 0.8;
const OPEN = [0.66, 0.94];
const BRASS: [number, string][] = [
  [0, "#6f450c"],
  [0.25, "#ffe9a8"],
  [0.5, "#cf9636"],
  [1, "#5d3807"],
];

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

function drawScene(ctx: CanvasRenderingContext2D, view: View, { start, time, end, fail }: Pose, { done }: Colors) {
  const landed = part(end, 0.26, 0.46) + part(fail, 0.24, 0.42);
  const thud = landed > 0 && landed < 1 ? Math.sin(landed * 26) * (1 - landed) * 1.8 : 0;
  const flow = start * 0.6 + time + end * 0.7 - fail * 1.6;
  const middle = ACROSS / 2;

  ctx.save();
  ctx.translate(end > 0 ? thud : -thud, 0);
  clipView(ctx, view);
  drawInside(ctx, view, flow, 1 - Math.max(part(end, 0.2, 0.4), part(fail, 0.2, 0.4)));

  if (end > 0) {
    const x = mix(-45, middle, overshoot(part(end, 0, 0.3)));
    const open = easeInOut(part(end, 0.42, 0.62));
    drawLetter(ctx, x, easeInOut(part(end, 0.5, 0.66)), "#fbf6e8");
    drawCapsule(ctx, x, open);
  } else if (fail > 0) {
    const x = mix(ACROSS + 45, middle, overshoot(part(fail, 0, 0.28)));
    drawLetter(ctx, x, easeInOut(part(fail, 0.42, 0.56)), "#fbf6e8", part(fail, 0.52, 0.6));
    drawCapsule(ctx, x, easeInOut(part(fail, 0.36, 0.52)));
  } else if (time > 0) {
    const along = (time % LOOP) / LOOP;
    const x = mix(-45, ACROSS + 45, along);
    for (let ghost = 4; ghost > 0; ghost--) {
      ctx.globalAlpha = 0.13;
      drawCapsule(ctx, x - ghost * 7, 0);
    }
    ctx.globalAlpha = 1;
    drawCapsule(ctx, x, 0);
  } else {
    const launch = part(start, 0.8, 1);
    const x = middle - Math.sin(part(start, 0.72, 0.84) * Math.PI) * 4 + launch ** 3 * (middle + 45);
    drawLetter(ctx, x, 1 - easeInOut(part(start, 0.36, 0.58)), "#fbf6e8");
    drawCapsule(ctx, x, 1 - easeOut(part(start, 0.5, 0.7)));
  }

  drawGlass(ctx, view);

  const grow = easeInOut(part(end, 0.66, 0.94));
  if (grow > 0) growPaper(ctx, { x: middle - 24, y: 13, w: 48, h: 30 }, view, grow, done);
  ctx.restore();
}

function drawInside(ctx: CanvasRenderingContext2D, view: View, flow: number, air: number) {
  ctx.fillStyle = shade(ctx, 0, 0, 0, 56, [
    [0, "#071a1b"],
    [0.3, "#1f4543"],
    [0.55, "#2c5b57"],
    [1, "#081d1e"],
  ]);
  ctx.fillRect(view.x, 0, view.w, 56);
  const span = view.w + 60;
  for (let index = 0; index < 11; index++) {
    const x = view.x - 40 + ((((index * 47 + flow * (190 + index * 13)) % span) + span) % span);
    const y = 9 + ((index * 17) % 39);
    ctx.fillStyle = shade(ctx, x, 0, x + 26, 0, [
      [0, "rgb(200 255 245 / 0)"],
      [1, `rgb(200 255 245 / ${0.3 * air})`],
    ]);
    ctx.fillRect(x, y, 26, 0.8);
  }
}

function drawCapsule(ctx: CanvasRenderingContext2D, x: number, open: number) {
  if (open >= 1) return;
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * (1 - part(open, 0.6, 1));
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(x + side * open * 34, 28);
    ctx.scale(side, 1);

    ctx.fillStyle = shade(ctx, 0, -13, 0, 13, [
      [0, "rgb(255 255 255 / 0.55)"],
      [0.25, "rgb(210 245 240 / 0.2)"],
      [0.7, "rgb(160 220 212 / 0.12)"],
      [1, "rgb(255 255 255 / 0.3)"],
    ]);
    ctx.fillRect(0, -12, 13, 24);

    ctx.fillStyle = shade(ctx, 0, -14, 0, 14, BRASS);
    ctx.beginPath();
    ctx.roundRect(12, -13.5, 10, 27, [1.5, 9, 9, 1.5]);
    ctx.fill();
    ctx.fillStyle = "rgb(70 38 4 / 0.45)";
    ctx.fillRect(14.5, -13.5, 0.8, 27);

    ctx.fillStyle = shade(ctx, 0, -16, 0, 16, [
      [0, "#a33a24"],
      [0.3, "#ec7a55"],
      [0.6, "#c04a2f"],
      [1, "#6a1d10"],
    ]);
    ctx.beginPath();
    ctx.roundRect(16.5, -15.5, 3.6, 31, 1.6);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = alpha;
}

function drawLetter(ctx: CanvasRenderingContext2D, x: number, flat: number, paper: string, returned = 0) {
  const height = mix(11, 30, flat);
  const width = mix(23, 48, flat);
  ctx.save();
  ctx.translate(x, 28);
  ctx.fillStyle = "rgb(0 0 0 / 0.3)";
  ctx.fillRect(-width / 2 + 1, -height / 2 + 1.6, width, height);
  ctx.fillStyle = paper;
  ctx.fillRect(-width / 2, -height / 2, width, height);
  ctx.globalAlpha *= 1 - flat;
  ctx.fillStyle = shade(ctx, 0, -height / 2, 0, height / 2, [
    [0, "rgb(90 70 40 / 0.45)"],
    [0.35, "rgb(255 255 255 / 0.6)"],
    [1, "rgb(90 70 40 / 0.6)"],
  ]);
  ctx.fillRect(-width / 2, -height / 2, width, height);
  ctx.fillStyle = "#c04a2f";
  ctx.fillRect(-1.5, -height / 2, 3, height);
  ctx.restore();

  if (flat <= 0.4) return;
  ctx.save();
  ctx.translate(x, 28);
  ctx.globalAlpha *= part(flat, 0.4, 1);
  ctx.fillStyle = "rgb(60 80 80 / 0.4)";
  [30, 36, 33, 20].forEach((line, index) => ctx.fillRect(-18, -8.5 + index * 5, line, 1.5));
  if (returned > 0) {
    ctx.globalAlpha = returned;
    ctx.rotate(-0.16);
    ctx.scale(mix(1.6, 1, returned), mix(1.6, 1, returned));
    ctx.strokeStyle = "#c5301f";
    ctx.lineWidth = 2;
    ctx.strokeRect(-15, -8, 30, 16);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-3.5, -4);
    ctx.moveTo(-8, 0);
    ctx.lineTo(-3.5, 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGlass(ctx: CanvasRenderingContext2D, view: View) {
  ctx.fillStyle = shade(ctx, 0, 0, 0, 56, [
    [0, "rgb(255 255 255 / 0.12)"],
    [0.1, "rgb(255 255 255 / 0.5)"],
    [0.2, "rgb(255 255 255 / 0.08)"],
    [0.7, "rgb(255 255 255 / 0)"],
    [0.88, "rgb(190 255 245 / 0.22)"],
    [1, "rgb(0 0 0 / 0.35)"],
  ]);
  ctx.fillRect(view.x, 0, view.w, 56);
  for (const x of [view.x, view.x + view.w - 11]) {
    ctx.fillStyle = "rgb(0 0 0 / 0.35)";
    ctx.fillRect(x - 1.5, 0, 14, 56);
    ctx.fillStyle = shade(ctx, 0, 0, 0, 56, BRASS);
    ctx.fillRect(x, 0, 11, 56);
    ctx.fillStyle = "rgb(70 38 4 / 0.4)";
    ctx.fillRect(x + 3, 0, 0.8, 56);
    ctx.fillRect(x + 7.4, 0, 0.8, 56);
  }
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

function part(value: number, from: number, to: number) {
  return Math.min(1, Math.max(0, (value - from) / (to - from)));
}

function mix(from: number, to: number, amount: number) {
  return from + (to - from) * amount;
}

function overshoot(value: number) {
  return 1 + 2.2 * (value - 1) ** 3 + 1.2 * (value - 1) ** 2;
}

function easeOut(value: number) {
  return 1 - (1 - value) ** 3;
}

function easeInOut(value: number) {
  return value < 0.5 ? 4 * value ** 3 : 1 - (2 - 2 * value) ** 3 / 2;
}
