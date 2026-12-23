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

const css = `
@property --roll-open {
  syntax: "<number>";
  inherits: true;
  initial-value: 0;
}
.roll-button {
  --forward: 1;
  --roll-angle: calc(var(--roll-open) * var(--roll-turn, 9.4248) * 1rad);
  --roll-left: calc((1 - var(--roll-open)) * (100% - var(--inset) * 2 - var(--ball)));
  transition: --roll-open 750ms cubic-bezier(0.3, 0.7, 0.15, 1), scale 200ms ease-out;
}
.roll-button:dir(rtl) { --forward: -1; }
.roll-button:focus-visible, .roll-button:active, .roll-button[data-open] { --roll-open: 1; }
@media (hover: hover) {
  .roll-button:hover { --roll-open: 1; }
}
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
  --facing: cos(var(--roll-angle) + var(--side));
  translate: calc(sin(var(--roll-angle) + var(--side)) * var(--forward) * var(--ball) / 2);
  scale: max(0, var(--facing)) 1;
  opacity: clamp(0, var(--facing) * 20, 1);
}
@media (prefers-reduced-motion: reduce) {
  .roll-button { transition: none; }
}
`;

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
  const ball = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const width = ball.current?.offsetWidth;
      if (!width) return;
      const halfTurns = (element.clientWidth - element.clientHeight) / ((width / 2) * Math.PI);
      const odd = Math.max(1, Math.round((halfTurns - 1) / 2) * 2 + 1);
      element.style.setProperty("--roll-turn", String(odd * Math.PI));
    });
    observer.observe(element);
    return () => observer.disconnect();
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
          ref={ball}
          className="absolute inset-y-0 start-0 w-(--ball) overflow-hidden rounded-full bg-(--tone) shadow-[0_2px_5px_rgb(0_0_0/0.35)]"
        >
          <span className={cn(spot, "[--side:0rad]")}>{icon ?? <Arrow />}</span>
          <span className={cn(spot, "[--side:3.14159rad]")}>{reveal}</span>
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
          "roll-button relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full bg-(--track) font-medium whitespace-nowrap text-(--label) no-underline outline-none select-none [&_svg]:shrink-0",
          "[--label:var(--secondary-foreground)] [--on-tone:#ffffff] [--tone:#d6293a] [--track:var(--secondary)]",
          "shadow-[inset_0_1px_3px_rgb(0_0_0/0.16),inset_0_0_0_1px_color-mix(in_oklab,var(--foreground)_8%,transparent)]",
          "active:scale-[0.98] motion-reduce:active:scale-100",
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
