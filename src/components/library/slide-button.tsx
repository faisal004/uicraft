"use client";

import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import { cn } from "@/lib/utils";

const sizes = {
  sm: "h-11 text-sm [--ball:34px] [--inset:5px] [&_svg]:size-3.5",
  md: "h-14 text-base [--ball:44px] [--inset:6px] [&_svg]:size-4",
  lg: "h-18 text-xl [--ball:56px] [--inset:8px] [&_svg]:size-5",
};

const confirmAt = 0.92;
const dragThreshold = 3;
const fullTurn = Math.PI * 2;
const spinSpeed = 9;

const css = `
.slide-button {
  --forward: 1;
  --slide-angle: calc((var(--slide-open, 0) * var(--slide-turn, 9.4248) + var(--slide-spin, 0)) * 1rad);
  --slide-left: calc((1 - var(--slide-open, 0)) * (100% - var(--inset) * 2 - var(--ball)));
}
.slide-button:dir(rtl) { --forward: -1; }
.slide-button__label {
  translate: calc(var(--slide-open, 0) * var(--forward) * (0.8em - var(--inset) - var(--ball)));
}
.slide-button__paint {
  clip-path: inset(
    var(--inset)
    calc(var(--inset) + var(--slide-left) * (1 + var(--forward)) / 2)
    var(--inset)
    calc(var(--inset) + var(--slide-left) * (1 - var(--forward)) / 2)
    round 999px
  );
}
.slide-button__path {
  translate: calc(var(--slide-open, 0) * var(--forward) * 100%);
}
.slide-button__spot {
  --facing: cos(var(--slide-angle) + var(--side));
  translate: calc(sin(var(--slide-angle) + var(--side)) * var(--forward) * var(--ball) / 2);
  scale: max(0, var(--facing)) 1;
  opacity: clamp(0, var(--facing) * 20, 1);
}
`;

type SlideState = "idle" | "pending" | "done" | "failed";

type Drag = {
  pointerId: number;
  startX: number;
  from: number;
  travel: number;
  direction: number;
  moved: boolean;
};

export type SlideButtonProps = Omit<ComponentProps<"button">, "type" | "onClick" | "ref"> & {
  onConfirm: () => Promise<unknown> | void;
  doneLabel?: string;
  failedLabel?: string;
  pendingLabel?: string;
  icon?: ReactNode;
  size?: keyof typeof sizes;
};

function createRoller(root: HTMLElement) {
  let open = 0;
  let spin = 0;
  let target = 0;
  let spinTarget = 0;
  let spinning = false;
  let nudgeUntil = 0;
  let last = 0;
  let frame = 0;

  function draw() {
    const travel = root.clientWidth - root.clientHeight;
    const radius = parseFloat(getComputedStyle(root).getPropertyValue("--ball")) / 2;
    const odd = Math.max(1, Math.round((travel / (radius * Math.PI) - 1) / 2) * 2 + 1);
    root.style.setProperty("--slide-turn", String(odd * Math.PI));
    root.style.setProperty("--slide-open", open.toFixed(4));
    root.style.setProperty("--slide-spin", spin.toFixed(4));
  }

  function tick(now: number) {
    const elapsed = Math.min(0.04, (now - last) / 1000);
    last = now;
    const goal = now < nudgeUntil ? 0.12 : target;
    open += (goal - open) * (1 - Math.exp(-elapsed * 11));
    if (spinning) spin += elapsed * spinSpeed;
    else spin += (spinTarget - spin) * (1 - Math.exp(-elapsed * 7));
    const settled = goal === target && !spinning && Math.abs(target - open) < 0.001 && Math.abs(spinTarget - spin) < 0.005;
    if (settled) {
      open = target;
      spin = 0;
      spinTarget = 0;
      frame = 0;
    } else {
      frame = requestAnimationFrame(tick);
    }
    draw();
  }

  function start() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  return {
    stop,
    hold() {
      stop();
      nudgeUntil = 0;
      return open;
    },
    drag(position: number) {
      open = position;
      draw();
    },
    nudge() {
      nudgeUntil = performance.now() + 170;
      start();
    },
    settle(state: SlideState) {
      const forward = state === "pending" || state === "done";
      target = forward ? 1 : 0;
      nudgeUntil = 0;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        stop();
        open = target;
        spin = 0;
        draw();
        return;
      }
      spinning = state === "pending";
      if (state === "done") spinTarget = Math.ceil((spin + Math.PI) / fullTurn) * fullTurn;
      else if (!spinning) {
        spin %= fullTurn;
        spinTarget = 0;
      }
      start();
    },
  };
}

function Icon({ path, className }: { path: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={path} />
    </svg>
  );
}

export function SlideButton({
  onConfirm,
  doneLabel = "Done",
  failedLabel = "Try again",
  pendingLabel = "Working",
  icon,
  size = "md",
  className,
  children,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  ...props
}: SlideButtonProps) {
  const [state, setState] = useState<SlideState>("idle");
  const root = useRef<HTMLButtonElement>(null);
  const ball = useRef<HTMLSpanElement>(null);
  const roller = useRef<ReturnType<typeof createRoller> | null>(null);
  const drag = useRef<Drag | null>(null);
  const dragged = useRef(false);
  const running = useRef(false);
  const ready = state === "idle" || state === "failed";

  useEffect(() => {
    if (!root.current) return;
    const current = createRoller(root.current);
    roller.current = current;
    return () => current.stop();
  }, []);

  function change(next: SlideState) {
    setState(next);
    roller.current?.settle(next);
  }

  async function confirm() {
    if (running.current || !ready) return;
    running.current = true;
    try {
      const result = onConfirm();
      if (result) {
        change("pending");
        await result;
      }
      change("done");
    } catch {
      change("failed");
    } finally {
      running.current = false;
    }
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    onPointerDown?.(event);
    dragged.current = false;
    const handle = ball.current;
    if (event.defaultPrevented || event.button !== 0 || !event.isPrimary || !ready || !handle) return;
    if (!handle.contains(event.target as Node)) return;
    const element = event.currentTarget;
    element.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      from: roller.current?.hold() ?? 0,
      travel: Math.max(1, element.clientWidth - element.clientHeight),
      direction: getComputedStyle(element).direction === "rtl" ? -1 : 1,
      moved: false,
    };
  }

  function position(current: Drag, clientX: number) {
    const distance = (clientX - current.startX) * current.direction;
    return Math.min(1, Math.max(0, current.from + distance / current.travel));
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    onPointerMove?.(event);
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (!current.moved && Math.abs(event.clientX - current.startX) < dragThreshold) return;
    current.moved = true;
    dragged.current = true;
    roller.current?.drag(position(current, event.clientX));
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>, cancelled: boolean) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    if (!cancelled && current.moved && position(current, event.clientX) >= confirmAt) void confirm();
    else roller.current?.settle("idle");
  }

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (!ready) return;
    if (event.detail === 0) {
      void confirm();
      return;
    }
    if (dragged.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    roller.current?.nudge();
  }

  const arrow = icon ?? <Icon path="M5 12h14m-6-6 6 6-6 6" className="rtl:-scale-x-100" />;
  const labels: Record<SlideState, ReactNode> = {
    idle: children,
    pending: pendingLabel,
    done: doneLabel,
    failed: failedLabel,
  };
  const label = (
    <span className="slide-button__label grid justify-items-center">
      {(Object.keys(labels) as SlideState[]).map((key) => (
        <span
          key={key}
          className={cn(
            "col-start-1 row-start-1 transition-[opacity,visibility] duration-200 motion-reduce:transition-none",
            key !== state && "invisible opacity-0",
          )}
        >
          {labels[key]}
        </span>
      ))}
    </span>
  );
  const padding = "ps-[calc(var(--inset)+var(--ball)+0.7em)] pe-[1.5em]";
  const spot =
    "slide-button__spot absolute inset-[17%] flex items-center justify-center rounded-full bg-white text-zinc-900";

  return (
    <>
      <style href="slide-button" precedence="default">
        {css}
      </style>
      <button
        {...props}
        ref={root}
        type="button"
        data-state={state}
        aria-busy={state === "pending" || undefined}
        aria-disabled={!ready || undefined}
        onClick={handleClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => {
          onPointerUp?.(event);
          endDrag(event, false);
        }}
        onPointerCancel={(event) => {
          onPointerCancel?.(event);
          endDrag(event, true);
        }}
        className={cn(
          "slide-button relative inline-flex shrink-0 touch-pan-y items-center justify-center rounded-full bg-(--track) font-medium whitespace-nowrap text-(--label) outline-none select-none [&_svg]:shrink-0",
          "[--label:var(--secondary-foreground)] [--on-tone:#ffffff] [--tone:#1f5fd6] [--track:var(--secondary)]",
          "shadow-[inset_0_1px_3px_rgb(0_0_0/0.16),inset_0_0_0_1px_color-mix(in_oklab,var(--foreground)_8%,transparent)]",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "disabled:pointer-events-none disabled:opacity-50",
          padding,
          sizes[size],
          className,
        )}
      >
        {label}
        <span
          aria-hidden="true"
          className={cn(
            "slide-button__paint absolute inset-0 flex items-center justify-center bg-(--tone) text-(--on-tone)",
            padding,
          )}
        >
          {label}
        </span>
        <span
          aria-hidden="true"
          className="slide-button__path pointer-events-none absolute inset-y-(--inset) start-(--inset) w-[calc(100%-var(--inset)*2-var(--ball))]"
        >
          <span
            ref={ball}
            className={cn(
              "pointer-events-auto absolute inset-y-0 start-0 w-(--ball) overflow-hidden rounded-full bg-(--tone) shadow-[0_2px_5px_rgb(0_0_0/0.35)]",
              ready && "cursor-grab active:cursor-grabbing",
            )}
          >
            <span className={cn(spot, "[--side:0rad]")}>{arrow}</span>
            <span className={cn(spot, "[--side:3.14159rad]")}>
              {state === "done" ? <Icon path="m5 12.5 4.5 4.5L19 7.5" /> : arrow}
            </span>
            <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_35%_22%,rgb(255_255_255/0.55),transparent_32%),radial-gradient(circle_at_42%_35%,transparent_52%,rgb(0_0_0/0.38))]" />
          </span>
        </span>
      </button>
      <span role="status" className="sr-only">
        {state === "idle" ? "" : labels[state]}
      </span>
    </>
  );
}
