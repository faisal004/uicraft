"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type DigitTunnelProps = {
  value: string;
  speed?: number;
  opening?: number;
  follow?: boolean;
  label?: string;
  children?: ReactNode;
  className?: string;
};

const SEGMENTS: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abged",
  "3": "abgcd",
  "4": "fgbc",
  "5": "afgcd",
  "6": "afgedc",
  "7": "abc",
  "8": "abcdefg",
  "9": "abcdfg",
  "-": "g",
  A: "abcefg",
  B: "cdefg",
  C: "adef",
  D: "bcdeg",
  E: "adefg",
  F: "aefg",
  G: "acdef",
  H: "bcefg",
  I: "ef",
  J: "bcde",
  L: "def",
  N: "ceg",
  O: "abcdef",
  P: "abefg",
  R: "eg",
  S: "afgcd",
  T: "defg",
  U: "bcdef",
  Y: "bcdfg",
};

const SPRITE = 128;
const UNLIT = 0.12;

function drawSegments(context: CanvasRenderingContext2D, segments: string) {
  const left = SPRITE / 2 - 27;
  const right = SPRITE / 2 + 27;
  const top = 16;
  const middle = SPRITE / 2;
  const bottom = SPRITE - 16;
  const lines: Record<string, [number, number, number, number]> = {
    a: [left, top, right, top],
    b: [right, top, right, middle],
    c: [right, middle, right, bottom],
    d: [left, bottom, right, bottom],
    e: [left, middle, left, bottom],
    f: [left, top, left, middle],
    g: [left, middle, right, middle],
  };
  for (const segment of segments) {
    const [x1, y1, x2, y2] = lines[segment];
    const across = y1 === y2;
    context.beginPath();
    for (const [along, side] of [
      [2.4, 0],
      [8.4, -6],
      [-8.4, -6],
      [-2.4, 0],
      [-8.4, 6],
      [8.4, 6],
    ]) {
      const x = across ? (along > 0 ? x1 : x2) + along : x1 + side;
      const y = across ? y1 + side : (along > 0 ? y1 : y2) + along;
      context.lineTo(x, y);
    }
    context.closePath();
    context.fill();
  }
}

function makeSprite(segments: string, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = SPRITE;
  canvas.height = SPRITE;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = color;
    drawSegments(context, segments);
  }
  return canvas;
}

function ringTiles(side: number) {
  const last = side - 1;
  const half = last / 2;
  return Array.from({ length: last }, (_, slot) => [
    { x: slot - half, y: -half, slot },
    { x: half, y: slot - half, slot },
    { x: slot + 1 - half, y: half, slot },
    { x: -half, y: slot + 1 - half, slot },
  ]).flat();
}

export function DigitTunnel({
  value,
  speed = 1,
  opening = 0,
  follow = true,
  label,
  children,
  className,
}: DigitTunnelProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const settings = useRef({ value, speed, opening, follow });
  const refresh = useRef<() => void>(() => undefined);

  useEffect(() => {
    settings.current = { value, speed, opening, follow };
    refresh.current();
  }, [value, speed, opening, follow, className]);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!root || !canvas || !context) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sprites = new Map<string, HTMLCanvasElement>();
    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
    let color = "";
    let width = 0;
    let height = 0;
    let travel = 0;
    let sweep = 0;
    let frame = 0;
    let last = 0;
    let visible = false;
    let tiles = ringTiles(7);

    const sprite = (segments: string) => {
      let image = sprites.get(segments);
      if (!image) {
        image = makeSprite(segments, color);
        sprites.set(segments, image);
      }
      return image;
    };

    const draw = () => {
      const text = settings.current.value.toUpperCase().slice(0, 12) || " ";
      const slots = text.length * Math.ceil(6 / text.length);
      const side = slots + 1;
      const ratio = side / (side - 2);
      if (tiles.length !== slots * 4) tiles = ringTiles(side);

      const short = Math.min(width, height);
      const hole = (Math.min(Math.max(settings.current.opening, 0), 0.9) * short) / 2;
      const smallest = Math.max(4, hole);
      const reach = Math.max(width, height) * 0.75;
      const phase = ((travel % 1) + 1) % 1;
      const rings = Math.ceil(Math.log((reach * 2) / smallest) / Math.log(ratio)) + 2;
      const unlit = sprite("abcdefg");

      context.clearRect(0, 0, width, height);
      for (let ring = 0; ring < rings; ring += 1) {
        const radius = smallest * ratio ** (ring + phase - 1);
        const size = (radius * 2) / side;
        const fade = Math.min(1, Math.max(0, (radius / smallest - 1) / (ratio - 1)));
        if (fade === 0) continue;
        const depth = 1 / (1 + (radius / short) * 4);
        const centerX = width / 2 + pointer.x * depth;
        const centerY = height / 2 + pointer.y * depth;
        for (const tile of tiles) {
          const x = centerX + tile.x * size;
          const y = centerY + tile.y * size;
          if (x < -size || y < -size || x > width + size || y > height + size) continue;
          const angle = Math.atan2(tile.y, tile.x);
          const distance = Math.log((Math.hypot(tile.x, tile.y) * size) / short);
          const wave = Math.cos(angle + distance * 2.4 - sweep) * 0.5 + 0.5;
          const left = x - size * 0.46;
          const top = y - size * 0.46;
          context.globalAlpha = UNLIT * fade;
          context.drawImage(unlit, left, top, size * 0.92, size * 0.92);
          const segments = SEGMENTS[text[tile.slot % text.length]];
          if (!segments) continue;
          context.globalAlpha = (0.2 + wave * 0.8) * fade;
          context.drawImage(sprite(segments), left, top, size * 0.92, size * 0.92);
        }
      }
      context.globalAlpha = 1;
    };

    const tick = (now: number) => {
      const elapsed = Math.min((now - last) / 1000, 0.1);
      last = now;
      travel += elapsed * 0.35 * settings.current.speed;
      sweep += elapsed * 1.4 * settings.current.speed;
      const ease = 1 - Math.exp(-elapsed * 5);
      pointer.x += ((settings.current.follow ? pointer.targetX : 0) - pointer.x) * ease;
      pointer.y += ((settings.current.follow ? pointer.targetY : 0) - pointer.y) * ease;
      draw();
      frame = requestAnimationFrame(tick);
    };

    const update = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      const nextColor = getComputedStyle(root).color;
      if (nextColor !== color) {
        color = nextColor;
        sprites.clear();
      }
      if (!visible || !width || !height) return;
      if (reducedMotion.matches) {
        pointer.x = 0;
        pointer.y = 0;
        draw();
        return;
      }
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const rect = root.getBoundingClientRect();
      pointer.targetX = (event.clientX - rect.left - rect.width / 2) * 0.35;
      pointer.targetY = (event.clientY - rect.top - rect.height / 2) * 0.35;
    };
    const onPointerLeave = () => {
      pointer.targetX = 0;
      pointer.targetY = 0;
    };

    const resizeObserver = new ResizeObserver(() => {
      const density = Math.min(window.devicePixelRatio || 1, 2);
      width = root.clientWidth;
      height = root.clientHeight;
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      context.setTransform(density, 0, 0, density, 0, 0);
      update();
    });
    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    const themeObserver = new MutationObserver(update);

    refresh.current = update;
    resizeObserver.observe(root);
    intersectionObserver.observe(root);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme"],
    });
    reducedMotion.addEventListener("change", update);
    root.addEventListener("pointermove", onPointerMove);
    root.addEventListener("pointerleave", onPointerLeave);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      themeObserver.disconnect();
      reducedMotion.removeEventListener("change", update);
      root.removeEventListener("pointermove", onPointerMove);
      root.removeEventListener("pointerleave", onPointerLeave);
      refresh.current = () => undefined;
    };
  }, []);

  return (
    <div
      ref={rootRef}
      data-slot="digit-tunnel"
      className={cn("relative isolate grid min-h-80 w-full place-items-center overflow-hidden", className)}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 size-full" />
      <span className="sr-only">{label ?? value}</span>
      {children ? <div className="relative">{children}</div> : null}
    </div>
  );
}
