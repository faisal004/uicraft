"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/utils";

const LEAVE_BELOW = 0.3;
const RETURN_ABOVE = 0.5;
const RADIUS = 16;

export type GeniePlayerProps = Omit<ComponentProps<"video">, "ref" | "controls" | "className" | "width" | "height"> & {
  src: string;
  label: string;
  corner?: "left" | "right";
  miniWidth?: number;
  margin?: number;
  duration?: number;
  onDockedChange?: (docked: boolean) => void;
  className?: string;
};

export function GeniePlayer({
  label,
  corner = "right",
  miniWidth = 280,
  margin = 16,
  duration = 620,
  onDockedChange,
  autoPlay,
  onPlay,
  onPause,
  className,
  ...video
}: GeniePlayerProps) {
  const spaceRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progress = useRef(0);
  const skip = useRef(false);
  const isDocked = useRef(false);
  const latest = useRef({ duration, onDockedChange });
  const [docked, setDocked] = useState(false);
  const [flying, setFlying] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    latest.current = { duration, onDockedChange };
  });

  useEffect(() => {
    if (!autoPlay || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    videoRef.current?.play().catch(() => undefined);
  }, [autoPlay]);

  useEffect(() => {
    const space = spaceRef.current!;

    function move(next: boolean) {
      if (next === isDocked.current) return;
      isDocked.current = next;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      skip.current = reduced || !videoRef.current?.videoWidth;
      setFlying(!skip.current);
      setDocked(next);
      latest.current.onDockedChange?.(next);
    }

    function check() {
      const box = space.getBoundingClientRect();
      const seen = Math.max(0, Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0));
      const share = box.height ? seen / box.height : 1;
      const passed = box.top < 0;
      if (passed && share < LEAVE_BELOW && !videoRef.current?.paused) move(true);
      else if (!passed || share > RETURN_ABOVE) move(false);
    }

    const player = videoRef.current!;
    window.addEventListener("scroll", check, { passive: true, capture: true });
    window.addEventListener("resize", check);
    player.addEventListener("play", check);
    return () => {
      window.removeEventListener("scroll", check, { capture: true });
      window.removeEventListener("resize", check);
      player.removeEventListener("play", check);
    };
  }, []);

  useLayoutEffect(() => {
    const goal = docked ? 1 : 0;
    const canvas = canvasRef.current;
    if (!flying || skip.current || !canvas) {
      progress.current = goal;
      return;
    }

    const still = document.createElement("canvas");
    let raf = 0;
    let last = 0;

    function draw() {
      const player = videoRef.current!;
      const space = spaceRef.current!.getBoundingClientRect();
      const width = document.documentElement.clientWidth;
      const height = window.innerHeight;
      const miniHeight = (space.height / Math.max(space.width, 1)) * miniWidth;
      const { ctx, ratio } = fitCanvas(canvas!, width, height);
      const scale = Math.min(1, (space.width * ratio) / Math.max(player.videoWidth, 1));
      const stillWidth = Math.round(player.videoWidth * scale);
      const stillHeight = Math.round(player.videoHeight * scale);
      if (still.width !== stillWidth) still.width = stillWidth;
      if (still.height !== stillHeight) still.height = stillHeight;
      still.getContext("2d")!.drawImage(player, 0, 0, stillWidth, stillHeight);
      drawBend(
        ctx,
        still,
        { x: space.left, y: space.top, width: space.width, height: space.height },
        {
          x: corner === "right" ? width - margin - miniWidth : margin,
          y: height - margin - miniHeight,
          width: miniWidth,
          height: miniHeight,
        },
        progress.current,
        RADIUS,
        ratio,
      );
    }

    function tick(now: number) {
      const step = last ? Math.min(now - last, 34) : 0;
      last = now;
      const moved = progress.current + ((goal ? 1 : -1) * step) / Math.max(latest.current.duration, 1);
      progress.current = clamp(moved, 0, 1);
      draw();
      if (progress.current === goal) setFlying(false);
      else raf = requestAnimationFrame(tick);
    }

    draw();
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [docked, flying, corner, margin, miniWidth]);

  function toggle() {
    const player = videoRef.current!;
    if (player.paused) player.play().catch(() => undefined);
    else player.pause();
  }

  function dismiss() {
    const player = videoRef.current!;
    player.pause();
    isDocked.current = false;
    skip.current = true;
    setFlying(false);
    setDocked(false);
    onDockedChange?.(false);
    player.focus({ preventScroll: true });
  }

  function goBack() {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    spaceRef.current?.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
    videoRef.current?.focus({ preventScroll: true });
  }

  return (
    <div
      ref={spaceRef}
      className={cn("relative aspect-video w-full rounded-2xl bg-muted", className)}
    >
      <div
        role="group"
        aria-label={label}
        style={
          docked
            ? { width: miniWidth, bottom: margin, [corner]: margin, aspectRatio: "inherit" }
            : undefined
        }
        className={cn(
          "group overflow-hidden rounded-2xl bg-black",
          docked ? "fixed z-50 shadow-xl" : "absolute inset-0",
          flying && "pointer-events-none opacity-0",
        )}
      >
        <video
          {...video}
          ref={videoRef}
          tabIndex={docked ? -1 : 0}
          playsInline
          controls={!docked}
          aria-label={label}
          onPlay={(event) => {
            setPlaying(true);
            onPlay?.(event);
          }}
          onPause={(event) => {
            setPlaying(false);
            onPause?.(event);
          }}
          className="size-full object-cover outline-none"
        />
        {docked ? (
          <>
            <button
              type="button"
              aria-label={`Back to ${label}`}
              onClick={goBack}
              className="absolute inset-0 cursor-pointer rounded-[inherit] outline-none focus-visible:ring-3 focus-visible:ring-white focus-visible:ring-inset"
            />
            <div className="absolute top-2 right-2 flex gap-1.5">
              <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={toggle} className={miniButton}>
                <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5 fill-current">
                  {playing ? <path d="M4 3h3v10H4zM9 3h3v10H9z" /> : <path d="M5 2.8v10.4L13 8z" />}
                </svg>
              </button>
              <button
                type="button"
                aria-label="Close mini player"
                onClick={dismiss}
                className={miniButton}
              >
                <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5 stroke-current stroke-2">
                  <path d="M4 4l8 8m0-8l-8 8" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          </>
        ) : null}
      </div>
      {flying
        ? createPortal(
            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className="pointer-events-none fixed top-0 left-0 z-50 h-dvh w-full"
            />,
            document.body,
          )
        : null}
    </div>
  );
}

const miniButton =
  "grid size-8 cursor-pointer place-items-center rounded-full bg-black/60 text-white outline-none hover:bg-black/80 focus-visible:ring-2 focus-visible:ring-white";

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
  picture: HTMLCanvasElement,
  from: Box,
  to: Box,
  value: number,
  radius: number,
  ratio: number,
) {
  const { width: pictureWidth, height: pictureHeight } = picture;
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
