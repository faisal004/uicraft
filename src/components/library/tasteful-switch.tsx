"use client";

import { useRef } from "react";
import { Switch } from "@base-ui/react/switch";

import { cn } from "@/lib/utils";

const sizes = {
  sm: "[--height:18px] [--width:30px]",
  md: "[--height:24px] [--width:40px]",
  lg: "[--height:30px] [--width:52px]",
};

const dragThreshold = 3;

export type TastefulSwitchProps = Omit<Switch.Root.Props, "className"> & {
  size?: keyof typeof sizes;
  className?: string;
};

type SwitchPointerEvent = Parameters<NonNullable<Switch.Root.Props["onPointerDown"]>>[0];

type Drag = {
  pointerId: number;
  startX: number;
  from: number;
  position: number;
  travel: number;
  direction: number;
  moved: boolean;
};

function ignoreNextClick() {
  function ignore(event: Event) {
    event.preventDefault();
    event.stopPropagation();
  }
  window.addEventListener("click", ignore, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", ignore, true), 80);
}

export function TastefulSwitch({
  size = "md",
  className,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  ...props
}: TastefulSwitchProps) {
  const drag = useRef<Drag | null>(null);

  function endDrag(root: HTMLElement) {
    drag.current = null;
    delete root.dataset.dragging;
    root.style.removeProperty("--position");
  }

  function handlePointerDown(event: SwitchPointerEvent) {
    onPointerDown?.(event);
    const root = event.currentTarget;
    if (event.button !== 0 || !event.isPrimary) return;
    if (root.hasAttribute("data-disabled") || root.hasAttribute("data-readonly")) return;
    const from = root.hasAttribute("data-checked") ? 1 : 0;
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      from,
      position: from,
      travel: root.offsetWidth - root.offsetHeight,
      direction: getComputedStyle(root).direction === "rtl" ? -1 : 1,
      moved: false,
    };
  }

  function handlePointerMove(event: SwitchPointerEvent) {
    onPointerMove?.(event);
    const root = event.currentTarget;
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (event.buttons === 0) {
      endDrag(root);
      return;
    }
    const distance = (event.clientX - current.startX) * current.direction;
    if (!current.moved) {
      if (Math.abs(distance) < dragThreshold) return;
      current.moved = true;
      root.setPointerCapture(event.pointerId);
      root.dataset.dragging = "";
    }
    current.position = Math.min(1, Math.max(0, current.from + distance / current.travel));
    root.style.setProperty("--position", String(current.position));
  }

  function handlePointerUp(event: SwitchPointerEvent) {
    onPointerUp?.(event);
    const root = event.currentTarget;
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    endDrag(root);
    if (!current.moved) return;
    if (Math.round(current.position) !== current.from) root.click();
    ignoreNextClick();
  }

  function handlePointerCancel(event: SwitchPointerEvent) {
    onPointerCancel?.(event);
    if (drag.current?.pointerId === event.pointerId) endDrag(event.currentTarget);
  }

  return (
    <Switch.Root
      {...props}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      data-slot="switch"
      className={cn(
        "group/switch relative isolate inline-block h-(--height) w-(--width) shrink-0 cursor-pointer touch-pan-y rounded-full align-middle outline-none select-none",
        "[--knob:var(--primary-foreground)] [--position:0] [--stretch:0px] [--tone:var(--primary)] data-checked:[--position:1]",
        "not-data-disabled:not-data-readonly:active:[--stretch:calc(var(--height)*0.18)] data-dragging:[--stretch:calc(var(--height)*0.18)] motion-reduce:[--stretch:0px]!",
        "bg-foreground/15 shadow-[inset_0_1px_2px_rgb(0_0_0/0.12),inset_0_0_0_1px_rgb(0_0_0/0.04)] transition-[background-color] duration-200 hover:bg-foreground/20 contrast-more:bg-foreground/50 dark:bg-foreground/20 dark:shadow-[inset_0_1px_2px_rgb(0_0_0/0.4)] dark:hover:bg-foreground/25",
        "before:absolute before:inset-0 before:-z-10 before:rounded-full before:bg-(--tone) before:bg-linear-to-b before:from-black/10 before:to-white/10 before:opacity-(--position) before:shadow-[inset_0_1px_2px_rgb(0_0_0/0.24),inset_0_0_0_1px_rgb(0_0_0/0.08)] before:transition-opacity before:duration-200 before:ease-out data-dragging:before:duration-75",
        "after:absolute after:-inset-2",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background aria-invalid:ring-2 aria-invalid:ring-destructive aria-invalid:ring-offset-2 aria-invalid:ring-offset-background",
        "data-disabled:cursor-not-allowed data-disabled:opacity-50 data-readonly:cursor-default",
        "forced-colors:border forced-colors:border-[ButtonText]",
        sizes[size],
        className,
      )}
    >
      <Switch.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none absolute inset-y-0.5 start-[calc(2px+var(--position)*var(--room))] end-[calc(2px+(1-var(--position))*var(--room))] rounded-full [--room:calc(var(--width)-var(--height)-var(--stretch))]",
          "bg-[color-mix(in_oklab,white,var(--knob)_clamp(0%,(var(--position)-0.5)*10000%,100%))] bg-linear-to-b from-transparent to-black/5",
          "shadow-[0_0_0_0.5px_rgb(0_0_0/0.08),0_1px_1px_rgb(0_0_0/0.08),0_2px_5px_rgb(0_0_0/0.18)]",
          "ease-[cubic-bezier(0.23,1,0.32,1)] [transition-property:inset-inline-start,inset-inline-end,background-color]",
          "data-checked:[transition-duration:320ms,200ms,120ms] data-unchecked:[transition-duration:200ms,320ms,120ms]",
          "group-data-dragging/switch:[transition-duration:60ms]! motion-reduce:[transition-duration:0ms]!",
          "forced-colors:bg-[ButtonText]",
        )}
      />
    </Switch.Root>
  );
}
