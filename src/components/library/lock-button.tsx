"use client";

import { useEffect, useRef, useState, type ComponentProps, type MouseEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const sizes = {
  sm: "h-11 min-w-27.5 px-4 text-sm [--corner:13px]",
  md: "h-14 min-w-35 px-5 text-base [--corner:16px]",
  lg: "h-18 min-w-45 px-7 text-xl [--corner:21px]",
};

type LockState = "idle" | "pending" | "done" | "failed";

export type LockButtonProps = Omit<ComponentProps<"button">, "onClick" | "ref" | "type"> & {
  onUnlock: (form: HTMLFormElement | null) => Promise<unknown> | void;
  onUnlocked?: () => void;
  pendingLabel?: string;
  doneLabel?: string;
  failedLabel?: string;
  size?: keyof typeof sizes;
  type?: "button" | "submit";
};

export function LockButton({
  onUnlock,
  onUnlocked,
  pendingLabel = "Unlocking",
  doneLabel = "Unlocked",
  failedLabel = "Try again",
  size = "md",
  type = "button",
  className,
  children,
  onPointerEnter,
  onPointerLeave,
  ...props
}: LockButtonProps) {
  const [state, setState] = useState<LockState>("idle");
  const root = useRef<HTMLButtonElement>(null);
  const face = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const lock = useRef<ReturnType<typeof createLock> | null>(null);
  const running = useRef(false);
  const ready = state === "idle" || state === "failed";

  useEffect(() => {
    if (!root.current || !face.current || !canvas.current) return;
    const current = createLock(root.current, face.current, canvas.current);
    lock.current = current;
    return () => current.stop();
  }, []);

  async function unlock(form: HTMLFormElement | null) {
    const scene = lock.current;
    if (!scene || running.current) return;
    running.current = true;
    setState("pending");

    let request: Promise<unknown>;
    try {
      request = Promise.resolve(onUnlock(form));
    } catch (error) {
      request = Promise.reject(error);
    }
    const outcome = request.then(
      () => true,
      () => false,
    );

    await scene.insert();
    const opened = await outcome;
    if (opened) await scene.open(() => setState("done"));
    else await scene.reject(() => setState("failed"));
    running.current = false;
    if (opened) onUnlocked?.();
  }

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    const { form, formNoValidate } = event.currentTarget;
    if (type === "submit") event.preventDefault();
    if (!ready) return;
    if (type === "submit" && form && !form.noValidate && !formNoValidate && !form.reportValidity()) return;
    void unlock(form);
  }

  const labels: Record<LockState, ReactNode> = {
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
        onPointerEnter={(event) => {
          onPointerEnter?.(event);
          if (event.pointerType === "mouse") lock.current?.peek(true);
        }}
        onPointerLeave={(event) => {
          onPointerLeave?.(event);
          lock.current?.peek(false);
        }}
        className={cn(
          "relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-(--corner) font-medium whitespace-nowrap text-(--on-tone) outline-none select-none",
          "[--done:#f3c24f] [--on-done:#2e1b06] [--on-tone:#ffffff] [--tone:#4b2358]",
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
          className="absolute inset-0 bg-(--tone) [clip-path:inset(0_var(--lock-side,0px)_round_var(--corner))]"
        >
          <span className={cn("absolute inset-0 bg-(--done)", state !== "done" && "invisible")} />
          <span className="absolute inset-0 bg-linear-to-b from-white/18 via-transparent to-black/18" />
          <canvas ref={canvas} className="absolute inset-0 size-full" />
          <span className="absolute inset-y-0 right-(--lock-side,0px) left-(--lock-side,0px) rounded-(--corner) shadow-[inset_0_1px_0_rgb(255_255_255/0.35),inset_0_0_0_1px_rgb(0_0_0/0.18),inset_0_-2px_1px_rgb(0_0_0/0.22)]" />
        </span>
        <span className="relative grid justify-items-center">
          {(Object.keys(labels) as LockState[]).map((key) => (
            <span
              key={key}
              className={cn(
                "col-start-1 row-start-1 inline-flex items-center gap-2 transition-[opacity,scale,visibility] duration-200 motion-reduce:transition-none",
                key === "done" && "text-(--on-done)",
                key === state && !ready && "delay-150 motion-reduce:delay-0",
                key === state && state === "failed" && "delay-200 motion-reduce:delay-0",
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

type Tween = { start: number; duration: number; draw: (progress: number) => void; done: () => void };

function createLock(root: HTMLElement, face: HTMLElement, canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const pose: LockPose = { side: 0, out: 1, reveal: 0, turn: 0, part: 0, glow: 0, pins: [] };
  let tween: Tween | null = null;
  let closed = 0;
  let busy = false;
  let peeking = false;
  let jiggleFrom = 0;
  let last = 0;
  let frame = 0;

  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function render(elapsed: number) {
    const width = root.clientWidth;
    const height = root.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    pose.side = (closed * Math.max(0, width - (ACROSS * height) / 56)) / 2;
    face.style.setProperty("--lock-side", `${pose.side.toFixed(2)}px`);

    const lifted = pinHeights(pose.out);
    pose.pins = lifted.map((goal, index) => {
      const current = pose.pins[index] ?? goal;
      return goal < current ? goal : current + (goal - current) * (1 - Math.exp(-elapsed * 30));
    });
    drawLock(ctx, height, getComputedStyle(face).backgroundColor, pose);
  }

  function tick(now: number) {
    const elapsed = Math.min(0.04, (now - last) / 1000);
    last = now;
    let moving = busy;

    if (tween) {
      const { start, duration, draw, done } = tween;
      const progress = Math.min(1, Math.max(0, (now - start) / duration));
      draw(progress);
      if (progress === 1) {
        tween = null;
        done();
      }
    } else if (jiggleFrom) {
      const time = (now - jiggleFrom) / 1000;
      pose.out = HALF_PITCH * (1 + 0.68 * Math.sin(time * 11) + 0.24 * Math.sin(time * 27));
    } else if (!busy) {
      const goal = peeking ? 1 - 13 / TRAVEL : 1;
      pose.out += (goal - pose.out) * (1 - Math.exp(-elapsed * 16));
      moving = Math.abs(goal - pose.out) > 0.0005;
      if (!moving) pose.out = goal;
    }

    render(elapsed);
    frame = moving ? requestAnimationFrame(tick) : 0;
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

  return {
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
    peek(next: boolean) {
      peeking = next && !reduced();
      if (!busy) start();
    },
    async insert() {
      if (reduced()) return;
      busy = true;
      const from = pose.out;
      await play(780, (progress) => {
        closed = easeInOut(part(progress, 0, 0.36));
        pose.reveal = easeInOut(part(progress, 0.24, 0.66));
        pose.out = mix(from, HALF_PITCH, easeInOut(part(progress, 0.2, 1)));
      });
      jiggleFrom = performance.now();
    },
    async open(onPart: () => void) {
      if (!busy) {
        onPart();
        return;
      }
      jiggleFrom = 0;
      const from = pose.out;
      await play(150, (progress) => {
        pose.out = mix(from, 0, easeOut(progress));
      });
      await play(190, (progress) => {
        pose.glow = easeOut(progress);
      });
      await play(380, (progress) => {
        pose.turn = easeInOut(progress);
      });
      onPart();
      await play(560, (progress) => {
        pose.part = easeInOut(part(progress, 0, 0.75));
        closed = 1 - easeInOut(part(progress, 0.3, 1));
      });
      busy = false;
      pose.reveal = 0;
      pose.out = 1;
      peeking = false;
    },
    async reject(onEject: () => void) {
      if (!busy) {
        onEject();
        return;
      }
      jiggleFrom = 0;
      const from = pose.out;
      const stuck = HALF_PITCH * 0.6;
      await play(130, (progress) => {
        pose.out = mix(from, stuck, easeOut(progress));
      });
      await play(420, (progress) => {
        pose.turn = 0.16 * Math.abs(Math.sin(progress * Math.PI * 2));
      });
      pose.turn = 0;
      root.animate(
        { translate: ["0", "5px", "-2px", "0"] },
        { duration: 320, easing: "ease-out" },
      );
      await play(300, (progress) => {
        pose.out = mix(stuck, 1, progress * progress);
      });
      onEject();
      await play(380, (progress) => {
        pose.reveal = 1 - easeInOut(part(progress, 0, 0.6));
        closed = 1 - easeInOut(part(progress, 0.4, 1));
      });
      busy = false;
    },
  };
}

const SHEAR = 24;
const AXIS = 36;
const REST = 38;
const RIDGE = 29;
const KEY_BOTTOM = 43;
const MOUTH = 44;
const PITCH = 16;
const CUTS = [32, 36, 30.5, 37, 33.5];
const LENGTH = PITCH * CUTS.length + 2;
const ACROSS = MOUTH + LENGTH + 12;
const TRAVEL = MOUTH + LENGTH + 1;
const HALF_PITCH = PITCH / TRAVEL / 2;

const PROFILE: [number, number][] = [
  [0, RIDGE],
  [3, RIDGE],
  ...CUTS.flatMap((cut, index): [number, number][] => {
    const center = PITCH * (index + 0.5);
    const next = CUTS[index + 1];
    const ridge: [number, number][] =
      next === undefined ? [] : [[center + PITCH / 2, Math.max(RIDGE, Math.min(cut, next) - 3.4)]];
    return [[center - 1.8, cut], [center + 1.8, cut], ...ridge];
  }),
  [LENGTH - 5, 30.5],
  [LENGTH, 39.5],
];

type LockPose = {
  side: number;
  out: number;
  reveal: number;
  turn: number;
  part: number;
  glow: number;
  pins: number[];
};

function pinHeights(out: number) {
  return CUTS.map((_, index) => {
    const x = PITCH * (index + 0.5) + out * TRAVEL;
    if (x >= LENGTH) return REST;
    const next = Math.max(1, PROFILE.findIndex(([edge]) => edge >= x));
    const [fromX, fromY] = PROFILE[next - 1];
    const [toX, toY] = PROFILE[next];
    return Math.min(REST, mix(fromY, toY, (x - fromX) / Math.max(toX - fromX, 0.001)));
  });
}

function drawLock(ctx: CanvasRenderingContext2D, height: number, tone: string, pose: LockPose) {
  if (pose.part >= 1 || (pose.reveal <= 0 && pose.out >= 1)) return;
  const unit = height / 56;
  const shift = -pose.out * TRAVEL;

  ctx.save();
  ctx.translate(pose.side, 0);
  ctx.scale(unit, unit);

  if (pose.reveal > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, -56, (ACROSS + 1) * pose.reveal, 168);
    ctx.clip();

    ctx.save();
    ctx.translate(0, -pose.part * (SHEAR + 6));
    castShadow(ctx, pose.part, 3);
    drawHousing(ctx, tone, pose.pins);
    ctx.restore();

    ctx.save();
    ctx.translate(0, pose.part * (56 - SHEAR + 6));
    castShadow(ctx, pose.part, -3);
    drawPlug(ctx, tone, pose.pins, pose.turn, shift);
    ctx.restore();

    if (pose.glow > 0 && pose.part === 0) {
      ctx.save();
      ctx.fillStyle = `rgb(255 222 140 / ${pose.glow})`;
      ctx.shadowColor = "rgb(255 180 50)";
      ctx.shadowBlur = 7 * ctx.getTransform().a;
      ctx.fillRect(MOUTH, SHEAR - 0.5, (ACROSS - MOUTH) * pose.glow, 1);
      ctx.restore();
    }
    ctx.restore();

    if (pose.reveal < 1) {
      ctx.fillStyle = "rgb(255 255 255 / 0.45)";
      ctx.fillRect(ACROSS * pose.reveal - 0.6, 0, 1.2, 56);
    }
  } else {
    drawKey(ctx, 0, shift);
  }

  ctx.restore();
}

function castShadow(ctx: CanvasRenderingContext2D, part: number, offset: number) {
  if (part <= 0) return;
  const scale = ctx.getTransform().a;
  ctx.save();
  ctx.shadowColor = "rgb(60 30 0 / 0.5)";
  ctx.shadowBlur = 6 * scale;
  ctx.shadowOffsetY = offset * scale;
  ctx.fillStyle = "#000";
  if (offset > 0) ctx.fillRect(0, 0, ACROSS, SHEAR);
  else ctx.fillRect(0, SHEAR, ACROSS, 56 - SHEAR);
  ctx.restore();
}

function drawBody(ctx: CanvasRenderingContext2D, tone: string, top: number, bottom: number, stops: [number, string][]) {
  ctx.fillStyle = tone;
  ctx.fillRect(0, top, ACROSS + 1, bottom - top);
  ctx.fillStyle = shade(ctx, 0, top, 0, bottom, stops);
  ctx.fillRect(MOUTH, top, ACROSS + 1 - MOUTH, bottom - top);

  ctx.lineWidth = 0.25;
  for (let y = top + 0.7; y < bottom; y += 1.1) {
    const grain = Math.abs(Math.sin(y * 91.7));
    ctx.strokeStyle = grain > 0.5 ? `rgb(255 255 255 / ${grain * 0.13})` : `rgb(0 0 0 / ${0.06 + grain * 0.2})`;
    ctx.beginPath();
    ctx.moveTo(MOUTH, y);
    ctx.lineTo(ACROSS + 1, y);
    ctx.stroke();
  }

  ctx.fillStyle = shade(ctx, 0, 0, MOUTH, 0, [
    [0, "rgb(0 0 0 / 0.62)"],
    [0.8, "rgb(0 0 0 / 0.7)"],
    [1, "rgb(0 0 0 / 0.86)"],
  ]);
  ctx.fillRect(0, top, MOUTH, bottom - top);
}

function drawCollar(ctx: CanvasRenderingContext2D, top: number, bottom: number) {
  ctx.fillStyle = shade(ctx, MOUTH - 2.5, 0, MOUTH + 1.5, 0, [
    [0, "#7d4c0c"],
    [0.3, "#ffe7a3"],
    [0.55, "#d39a35"],
    [1, "#6d400a"],
  ]);
  ctx.fillRect(MOUTH - 2.5, top, 4, bottom - top);
}

function drawChamber(ctx: CanvasRenderingContext2D, x: number, top: number, bottom: number) {
  if (bottom <= top) return;
  ctx.fillStyle = shade(ctx, x - 4.2, 0, x + 4.2, 0, [
    [0, "#060307"],
    [0.5, "#2a2129"],
    [1, "#0c070d"],
  ]);
  ctx.fillRect(x - 4.2, top, 8.4, bottom - top);
  ctx.fillStyle = "rgb(255 255 255 / 0.28)";
  ctx.fillRect(x + 4.2, top, 0.4, bottom - top);
  ctx.fillStyle = "rgb(0 0 0 / 0.45)";
  ctx.fillRect(x - 4.7, top, 0.5, bottom - top);
}

function drawHousing(ctx: CanvasRenderingContext2D, tone: string, pins: number[]) {
  drawBody(ctx, tone, 0, SHEAR, [
    [0, "rgb(255 255 255 / 0.34)"],
    [0.3, "rgb(255 255 255 / 0.12)"],
    [1, "rgb(0 0 0 / 0.2)"],
  ]);
  drawCollar(ctx, 0, SHEAR);

  pins.forEach((tip, index) => {
    const x = pinX(index);
    const top = pinTop(index, tip) - 10;
    drawChamber(ctx, x, 2.5, SHEAR);
    drawSpring(ctx, x, 2.8, top);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 4.2, 0, 8.4, SHEAR);
    ctx.clip();
    drawDriver(ctx, x, top);
    ctx.restore();
  });

  ctx.fillStyle = "rgb(0 0 0 / 0.5)";
  ctx.fillRect(MOUTH + 1.5, SHEAR - 0.5, ACROSS - MOUTH, 0.5);
}

function drawSpring(ctx: CanvasRenderingContext2D, x: number, from: number, to: number) {
  const coils = 4;
  const step = (to - from) / coils;
  ctx.lineCap = "round";
  for (const front of [false, true]) {
    ctx.strokeStyle = front
      ? shade(ctx, x - 3, 0, x + 3, 0, [
          [0, "#7f8893"],
          [0.4, "#ffffff"],
          [1, "#6c7480"],
        ])
      : "#4b4f58";
    ctx.lineWidth = front ? 1.15 : 0.8;
    for (let coil = 0; coil < coils; coil++) {
      const y = from + step * coil;
      ctx.beginPath();
      ctx.moveTo(x - 2.7, front ? y : y + step);
      ctx.lineTo(x + 2.7, y + step * 0.5);
      ctx.stroke();
    }
  }
  ctx.lineCap = "butt";
}

function drawPlug(ctx: CanvasRenderingContext2D, tone: string, pins: number[], turn: number, shift: number) {
  const angle = (turn * Math.PI) / 2;
  const flat = Math.cos(angle);
  const facing = Math.sin(angle);
  const tilt = (y: number) => AXIS + (y - AXIS) * flat;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, SHEAR, ACROSS + 1, 56 - SHEAR);
  ctx.clip();

  drawBody(ctx, tone, SHEAR, 56, [
    [0, "rgb(255 255 255 / 0.12)"],
    [0.2, "rgb(255 255 255 / 0.46)"],
    [0.34, "rgb(255 255 255 / 0.24)"],
    [0.75, "rgb(0 0 0 / 0.1)"],
    [1, "rgb(0 0 0 / 0.42)"],
  ]);

  const slot = Math.max(17 * flat, 4.4);
  const slotTop = AXIS - slot / 2;
  const slotEnd = MOUTH + LENGTH + 4;
  ctx.fillStyle = shade(ctx, 0, slotTop, 0, slotTop + slot, [
    [0, "#050206"],
    [0.4, "#1d151e"],
    [1, "#31262f"],
  ]);
  ctx.beginPath();
  ctx.roundRect(MOUTH, slotTop, slotEnd - MOUTH, slot, [0, 1.5, 1.5, 0]);
  ctx.fill();
  ctx.fillStyle = "rgb(255 255 255 / 0.3)";
  ctx.fillRect(MOUTH, slotTop + slot, slotEnd - MOUTH - 1, 0.45);
  pins.forEach((_, index) => drawChamber(ctx, pinX(index), tilt(SHEAR), tilt(AXIS - 8.4)));

  drawKey(ctx, turn, shift);
  drawCollar(ctx, SHEAR, tilt(AXIS - 8.5));
  drawCollar(ctx, tilt(AXIS + 8.5), 56);

  pins.forEach((tip, index) => {
    const x = pinX(index);
    const top = pinTop(index, tip);
    if (turn < 0.2) drawDriver(ctx, x, top - 10);
    drawKeyPin(ctx, x, top, tip, tilt);

    if (facing > 0.02) {
      const y = tilt(top);
      ctx.fillStyle = shade(ctx, x - 3, y - 3 * facing, x + 3, y + 3 * facing, [
        [0, "#fff0bd"],
        [0.5, "#e9b04a"],
        [1, "#a2650f"],
      ]);
      ctx.strokeStyle = "#5d3608";
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.ellipse(x, y, 3.2, 3.2 * facing, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "rgb(255 245 205 / 0.7)";
      ctx.beginPath();
      ctx.ellipse(x, y, 2.1, 2.1 * facing, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  ctx.restore();
}

function keyPath(flat: number) {
  const path = new Path2D();
  path.moveTo(-13, 31.5);
  path.lineTo(-3.5, 31.5);
  path.lineTo(-3.5, 27.2);
  path.lineTo(-0.5, 27.2);
  for (const [x, y] of PROFILE) path.lineTo(x, y);
  path.lineTo(LENGTH - 2.5, KEY_BOTTOM);
  path.lineTo(-0.5, KEY_BOTTOM);
  path.lineTo(-0.5, 44.8);
  path.lineTo(-3.5, 44.8);
  path.lineTo(-3.5, 40.5);
  path.lineTo(-13, 40.5);
  path.bezierCurveTo(-15, 47, -19, 50, -25, 50);
  path.bezierCurveTo(-34, 50, -39, 44, -39, 36);
  path.bezierCurveTo(-39, 28, -34, 22, -25, 22);
  path.bezierCurveTo(-19, 22, -15, 25, -13, 31.5);
  path.closePath();
  if (flat > 0.3) {
    path.moveTo(-28.3, 36);
    path.ellipse(-31.5, 36, 3.2, 4.6, 0, 0, Math.PI * 2);
  }
  return path;
}

function drawKey(ctx: CanvasRenderingContext2D, turn: number, shift: number) {
  const flat = Math.cos((turn * Math.PI) / 2);
  const scale = ctx.getTransform().a;
  const path = keyPath(flat);

  ctx.save();
  ctx.translate(MOUTH + shift, AXIS);
  ctx.scale(1, Math.max(flat, 0.17));
  ctx.translate(0, -AXIS);

  ctx.save();
  ctx.shadowColor = "rgb(0 0 0 / 0.6)";
  ctx.shadowBlur = 2.5 * scale;
  ctx.shadowOffsetY = 1.4 * scale;
  ctx.fillStyle = shade(ctx, 0, 22, 0, 50, [
    [0, "#fbfcfd"],
    [0.28, "#c3c8ce"],
    [0.46, "#eef1f4"],
    [0.62, "#a9afb7"],
    [1, "#656b74"],
  ]);
  ctx.fill(path, "evenodd");
  ctx.restore();

  ctx.save();
  ctx.clip(path, "evenodd");
  ctx.fillStyle = shade(ctx, -39, 22, LENGTH, 50, [
    [0, "rgb(255 255 255 / 0)"],
    [0.14, "rgb(255 255 255 / 0.5)"],
    [0.22, "rgb(255 255 255 / 0)"],
    [0.55, "rgb(255 255 255 / 0.35)"],
    [0.66, "rgb(255 255 255 / 0)"],
  ]);
  ctx.fillRect(-40, 20, LENGTH + 42, 32);

  ctx.translate(0, 0.7);
  ctx.strokeStyle = "rgb(255 255 255 / 0.9)";
  ctx.lineWidth = 1;
  ctx.stroke(path);
  ctx.translate(0, -0.7);
  ctx.strokeStyle = "rgb(38 42 50 / 0.75)";
  ctx.lineWidth = 0.7;
  ctx.stroke(path);

  if (flat > 0.3) {
    ctx.fillStyle = "rgb(35 40 48 / 0.55)";
    ctx.fillRect(-0.5, 38.8, LENGTH - 3, 1.2);
    ctx.fillStyle = "rgb(255 255 255 / 0.75)";
    ctx.fillRect(-0.5, 40, LENGTH - 3, 0.5);

    ctx.lineWidth = 0.5;
    for (const [offset, color] of [
      [0.5, "rgb(255 255 255 / 0.8)"],
      [0, "rgb(50 55 64 / 0.55)"],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.ellipse(-22.2, 36 + offset, 4.4, 7.6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.restore();
}

function drawDriver(ctx: CanvasRenderingContext2D, x: number, top: number) {
  ctx.fillStyle = shade(ctx, x - 3.3, 0, x + 3.3, 0, [
    [0, "#4d545f"],
    [0.2, "#aab2bd"],
    [0.38, "#ffffff"],
    [0.55, "#bcc4ce"],
    [0.85, "#666e7a"],
    [1, "#8b939f"],
  ]);
  ctx.beginPath();
  ctx.roundRect(x - 3.3, top, 6.6, 9.8, 0.9);
  ctx.fill();
  ctx.fillStyle = "rgb(20 24 32 / 0.45)";
  ctx.fillRect(x - 3.3, top + 2.4, 6.6, 0.6);
  ctx.fillRect(x - 3.3, top + 6.8, 6.6, 0.6);
  ctx.fillStyle = "rgb(255 255 255 / 0.4)";
  ctx.fillRect(x - 3.3, top + 3, 6.6, 0.35);
  ctx.fillRect(x - 3.3, top + 7.4, 6.6, 0.35);
}

function drawKeyPin(
  ctx: CanvasRenderingContext2D,
  x: number,
  top: number,
  tip: number,
  tilt: (y: number) => number,
) {
  ctx.fillStyle = shade(ctx, x - 3.3, 0, x + 3.3, 0, [
    [0, "#6b3f08"],
    [0.2, "#d3922d"],
    [0.38, "#fff0b8"],
    [0.55, "#e0a43c"],
    [0.85, "#885109"],
    [1, "#b37a24"],
  ]);
  ctx.beginPath();
  ctx.moveTo(x - 3.3, tilt(top));
  ctx.lineTo(x + 3.3, tilt(top));
  ctx.lineTo(x + 3.3, tilt(tip - 2.6));
  ctx.lineTo(x + 1.1, tilt(tip));
  ctx.lineTo(x - 1.1, tilt(tip));
  ctx.lineTo(x - 3.3, tilt(tip - 2.6));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgb(80 45 5 / 0.6)";
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.moveTo(x - 3.3, tilt(tip - 2.6));
  ctx.lineTo(x + 3.3, tilt(tip - 2.6));
  ctx.stroke();
}

function pinX(index: number) {
  return MOUTH + PITCH * (index + 0.5);
}

function pinTop(index: number, tip: number) {
  return tip - (CUTS[index] - SHEAR);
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
