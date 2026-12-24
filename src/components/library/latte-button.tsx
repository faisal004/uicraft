"use client";

import { useEffect, useRef, useState, type ComponentProps, type MouseEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const sizes = {
  sm: "h-11 min-w-[44px] px-4 text-sm [--corner:22px]",
  md: "h-14 min-w-[56px] px-5 text-base [--corner:28px]",
  lg: "h-18 min-w-[72px] px-7 text-xl [--corner:36px]",
};

type ButtonState = "idle" | "pending" | "done" | "failed";

export type LatteButtonProps = Omit<ComponentProps<"button">, "onClick" | "ref" | "type"> & {
  onConfirm: (form: HTMLFormElement | null) => Promise<unknown> | void;
  onFinished?: () => void;
  pendingLabel?: string;
  doneLabel?: string;
  failedLabel?: string;
  size?: keyof typeof sizes;
  type?: "button" | "submit";
};

export function LatteButton({
  onConfirm,
  onFinished,
  pendingLabel = "Placing order",
  doneLabel = "Order placed",
  failedLabel = "Try again",
  size = "md",
  type = "button",
  className,
  children,
  ...props
}: LatteButtonProps) {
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
          "[--done:#f3dfc1] [--on-done:#3d1d0d] [--on-tone:#fff4e4] [--tone:#5b2f1b]",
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
const ACROSS = 56;
const CORNER = 28;
const START = 1150;
const END = 1700;
const FAIL = 1200;
const LOOP = 0.01;
const SHOW = 0.8;
const OPEN = [0.64, 0.94];
const CENTER = 28;
const COFFEE = 22;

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
  const pop = easeOut(part(start, 0.45, 0.72)) * (1 - part(end, 0.6, 0.72));
  const drained = easeInOut(part(fail, 0.2, 0.6));
  const radius = COFFEE * mix(0.5, 1, easeOut(part(start, 0.38, 0.66))) * (1 - drained);

  drawHandle(ctx, pop);

  ctx.save();
  clipView(ctx, view);
  ctx.fillStyle = "#ece6dc";
  ctx.fillRect(view.x, 0, view.w, 56);
  drawCup(ctx);
  if (radius > 0.3) {
    ctx.save();
    drawCoffee(ctx, radius);
    const turn = time * 3.4 + easeOut(end) * 2.2 + part(start, 0.6, 1) * 1.2;
    const poured = part(start, 0.62, 1) * 0.55 + Math.min(0.45, time * 0.3);
    if (fail > 0) drawCurds(ctx, fail);
    ctx.globalAlpha = 1 - easeInOut(part(fail, 0, 0.18));
    drawMilk(ctx, turn, poured);
    ctx.globalAlpha = easeInOut(part(end, 0.02, 0.3));
    ctx.fillStyle = radial(ctx, 24, 23, 2, 26, [
      [0, "#dba468"],
      [0.7, "#bd7d42"],
      [1, "#8d5223"],
    ]);
    ctx.fillRect(0, 0, 56, 56);
    ctx.globalAlpha = 1;
    drawCheck(ctx, easeInOut(part(end, 0.2, 0.5)));
    ctx.restore();
    drawGloss(ctx, radius);
  }

  const swell = easeInOut(part(end, 0.64, 0.96));
  if (swell > 0) {
    ctx.globalAlpha = part(end, 0.64, 0.74);
    ctx.fillStyle = done;
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, mix(COFFEE, view.w / 2 + 34, swell), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHandle(ctx: CanvasRenderingContext2D, pop: number) {
  if (pop <= 0) return;
  ctx.save();
  ctx.translate(CENTER, CENTER);
  ctx.rotate(-0.5);
  ctx.translate((pop - 1) * 14, 0);
  ctx.lineJoin = "round";
  for (const [width, color] of [
    [6.4, "#a89f92"],
    [5.4, "#f7f3ec"],
    [1.6, "#ffffff"],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(24, -7);
    ctx.bezierCurveTo(42, -9, 42, 9, 24, 7);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCup(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = shade(ctx, 8, 4, 46, 54, [
    [0, "#ffffff"],
    [0.5, "#f3eee6"],
    [1, "#c9c0b2"],
  ]);
  circle(ctx, 28);
  ctx.fillStyle = shade(ctx, 10, 6, 44, 50, [
    [0, "#a79d8f"],
    [0.45, "#ded7cb"],
    [1, "#fffdf9"],
  ]);
  circle(ctx, 24.6);
}

function drawCoffee(ctx: CanvasRenderingContext2D, radius: number) {
  ctx.beginPath();
  ctx.arc(CENTER, CENTER, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = radial(ctx, CENTER, CENTER, 0, radius, [
    [0, "#6d3a1a"],
    [0.6, "#4a230d"],
    [0.88, "#6b3815"],
    [0.95, "#c08546"],
    [1, "#8a5526"],
  ]);
  ctx.fillRect(0, 0, 56, 56);
}

function drawMilk(ctx: CanvasRenderingContext2D, turn: number, poured: number) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [width, color] of [
    [6.5, "rgb(196 138 84 / 0.4)"],
    [4, "rgb(231 196 152 / 0.65)"],
    [2, "rgb(255 246 230 / 0.95)"],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (let arm = 0; arm < 3; arm++) {
      ctx.beginPath();
      for (let step = 0; step <= 26; step++) {
        const along = (step / 26) * poured;
        const angle = turn - along * 4.4 + (arm * Math.PI * 2) / 3;
        const reach = 1 + along * 19 + Math.sin(along * 9 + turn) * 0.7;
        ctx.lineTo(CENTER + Math.cos(angle) * reach, CENTER + Math.sin(angle) * reach);
      }
      ctx.stroke();
    }
  }
}

function drawCurds(ctx: CanvasRenderingContext2D, fail: number) {
  for (let index = 0; index < 34; index++) {
    const angle = index * 2.4;
    const reach = Math.sqrt(index / 34) * 20 * (0.5 + part(fail, 0, 0.25) * 0.5);
    ctx.globalAlpha = part(fail, 0, 0.12);
    ctx.fillStyle = index % 3 ? "#f1dfc4" : "#cfa878";
    ctx.beginPath();
    ctx.ellipse(CENTER + Math.cos(angle) * reach, CENTER + Math.sin(angle) * reach, 1.1 + (index % 4) * 0.4, 1, angle, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawCheck(ctx: CanvasRenderingContext2D, drawn: number) {
  if (drawn <= 0) return;
  const points = [
    [17, 28.5],
    [25, 36.5],
    [40, 20],
  ];
  const short = part(drawn, 0, 0.36);
  const long = part(drawn, 0.36, 1);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [width, color] of [
    [10, "rgb(122 68 28 / 0.55)"],
    [7.6, "#fff6e6"],
    [4.2, "#d8a670"],
    [2.4, "#fffaf0"],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    ctx.lineTo(mix(points[0][0], points[1][0], short), mix(points[0][1], points[1][1], short));
    if (long > 0) ctx.lineTo(mix(points[1][0], points[2][0], long), mix(points[1][1], points[2][1], long));
    ctx.stroke();
  }
}

function drawGloss(ctx: CanvasRenderingContext2D, radius: number) {
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgb(255 255 255 / 0.4)";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(CENTER, CENTER, Math.max(radius - 2.6, 0), Math.PI * 1.08, Math.PI * 1.42);
  ctx.stroke();
}

function circle(ctx: CanvasRenderingContext2D, radius: number) {
  ctx.beginPath();
  ctx.arc(CENTER, CENTER, radius, 0, Math.PI * 2);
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
