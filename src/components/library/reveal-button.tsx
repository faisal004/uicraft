"use client";

import type { CSSProperties, ReactNode } from "react";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";

import { cn } from "@/lib/utils";

const sizes = {
  sm: "h-11 text-sm [--inset:6px] [--pill:56px] [&_svg]:size-4",
  md: "h-14 text-base [--inset:8px] [--pill:74px] [&_svg]:size-5",
  lg: "h-18 text-xl [--inset:11px] [--pill:94px] [&_svg]:size-6",
};

const dots = [-2, -1, 0, 1, 2].flatMap((row) => {
  const column = 2 - Math.abs(row);
  return [
    { row: row + 2, column },
    { row: row + 2, column: column + 1 },
  ];
});

export type RevealButtonProps = useRender.ComponentProps<"button"> & {
  reveal: ReactNode;
  icon?: ReactNode;
  size?: keyof typeof sizes;
};

function DotArrow() {
  return (
    <svg viewBox="0 0 20 24" fill="currentColor" className="overflow-visible rtl:-scale-x-100">
      {dots.map(({ row, column }) => (
        <circle
          key={`${row}-${column}`}
          cx={2.5 + column * 5}
          cy={2 + row * 5}
          r={1.9}
          className="translate-x-[calc(var(--open)*14px)] opacity-[calc(1-var(--open))] transition-[translate,opacity] duration-250 ease-out motion-reduce:translate-x-0 motion-reduce:delay-0!"
          style={{ transitionDelay: `${(3 - column) * 25}ms` } as CSSProperties}
        />
      ))}
    </svg>
  );
}

export function RevealButton({
  reveal,
  icon,
  size = "md",
  className,
  children,
  render,
  ...props
}: RevealButtonProps) {
  const content = (
    <>
      <span className="transition-opacity duration-300 ease-out motion-reduce:opacity-[calc(1-var(--open))]">
        {children}
      </span>
      <span
        aria-hidden="true"
        className="absolute inset-y-(--inset) start-(--inset) w-[calc(var(--pill)_+_(100%_-_var(--inset)_*_2_-_var(--pill))_*_var(--open))] overflow-hidden rounded-full bg-linear-to-r from-(--from) to-(--to) text-(--ink) shadow-[inset_0_1px_0_rgb(255_255_255/0.35)] transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none rtl:bg-linear-to-l"
      >
        <span className="absolute inset-0 flex items-center justify-center">
          {icon ? (
            <span className="translate-x-[calc(var(--open)*var(--forward)*14px)] opacity-[calc(1-var(--open))] transition-[translate,opacity] duration-250 ease-out motion-reduce:translate-x-0">
              {icon}
            </span>
          ) : (
            <DotArrow />
          )}
        </span>
        <span className="absolute inset-0 flex translate-x-[calc((var(--open)-1)*var(--forward)*14px)] scale-[calc(0.7+var(--open)*0.3)] items-center justify-center gap-2 opacity-(--open) transition-[translate,scale,opacity] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:translate-x-0 motion-reduce:scale-100">
          {reveal}
        </span>
      </span>
    </>
  );

  return useRender({
    defaultTagName: "button",
    render,
    props: mergeProps<"button">(
      {
        type: render ? undefined : "button",
        className: cn(
          "relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full bg-(--track) ps-[calc(var(--inset)+var(--pill)+1em)] pe-[1.75em] font-medium whitespace-nowrap text-(--label) no-underline outline-none select-none [&_svg]:shrink-0",
          "[--forward:1] [--from:#4bff63] [--ink:#0b1a0c] [--label:#ffffff] [--open:0] [--to:#a0ff3c] [--track:#111111] rtl:[--forward:-1]",
          "hover:[--open:1] focus-visible:[--open:1] active:[--open:1]",
          "shadow-[0_1px_2px_rgb(0_0_0/0.2),0_6px_16px_-6px_rgb(0_0_0/0.35),inset_0_1.5px_1px_rgb(255_255_255/0.4),inset_0_0_0_1px_rgb(255_255_255/0.1)]",
          "transition-[scale] duration-200 ease-out active:scale-[0.98] motion-reduce:active:scale-100",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "disabled:pointer-events-none disabled:opacity-50",
          sizes[size],
          className,
        ),
        children: content,
      },
      props,
    ),
  });
}
