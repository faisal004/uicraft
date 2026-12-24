"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

type SliderProps = {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  /** Id of the element that names the slider. */
  labelledBy: string;
  /** What screen readers say for the value, such as "450ms". */
  valueText?: string;
  className?: string;
};

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function Slider({ value, min, max, step, onChange, labelledBy, valueText, className = "" }: SliderProps) {
  const railRef = useRef<HTMLSpanElement>(null);
  const thumbRef = useRef<HTMLSpanElement>(null);
  const grab = useRef<{ pointer: number; offset: number } | null>(null);
  // While dragging, the thumb follows the pointer exactly and the value snaps to steps behind it.
  const [drag, setDrag] = useState<number | null>(null);
  // The thumb glides when the track is pressed and when it is let go, but never lags behind a drag.
  const [glide, setGlide] = useState(false);

  const position = drag ?? (value - min) / (max - min);

  const commit = (next: number) => {
    const snapped = clamp(Number((min + Math.round((next - min) / step) * step).toFixed(6)), min, max);
    if (snapped !== value) onChange(snapped);
  };

  const follow = (clientX: number, offset: number) => {
    const rail = railRef.current!.getBoundingClientRect();
    const next = clamp((clientX - offset - rail.left) / rail.width, 0, 1);
    setDrag(next);
    commit(min + next * (max - min));
  };

  const press = (event: PointerEvent<HTMLDivElement>) => {
    if (grab.current || event.button !== 0) return;
    const thumb = thumbRef.current!.getBoundingClientRect();
    const onThumb = event.clientX >= thumb.left && event.clientX <= thumb.right;
    // Hold the thumb where it was grabbed; a press on the track brings its center to the pointer.
    const offset = onThumb ? event.clientX - thumb.left : thumb.width / 2;
    grab.current = { pointer: event.pointerId, offset };
    event.currentTarget.setPointerCapture(event.pointerId);
    setGlide(!onThumb);
    follow(event.clientX, offset);
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (grab.current?.pointer !== event.pointerId) return;
    if (event.movementX !== 0) setGlide(false);
    follow(event.clientX, grab.current.offset);
  };

  const release = (event: PointerEvent<HTMLDivElement>) => {
    if (grab.current?.pointer !== event.pointerId) return;
    grab.current = null;
    setGlide(true);
    setDrag(null);
  };

  const type = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const page = Math.max(step, Math.round((max - min) / step / 5) * step);
    const next = {
      ArrowRight: value + step,
      ArrowUp: value + step,
      ArrowLeft: value - step,
      ArrowDown: value - step,
      PageUp: value + page,
      PageDown: value - page,
      Home: min,
      End: max,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setGlide(false);
    commit(next);
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-labelledby={labelledBy}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      onPointerDown={press}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onKeyDown={type}
      className={`group/slider flex h-9 cursor-pointer touch-pan-y items-center outline-none select-none ${className}`}
    >
      <span className="relative block h-6 w-full overflow-hidden rounded-full bg-zinc-200/70 shadow-[inset_0_1px_2px_rgb(0_0_0/0.1)] group-focus-visible/slider:outline-2 group-focus-visible/slider:outline-offset-2 group-focus-visible/slider:outline-[color:var(--craft-accent,#2f59df)] dark:bg-zinc-800 dark:shadow-[inset_0_1px_2px_rgb(0_0_0/0.5)]">
        {/* The rail is as long as the thumb can travel, so moving the carrier by 100% of itself reaches the end. */}
        <span ref={railRef} className="absolute inset-y-0.5 right-8.5 left-0.5">
          <span
            className={`absolute inset-0 block ${
              glide ? "transition-[translate] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none" : ""
            }`}
            style={{ translate: `${position * 100}%` }}
          >
            <span className="absolute -inset-y-0.5 -left-[100vw] w-[calc(100vw+2.125rem)] rounded-r-full bg-[color:var(--craft-accent,#2f59df)] shadow-[inset_0_1px_2px_rgb(0_0_0/0.2)]" />
            <span
              ref={thumbRef}
              className="absolute inset-y-0 left-0 flex w-8 cursor-grab items-center justify-center gap-0.5 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.3)] group-active/slider:cursor-grabbing"
            >
              <span className="h-2 w-px rounded-full bg-black/25" />
              <span className="h-2 w-px rounded-full bg-black/25" />
            </span>
          </span>
        </span>
      </span>
    </div>
  );
}
