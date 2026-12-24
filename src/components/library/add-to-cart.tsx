"use client";

import { useEffect, useRef, useState, type ComponentProps, type RefObject } from "react";

import { cn } from "@/lib/utils";

const MAX_FLIGHTS = 4;
const ADDED_FOR = 1600;

export type AddToCartProps = Omit<ComponentProps<"button">, "onClick" | "type"> & {
  image: RefObject<HTMLImageElement | null>;
  cart: RefObject<HTMLElement | null>;
  onAdd: () => void;
  onLand?: () => void;
  duration?: number;
  addedLabel?: string;
};

export function AddToCart({
  image,
  cart,
  onAdd,
  onLand,
  duration = 700,
  addedLabel = "Added",
  className,
  children = "Add to cart",
  ...props
}: AddToCartProps) {
  const flights = useRef(new Set<() => void>());
  const land = useRef(onLand);
  const [added, setAdded] = useState(0);

  useEffect(() => {
    land.current = onLand;
  });

  useEffect(() => {
    const running = flights.current;
    return () => running.forEach((stop) => stop());
  }, []);

  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(0), ADDED_FOR);
    return () => clearTimeout(timer);
  }, [added]);

  function add() {
    onAdd();
    setAdded((value) => value + 1);

    const picture = image.current;
    const target = cart.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!picture?.naturalWidth || !target || reduced || flights.current.size >= MAX_FLIGHTS) {
      land.current?.();
      return;
    }

    const stop = fly(picture, target, duration, () => {
      flights.current.delete(stop);
      target.animate({ scale: ["1", "1.14", "1"] }, { duration: 260, easing: "ease-out" });
      land.current?.();
    });
    flights.current.add(stop);
  }

  return (
    <button
      {...props}
      type="button"
      onClick={add}
      className={cn(
        "inline-grid h-11 cursor-pointer place-items-center rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground outline-none select-none",
        "transition-[scale,background-color] duration-150 hover:bg-primary/90 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
    >
      <span
        className={cn(
          "col-start-1 row-start-1 transition-[opacity,translate] duration-200 motion-reduce:transition-none",
          added > 0 && "-translate-y-1 opacity-0",
        )}
      >
        {children}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "col-start-1 row-start-1 inline-flex items-center gap-2 transition-[opacity,translate] duration-200 motion-reduce:transition-none",
          added === 0 && "translate-y-1 opacity-0",
        )}
      >
        <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-current stroke-2">
          <path d="M3 8.5l3.2 3.2L13 5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {addedLabel}
      </span>
      <span role="status" className="sr-only">
        {added > 0 ? addedLabel : ""}
      </span>
    </button>
  );
}

export type CartButtonProps = ComponentProps<"button"> & {
  count: number;
  label?: (count: number) => string;
};

export function CartButton({
  count,
  label = (value) => `Cart, ${value} ${value === 1 ? "item" : "items"}`,
  className,
  ...props
}: CartButtonProps) {
  return (
    <button
      type="button"
      aria-label={label(count)}
      {...props}
      className={cn(
        "relative grid size-11 cursor-pointer place-items-center rounded-full border border-border bg-background text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-none stroke-current stroke-[1.75]">
        <path d="M5 8h14l-1 12H6zM8.5 10.5V7a3.5 3.5 0 017 0v3.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {count > 0 ? (
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] leading-none font-semibold text-primary-foreground tabular-nums"
        >
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </button>
  );
}

function cornerOf(element: HTMLElement, { width, height }: DOMRect) {
  const radius = getComputedStyle(element).borderTopLeftRadius;
  const size = parseFloat(radius) || 0;
  const shortest = Math.min(width, height);
  return Math.min(radius.endsWith("%") ? (size / 100) * shortest : size, shortest / 2);
}

function fly(picture: HTMLImageElement, target: HTMLElement, duration: number, onDone: () => void) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100vw",
    height: "100vh",
    zIndex: "60",
    pointerEvents: "none",
  });
  document.body.append(canvas);

  const radius = parseFloat(getComputedStyle(picture).borderTopLeftRadius) || 0;
  let from = picture.getBoundingClientRect();
  let to = target.getBoundingClientRect();
  let progress = 0;
  let last = 0;
  let raf = requestAnimationFrame(tick);

  function tick(now: number) {
    progress = Math.min(1, progress + (last ? Math.min(now - last, 34) : 0) / Math.max(duration, 1));
    last = now;
    if (picture.isConnected) from = picture.getBoundingClientRect();
    if (target.isConnected) to = target.getBoundingClientRect();
    if (progress === 1) {
      canvas.remove();
      onDone();
      return;
    }

    const size = Math.min(to.width, to.height) * 0.5;
    const { ctx, ratio } = fitCanvas(canvas, canvas.clientWidth, canvas.clientHeight);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, canvas.height);
    ctx.roundRect(to.x * ratio, to.y * ratio, to.width * ratio, to.height * ratio, cornerOf(target, to) * ratio);
    ctx.clip("evenodd");
    drawBend(
      ctx,
      picture,
      from,
      { x: to.x + (to.width - size) / 2, y: to.y + (to.height - size) / 2, width: size, height: size },
      progress,
      mix(radius, 4, smooth(0, 1, progress)),
      ratio,
    );
    ctx.restore();
    raf = requestAnimationFrame(tick);
  }

  return () => {
    cancelAnimationFrame(raf);
    canvas.remove();
  };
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
