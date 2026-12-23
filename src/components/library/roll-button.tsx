"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";

import { cn } from "@/lib/utils";

const sizes = {
  sm: "h-11 text-sm [--ball:34px] [--inset:5px] [&_svg]:size-3.5",
  md: "h-14 text-base [--ball:44px] [--inset:6px] [&_svg]:size-4",
  lg: "h-18 text-xl [--ball:56px] [--inset:8px] [&_svg]:size-5",
};

const maxTilt = 0.6;
const restingTurn = 4.18;

const css = `
@property --roll-open {
  syntax: "<number>";
  inherits: true;
  initial-value: 0;
}
.roll-button {
  --forward: 1;
  --roll-angle: calc(var(--roll-open) * var(--roll-turn, ${restingTurn}) * 1rad);
  --roll-left: calc((1 - var(--roll-open)) * (100% - var(--inset) * 2 - var(--ball)));
}
.roll-button:dir(rtl) { --forward: -1; }
.roll-button__label {
  translate: calc(var(--roll-open) * var(--forward) * (0.8em - var(--inset) - var(--ball)));
}
.roll-button__paint {
  clip-path: inset(
    var(--inset)
    calc(var(--inset) + var(--roll-left) * (1 + var(--forward)) / 2)
    var(--inset)
    calc(var(--inset) + var(--roll-left) * (1 - var(--forward)) / 2)
    round 999px
  );
}
.roll-button__path {
  translate: calc(var(--roll-open) * var(--forward) * 100%);
}
.roll-button__spot {
  --side: 0rad;
  --tilt: calc(var(--roll-tilt, 0) * 1rad);
  --facing: cos(var(--roll-angle) + var(--side));
  translate:
    calc(sin(var(--roll-angle) + var(--side)) * var(--forward) * var(--ball) / 2)
    calc(var(--facing) * sin(var(--tilt)) * var(--ball) / 2);
  scale: max(0, var(--facing)) cos(var(--tilt));
  opacity: clamp(0, var(--facing) * 20, 1);
}
.roll-button__spot--reveal {
  --side: calc(var(--roll-turn, ${restingTurn}) * -1rad);
}
.roll-button__spot--front { --side: calc(var(--roll-gap, ${restingTurn / 2}) * -1rad); }
.roll-button__spot--back { --side: calc((var(--roll-gap, ${restingTurn / 2}) + 3.14159) * -1rad); }
`;

function createRoller(root: HTMLElement) {
  let open = 0;
  let velocity = 0;
  let tilt = 0;
  let goal = 0;
  let tiltGoal = 0;
  let following = false;
  let last = 0;
  let frame = 0;

  function draw() {
    root.style.setProperty("--roll-open", open.toFixed(4));
    root.style.setProperty("--roll-tilt", tilt.toFixed(4));
  }

  function tick(now: number) {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    const stiffness = following ? 420 : 90;
    const damping = following ? 34 : 15;
    const steps = Math.max(1, Math.ceil(elapsed / 0.005));
    for (let step = 0; step < steps; step += 1) {
      velocity += ((goal - open) * stiffness - velocity * damping) * (elapsed / steps);
      open += velocity * (elapsed / steps);
      if (open < 0 || open > 1) {
        open = Math.min(1, Math.max(0, open));
        velocity *= -0.3;
      }
    }
    tilt += (tiltGoal - tilt) * (1 - Math.exp(-elapsed * 14));
    const settled =
      Math.abs(goal - open) < 0.0008 && Math.abs(velocity) < 0.01 && Math.abs(tiltGoal - tilt) < 0.002;
    if (settled) {
      open = goal;
      tilt = tiltGoal;
      velocity = 0;
      frame = 0;
    } else {
      frame = requestAnimationFrame(tick);
    }
    draw();
  }

  return {
    measure() {
      const travel = root.clientWidth - root.clientHeight;
      const radius = parseFloat(getComputedStyle(root).getPropertyValue("--ball")) / 2;
      const turn = Math.max(0, travel / radius);
      const whole = Math.floor(turn / (Math.PI * 2)) * Math.PI * 2;
      const rest = Math.min(4.18, Math.max(2.1, turn - whole));
      root.style.setProperty("--roll-turn", (whole + rest).toFixed(4));
      root.style.setProperty("--roll-gap", (rest / 2).toFixed(4));
    },
    roll(nextOpen: number, nextTilt: number, follow: boolean) {
      following = follow;
      goal = Math.min(1, Math.max(0, nextOpen));
      tiltGoal = nextTilt;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        cancelAnimationFrame(frame);
        frame = 0;
        open = follow ? 1 : goal;
        goal = open;
        tilt = 0;
        velocity = 0;
        draw();
        return;
      }
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}

export type RollButtonProps = useRender.ComponentProps<"button"> & {
  reveal: ReactNode;
  icon?: ReactNode;
  size?: keyof typeof sizes;
};

function Arrow() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="rtl:-scale-x-100"
    >
      <path d="M5 12h14m-6-6 6 6-6 6" />
    </svg>
  );
}

export function RollButton({
  reveal,
  icon,
  size = "md",
  className,
  children,
  render,
  ...props
}: RollButtonProps) {
  const root = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const roller = createRoller(element);
    const observer = new ResizeObserver(roller.measure);
    const controller = new AbortController();
    const options = { signal: controller.signal };

    function follow(event: PointerEvent) {
      if (!element) return;
      const bounds = element.getBoundingClientRect();
      const half = bounds.height / 2;
      const along = (event.clientX - bounds.left - half) / Math.max(1, bounds.width - bounds.height);
      const across = Math.min(1, Math.max(-1, (event.clientY - bounds.top - half) / half));
      const rtl = getComputedStyle(element).direction === "rtl";
      roller.roll(rtl ? 1 - along : along, across * maxTilt, true);
    }

    function rest() {
      roller.roll(element?.matches(":focus-visible") ? 1 : 0, 0, false);
    }

    function handleFocus() {
      if (!element?.matches(":hover")) rest();
    }

    observer.observe(element);
    element.addEventListener("pointerenter", follow, options);
    element.addEventListener("pointerdown", follow, options);
    element.addEventListener("pointermove", follow, options);
    element.addEventListener("pointerleave", rest, options);
    element.addEventListener("pointercancel", rest, options);
    element.addEventListener("focus", handleFocus, options);
    element.addEventListener("blur", handleFocus, options);
    return () => {
      controller.abort();
      observer.disconnect();
      roller.stop();
    };
  }, []);

  const padding = "ps-[calc(var(--inset)+var(--ball)+0.7em)] pe-[1.5em]";
  const spot =
    "roll-button__spot absolute inset-[17%] flex items-center justify-center rounded-full bg-white text-zinc-900";

  const content = (
    <>
      <style href="roll-button" precedence="default">
        {css}
      </style>
      <span className="roll-button__label">{children}</span>
      <span
        aria-hidden="true"
        className={cn(
          "roll-button__paint absolute inset-0 flex items-center justify-center bg-(--tone) text-(--on-tone)",
          padding,
        )}
      >
        <span className="roll-button__label">{children}</span>
      </span>
      <span
        aria-hidden="true"
        className="roll-button__path pointer-events-none absolute inset-y-(--inset) start-(--inset) w-[calc(100%-var(--inset)*2-var(--ball))]"
      >
        <span
          className="absolute inset-y-0 start-0 w-(--ball) overflow-hidden rounded-full bg-(--tone) shadow-[0_2px_5px_rgb(0_0_0/0.35)]"
        >
          <span className="roll-button__spot roll-button__spot--front absolute inset-[38%] rounded-full bg-white" />
          <span className="roll-button__spot roll-button__spot--back absolute inset-[38%] rounded-full bg-white" />
          <span className={spot}>{icon ?? <Arrow />}</span>
          <span className={cn(spot, "roll-button__spot--reveal")}>{reveal}</span>
          <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_35%_22%,rgb(255_255_255/0.55),transparent_32%),radial-gradient(circle_at_42%_35%,transparent_52%,rgb(0_0_0/0.38))]" />
        </span>
      </span>
    </>
  );

  return useRender({
    defaultTagName: "button",
    render,
    ref: root,
    props: mergeProps<"button">(
      {
        type: render ? undefined : "button",
        className: cn(
          "roll-button relative inline-flex shrink-0 touch-pan-y cursor-pointer items-center justify-center rounded-full bg-(--track) font-medium whitespace-nowrap text-(--label) no-underline outline-none select-none [&_svg]:shrink-0",
          "[--label:var(--secondary-foreground)] [--on-tone:#ffffff] [--tone:#d6293a] [--track:var(--secondary)]",
          "shadow-[inset_0_1px_3px_rgb(0_0_0/0.16),inset_0_0_0_1px_color-mix(in_oklab,var(--foreground)_8%,transparent)]",
          "transition-[scale] duration-200 ease-out active:scale-[0.98] motion-reduce:active:scale-100",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "disabled:pointer-events-none disabled:opacity-50",
          padding,
          sizes[size],
          className,
        ),
        children: content,
      },
      props,
    ),
  });
}
