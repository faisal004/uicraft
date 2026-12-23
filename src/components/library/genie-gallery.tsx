"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

import { cn } from "@/lib/utils";

const WAIT_FOR = 0.35;
const THUMB_RADIUS = 10;

export type GenieGalleryImage = { src: string; alt: string };

export type GenieGalleryProps = {
  images: GenieGalleryImage[];
  label: string;
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  thumbs?: "bottom" | "left";
  duration?: number;
  className?: string;
};

export function GenieGallery({
  images,
  label,
  index,
  defaultIndex = 0,
  onIndexChange,
  thumbs = "bottom",
  duration = 640,
  className,
}: GenieGalleryProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const large = useRef<(HTMLImageElement | null)[]>([]);
  const small = useRef<(HTMLImageElement | null)[]>([]);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const values = useRef<number[]>([]);
  const speed = useRef(duration);
  const [ownIndex, setOwnIndex] = useState(defaultIndex);
  const current = clamp(index ?? ownIndex, 0, Math.max(images.length - 1, 0));
  const [initial] = useState(current);
  const count = images.length;

  useEffect(() => {
    speed.current = duration;
  });

  useLayoutEffect(() => {
    const canvas = canvasRef.current!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const state = values.current;
    state.length = count;
    for (let item = 0; item < count; item++) state[item] ??= item === current ? 0 : 1;

    let raf = 0;
    let last = 0;

    function paint() {
      const root = rootRef.current!.getBoundingClientRect();
      const stage = stageRef.current!.getBoundingClientRect();
      const { ctx, ratio } = fitCanvas(canvas, root.width, root.height);
      const radius = parseFloat(getComputedStyle(stageRef.current!).borderTopLeftRadius) || 0;
      const order = state.map((_, item) => item).sort((a, b) => Number(a === current) - Number(b === current));

      for (const item of order) {
        const value = state[item];
        const picture = large.current[item];
        const slot = buttons.current[item]?.getBoundingClientRect();
        if (picture) picture.style.opacity = value === 0 ? "1" : "0";
        const thumb = small.current[item];
        if (thumb) thumb.style.opacity = value === 1 ? "1" : "0";
        if (value === 0 || value === 1 || !picture || !slot) continue;
        drawBend(
          ctx,
          picture,
          { x: stage.x - root.x, y: stage.y - root.y, width: stage.width, height: stage.height },
          { x: slot.x - root.x, y: slot.y - root.y, width: slot.width, height: slot.height },
          value,
          mix(radius, THUMB_RADIUS, smooth(0, 1, value)),
          ratio,
        );
      }
    }

    function tick(now: number) {
      const step = (last ? Math.min(now - last, 34) : 0) / Math.max(speed.current, 1);
      last = now;
      const clear = state.every((value, item) => item === current || value > WAIT_FOR);
      let moving = false;

      for (let item = 0; item < count; item++) {
        const goal = item === current ? 0 : 1;
        if (state[item] === goal) continue;
        moving = true;
        if (reduced || !large.current[item]?.naturalWidth) state[item] = goal;
        else if (goal === 1) state[item] = Math.min(1, state[item] + step);
        else if (clear) state[item] = Math.max(0, state[item] - step);
      }

      paint();
      if (moving) raf = requestAnimationFrame(tick);
    }

    paint();
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [current, count, thumbs]);

  function choose(next: number) {
    if (next === current) return;
    if (index === undefined) setOwnIndex(next);
    onIndexChange?.(next);
  }

  function handleKeyDown(event: KeyboardEvent) {
    const steps: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    const step = steps[event.key];
    if (!step || count === 0) return;
    event.preventDefault();
    const next = (current + step + count) % count;
    buttons.current[next]?.focus();
    choose(next);
  }

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={label}
      className={cn("relative flex w-full min-w-0 gap-3", thumbs === "left" ? "flex-row-reverse" : "flex-col", className)}
    >
      <div ref={stageRef} className="relative aspect-[3/2] min-w-0 flex-1 overflow-hidden rounded-2xl bg-muted">
        {images.map((image, item) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={image.src}
            ref={(element) => {
              large.current[item] = element;
            }}
            src={image.src}
            alt={image.alt}
            aria-hidden={item !== current}
            draggable={false}
            className={cn("absolute inset-0 size-full object-cover", item !== initial && "opacity-0")}
          />
        ))}
      </div>

      <div
        onKeyDown={handleKeyDown}
        className={cn("flex justify-center gap-2", thumbs === "left" && "w-14 shrink-0 flex-col justify-start sm:w-16")}
      >
        {images.map((image, item) => (
          <button
            key={image.src}
            ref={(element) => {
              buttons.current[item] = element;
            }}
            type="button"
            aria-label={`Show ${image.alt}`}
            aria-current={item === current}
            onClick={() => choose(item)}
            className={cn(
              "relative aspect-square w-full max-w-14 min-w-0 cursor-pointer rounded-[10px] bg-muted ring-1 ring-border outline-none ring-inset sm:max-w-16",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={(element) => {
                small.current[item] = element;
              }}
              src={image.src}
              alt=""
              draggable={false}
              className={cn("size-full rounded-[inherit] object-cover", item === initial && "opacity-0")}
            />
          </button>
        ))}
      </div>

      <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />
      <span role="status" className="sr-only">
        {images[current]?.alt}
      </span>
    </div>
  );
}

const ROW = 2;

type Box = { x: number; y: number; width: number; height: number };

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function mix(from: number, to: number, amount: number) {
  return from + (to - from) * amount;
}

function smooth(from: number, to: number, value: number) {
  if (from === to) return value < from ? 0 : 1;
  const amount = clamp((value - from) / (to - from), 0, 1);
  return amount * amount * (3 - 2 * amount);
}

function drawBend(
  ctx: CanvasRenderingContext2D,
  picture: HTMLImageElement,
  from: Box,
  to: Box,
  value: number,
  radius: number,
  ratio: number,
) {
  const { naturalWidth: pictureWidth, naturalHeight: pictureHeight } = picture;
  if (!pictureWidth || !pictureHeight || !from.width || !from.height) return;

  const gapX = Math.max(from.x - to.x - to.width, to.x - from.x - from.width);
  const gapY = Math.max(from.y - to.y - to.height, to.y - from.y - from.height);
  const sideways = gapX > 0 && gapX > gapY;

  const aspect = mix(from.width / from.height, to.width / Math.max(to.height, 1), smooth(0.4, 1, value));
  const cropWidth = Math.min(pictureWidth, pictureHeight * aspect);
  const cropHeight = Math.min(pictureHeight, pictureWidth / aspect);
  const cropX = (pictureWidth - cropWidth) / 2;
  const cropY = (pictureHeight - cropHeight) / 2;

  const start = sideways ? from.x : from.y;
  const length = sideways ? from.width : from.height;
  const side = sideways ? from.y : from.x;
  const across = sideways ? from.height : from.width;
  const goalStart = sideways ? to.x : to.y;
  const goalLength = Math.max(sideways ? to.width : to.height, 1);
  const goalSide = sideways ? to.y : to.x;
  const goalAcross = Math.max(sideways ? to.height : to.width, 1);

  const center = goalStart + goalLength / 2;
  const mouth = clamp(center, start, start + length);
  const reach = Math.max(mouth - start, start + length - mouth, 1);
  const bend = smooth(0, 0.4, value);
  const slide = smooth(0.15, 1, value);
  const count = clamp(Math.round(length / 3), 24, 240);

  const edges = Array.from({ length: count + 1 }, (_, index) => {
    const part = index / count;
    const row = start + part * length;
    const before = row <= center;
    const far = before ? start : start + length;
    const near = before ? goalStart : goalStart + goalLength;
    const delay = (Math.abs(row - mouth) / reach) * 0.6;
    const position = mix(row, goalStart + part * goalLength, smooth(0, 1, slide * 1.6 - delay));
    const reached = before
      ? smooth(far, Math.max(near, far), position)
      : smooth(-far, Math.max(-near, -far), -position);
    const pinched = 1 - smooth(0, length * 0.35, Math.abs(mouth - far));
    const neck = mix(pinched, 1, reached) * bend;
    return { position, side: mix(side, goalSide, neck), across: mix(across, goalAcross, neck) };
  });

  const first = edges[0].position;
  const last = edges[count].position;
  const corner = Math.min(radius, (last - first) / 2);
  const outline = edges.map((edge) => {
    const end = Math.max(Math.min(edge.position - first, last - edge.position), 0);
    const round = Math.min(corner, edge.across / 2);
    const inset = end < round ? round - Math.sqrt(round * round - (round - end) ** 2) : 0;
    return { position: edge.position * ratio, low: (edge.side + inset) * ratio, high: (edge.side + edge.across - inset) * ratio };
  });

  ctx.save();
  ctx.beginPath();
  for (const { position, low } of outline) {
    if (sideways) ctx.lineTo(position, low);
    else ctx.lineTo(low, position);
  }
  for (const { position, high } of outline.reverse()) {
    if (sideways) ctx.lineTo(position, high);
    else ctx.lineTo(high, position);
  }
  ctx.closePath();
  ctx.clip();
  ctx.imageSmoothingQuality = "medium";

  const limit = sideways ? ctx.canvas.width : ctx.canvas.height;
  const bottom = Math.min(Math.ceil(last * ratio), limit);
  let index = 0;

  for (let row = Math.max(Math.floor(first * ratio), 0); row < bottom; row += ROW) {
    const locate = (pixel: number) => {
      const position = clamp(pixel / ratio, first, last);
      while (index < count - 1 && edges[index + 1].position < position) index++;
      const a = edges[index];
      const b = edges[index + 1];
      const amount = clamp((position - a.position) / Math.max(b.position - a.position, 0.0001), 0, 1);
      return { part: (index + amount) / count, side: mix(a.side, b.side, amount), across: mix(a.across, b.across, amount) };
    };
    const a = locate(row);
    const b = locate(row + ROW);
    const part = Math.min(a.part, 0.999);
    const depth = Math.max(b.part - part, 0.001);
    const low = Math.min(a.side, b.side) * ratio - 1;
    const size = Math.max(a.side + a.across, b.side + b.across) * ratio + 1 - low;

    if (sideways) {
      ctx.drawImage(picture, cropX + part * cropWidth, cropY, depth * cropWidth, cropHeight, row, low, ROW, size);
    } else {
      ctx.drawImage(picture, cropX, cropY + part * cropHeight, cropWidth, depth * cropHeight, low, row, size, ROW);
    }
  }
  ctx.restore();
}

function fitCanvas(canvas: HTMLCanvasElement, width: number, height: number) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const nextWidth = Math.round(width * ratio);
  const nextHeight = Math.round(height * ratio);
  if (canvas.width !== nextWidth) canvas.width = nextWidth;
  if (canvas.height !== nextHeight) canvas.height = nextHeight;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, nextWidth, nextHeight);
  return { ctx, ratio };
}
