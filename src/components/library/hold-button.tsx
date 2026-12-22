"use client";

import { useEffect, useId, useRef, useState, type ComponentProps } from "react";

import { cn } from "@/lib/utils";

export type HoldButtonProps = Omit<ComponentProps<"button">, "onClick" | "type" | "ref"> & {
  onConfirm: () => Promise<unknown> | void;
  duration?: number;
  cracks?: number;
  force?: number;
  resetDelay?: number;
  once?: boolean;
  hint?: string;
  doneMessage?: string;
};

type Point = [number, number];
type Segment = { a: Point; b: Point; start: number };
type Shard = { outline: Point[]; center: Point };
type Web = { press: Point; segments: Segment[]; shards: Shard[] };

const HEAL = 450;
const GRAVITY = 1900;
const LIFE = 1.3;
const FADE = 0.4;
const COPIED_STYLES = [
  "align-items",
  "background-color",
  "background-image",
  "border",
  "border-radius",
  "color",
  "display",
  "font-family",
  "font-size",
  "font-style",
  "font-weight",
  "gap",
  "justify-content",
  "letter-spacing",
  "line-height",
  "padding",
  "text-align",
  "text-shadow",
  "text-transform",
  "white-space",
];

function clip(outline: Point[], width: number, height: number) {
  const sides: [number, number, number][] = [
    [1, 0, 0],
    [-1, 0, width],
    [0, 1, 0],
    [0, -1, height],
  ];
  let points = outline;
  for (const [nx, ny, limit] of sides) {
    const next: Point[] = [];
    points.forEach((a, index) => {
      const b = points[(index + 1) % points.length];
      const da = a[0] * nx + a[1] * ny + limit;
      const db = b[0] * nx + b[1] * ny + limit;
      if (da >= 0) next.push(a);
      if (da >= 0 !== db >= 0) {
        const t = da / (da - db);
        next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    });
    points = next;
  }
  return points;
}

function areaOf(points: Point[]) {
  const sum = points.reduce((total, a, index) => {
    const b = points[(index + 1) % points.length];
    return total + a[0] * b[1] - b[0] * a[1];
  }, 0);
  return Math.abs(sum / 2);
}

function buildWeb(press: Point, width: number, height: number, count: number): Web {
  const reach = Math.hypot(Math.max(press[0], width - press[0]), Math.max(press[1], height - press[1]));
  const rings = [0, 6];
  while (rings[rings.length - 1] * 0.6 < reach) rings.push(rings[rings.length - 1] * 1.5 + 3);

  const total = Math.max(5, Math.round(count));
  const turn = Math.random() * Math.PI * 2;
  const rays = Array.from({ length: total }, (_, ray) => {
    const angle = turn + ((ray + (Math.random() - 0.5) * 0.6) / total) * Math.PI * 2;
    return rings.map((radius): Point => {
      const bend = angle + (Math.random() - 0.5) * 0.22;
      const distance = radius * (0.85 + Math.random() * 0.3);
      return [press[0] + Math.cos(bend) * distance, press[1] + Math.sin(bend) * distance];
    });
  });

  const segments: Segment[] = [];
  const shards: Shard[] = [];
  const last = rings.length - 1;
  rays.forEach((ray, index) => {
    const next = rays[(index + 1) % total];
    for (let ring = 0; ring < last; ring += 1) {
      const start = (ring / last) * 0.78;
      segments.push({ a: ray[ring], b: ray[ring + 1], start: start + Math.random() * 0.06 });
      if (ring > 0) segments.push({ a: ray[ring], b: next[ring], start: start + 0.04 + Math.random() * 0.04 });

      const outline = clip([ray[ring], ray[ring + 1], next[ring + 1], next[ring]], width, height);
      if (outline.length < 3 || areaOf(outline) < 2) continue;
      shards.push({
        outline,
        center: [
          outline.reduce((sum, point) => sum + point[0], 0) / outline.length,
          outline.reduce((sum, point) => sum + point[1], 0) / outline.length,
        ],
      });
    }
  });
  return { press, segments, shards };
}

function drawCracks(canvas: HTMLCanvasElement, web: Web | null, progress: number, width: number, height: number) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const pixelWidth = Math.round(width * ratio);
  const pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  if (!web || progress <= 0) return;

  const [x, y] = web.press;
  const frost = context.createRadialGradient(x, y, 0, x, y, 4 + 14 * progress);
  frost.addColorStop(0, `rgb(255 255 255 / ${0.7 * Math.min(1, progress * 3)})`);
  frost.addColorStop(1, "rgb(255 255 255 / 0)");
  context.fillStyle = frost;
  context.fillRect(0, 0, width, height);

  context.lineCap = "round";
  for (const [color, line, shift] of [
    ["rgb(0 0 0 / 0.45)", 1.3, 0],
    ["rgb(255 255 255 / 0.85)", 0.6, -0.4],
  ] as const) {
    context.strokeStyle = color;
    context.lineWidth = line;
    context.beginPath();
    for (const { a, b, start } of web.segments) {
      const grown = Math.min(1, (progress - start) / 0.14);
      if (grown <= 0) continue;
      context.moveTo(a[0] + shift, a[1] + shift);
      context.lineTo(a[0] + (b[0] - a[0]) * grown + shift, a[1] + (b[1] - a[1]) * grown + shift);
    }
    context.stroke();
  }
}

function copyFace(button: HTMLButtonElement, width: number, height: number) {
  const face = document.createElement("div");
  const computed = getComputedStyle(button);
  face.className = button.className;
  for (const name of COPIED_STYLES) face.style.setProperty(name, computed.getPropertyValue(name));
  Object.assign(face.style, {
    position: "absolute",
    inset: "0 auto auto 0",
    width: `${width}px`,
    height: `${height}px`,
    minWidth: "0",
    maxWidth: "none",
    margin: "0",
    boxSizing: "border-box",
    boxShadow: "none",
    outline: "none",
    opacity: "1",
    scale: "none",
    translate: "none",
    transition: "none",
  });
  for (const child of button.childNodes) face.append(child.cloneNode(true));
  face.querySelector("[data-cracks]")?.remove();
  face.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
  return face;
}

function shatter(button: HTMLButtonElement, web: Web, force: number) {
  const rect = button.getBoundingClientRect();
  const width = button.offsetWidth;
  const height = button.offsetHeight;
  const face = copyFace(button, width, height);
  const radius = getComputedStyle(button).borderRadius;
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  Object.assign(layer.style, {
    position: "fixed",
    inset: "auto",
    left: `${rect.left + (rect.width - width) / 2}px`,
    top: `${rect.top + (rect.height - height) / 2}px`,
    width: `${width}px`,
    height: `${height}px`,
    margin: "0",
    padding: "0",
    border: "0",
    background: "none",
    overflow: "visible",
    pointerEvents: "none",
    perspective: "700px",
    zIndex: "2147483647",
  });

  const pieces = web.shards.map(({ outline, center }) => {
    const element = document.createElement("div");
    const points = outline.map(([x, y]) => `${x.toFixed(2)}px ${y.toFixed(2)}px`).join(", ");
    Object.assign(element.style, {
      position: "absolute",
      inset: "0",
      clipPath: `polygon(${points})`,
      transformOrigin: `${center[0]}px ${center[1]}px`,
      willChange: "transform, opacity",
    });
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    Object.assign(svg.style, { position: "absolute", inset: "0", overflow: "hidden", borderRadius: radius });
    const glass = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    glass.setAttribute("points", outline.map((point) => point.join(",")).join(" "));
    glass.setAttribute("stroke", "rgb(255 255 255 / 0.6)");
    svg.append(glass);
    element.append(face.cloneNode(true), svg);
    layer.append(element);

    const dx = center[0] - web.press[0];
    const dy = center[1] - web.press[1];
    const distance = Math.hypot(dx, dy) || 1;
    const near = 1 - Math.min(1, distance / 120);
    const speed = (120 + 320 * Math.random()) * (0.6 + 0.9 * near) * force;
    const tilt = Math.random() * Math.PI * 2;
    return {
      element,
      glass,
      vx: (dx / distance) * speed,
      vy: (dy / distance) * speed - (200 + 160 * Math.random()) * force,
      vz: (60 + 260 * Math.random()) * force,
      axis: [Math.cos(tilt), Math.sin(tilt)],
      flip: (Math.random() > 0.5 ? 1 : -1) * (4 + 8 * Math.random()),
      spin: (Math.random() - 0.5) * 10,
      fadeAt: LIFE - FADE - Math.random() * 0.3,
    };
  });

  function place(time: number) {
    const drag = (1 - Math.exp(-1.2 * time)) / 1.2;
    for (const piece of pieces) {
      const flip = piece.flip * drag;
      const x = piece.vx * drag;
      const y = piece.vy * drag + (GRAVITY * time * time) / 2;
      const z = piece.vz * drag;
      piece.element.style.transform =
        `translate3d(${x}px, ${y}px, ${z}px) rotate3d(${piece.axis[0]}, ${piece.axis[1]}, 0, ${flip}rad) rotateZ(${piece.spin * drag}rad)`;
      piece.element.style.opacity = String(Math.max(0, Math.min(1, 1 - (time - piece.fadeAt) / FADE)));
      const light = Math.sin(flip) * 0.35;
      piece.glass.setAttribute("fill", light > 0 ? `rgb(255 255 255 / ${light})` : `rgb(0 0 0 / ${-light})`);
    }
  }

  place(0);
  document.body.append(layer);
  if ("showPopover" in layer) {
    layer.popover = "manual";
    layer.showPopover();
  }

  const began = performance.now();
  function fall(now: number) {
    const time = Math.max(0, now - began) / 1000;
    if (time >= LIFE) {
      layer.remove();
      return;
    }
    place(time);
    requestAnimationFrame(fall);
  }
  requestAnimationFrame(fall);
}

export function HoldButton({
  onConfirm,
  duration = 1200,
  cracks = 10,
  force = 1,
  resetDelay = 1000,
  once = false,
  hint = "Press and hold to confirm",
  doneMessage = "Done",
  className,
  children,
  ...props
}: HoldButtonProps) {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const settings = useRef({ onConfirm, duration, cracks, force, resetDelay, once, hint, doneMessage });
  const [status, setStatus] = useState("");

  useEffect(() => {
    settings.current = { onConfirm, duration, cracks, force, resetDelay, once, hint, doneMessage };
  });

  useEffect(() => {
    const button = buttonRef.current;
    const canvas = canvasRef.current;
    if (!button || !canvas) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let web: Web | null = null;
    let width = 0;
    let height = 0;
    let progress = 0;
    let holding = false;
    let away = false;
    let armedUntil = 0;
    let frame = 0;
    let last = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let disposed = false;

    function clear() {
      cancelAnimationFrame(frame);
      frame = 0;
      progress = 0;
      holding = false;
      web = null;
      button!.style.translate = "";
      delete button!.dataset.holding;
      drawCracks(canvas!, null, 0, width, height);
    }

    function comeBack() {
      if (disposed) return;
      away = false;
      delete button!.dataset.away;
      button!.removeAttribute("aria-disabled");
      setStatus("");
    }

    async function confirm() {
      const { onConfirm: run, force: power, resetDelay: delay, once: single, doneMessage: message } = settings.current;
      if (!motion.matches) {
        measure();
        shatter(button!, web ?? newWeb([width / 2, height / 2]), power);
      }
      away = true;
      armedUntil = 0;
      clear();
      button!.dataset.away = "";
      button!.setAttribute("aria-disabled", "true");
      navigator.vibrate?.(30);

      try {
        await run();
      } catch (error) {
        comeBack();
        throw error;
      }
      if (disposed) return;
      setStatus(message);
      if (!single) timer = setTimeout(comeBack, delay);
    }

    function measure() {
      width = button!.offsetWidth;
      height = button!.offsetHeight;
      Object.assign(canvas!.style, {
        left: `${-button!.clientLeft}px`,
        top: `${-button!.clientTop}px`,
        width: `${width}px`,
        height: `${height}px`,
      });
    }

    function newWeb(point: Point) {
      return buildWeb(point, width, height, settings.current.cracks);
    }

    function tick(now: number) {
      const elapsed = Math.min(50, now - last);
      last = now;
      if (button!.disabled) holding = false;
      progress = holding
        ? Math.min(1, progress + elapsed / Math.max(1, settings.current.duration))
        : Math.max(0, progress - elapsed / HEAL);

      if (progress >= 1) {
        void confirm();
        return;
      }
      if (!holding && progress === 0) {
        clear();
        return;
      }
      drawCracks(canvas!, web, progress, width, height);
      const shake = motion.matches ? 0 : progress ** 3 * 1.2;
      button!.style.translate = `${Math.sin(now * 0.071) * shake}px ${Math.cos(now * 0.063) * shake * 0.6}px`;
      frame = requestAnimationFrame(tick);
    }

    function press(point?: Point) {
      if (away || holding || button!.disabled) return;
      measure();
      if (!web || progress < 0.05) {
        web = newWeb(point ?? [width * (0.25 + Math.random() * 0.5), height * (0.3 + Math.random() * 0.4)]);
      }
      holding = true;
      button!.dataset.holding = "";
      setStatus("");
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }

    function release() {
      if (!holding) return;
      holding = false;
      delete button!.dataset.holding;
      setStatus(settings.current.hint);
    }

    function onPointerDown(event: PointerEvent) {
      if (event.button !== 0 || !event.isPrimary) return;
      const rect = button!.getBoundingClientRect();
      button!.setPointerCapture(event.pointerId);
      press([event.clientX - rect.left, event.clientY - rect.top]);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") release();
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      if (!event.repeat) press();
    }

    function onKeyUp(event: KeyboardEvent) {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      release();
    }

    function onClick(event: MouseEvent) {
      if (event.detail !== 0 || away || holding) return;
      if (performance.now() < armedUntil) {
        void confirm();
        return;
      }
      armedUntil = performance.now() + 5000;
      setStatus("Activate again to confirm");
    }

    function onContextMenu(event: Event) {
      if (holding) event.preventDefault();
    }

    button.addEventListener("pointerdown", onPointerDown);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
    button.addEventListener("keydown", onKeyDown);
    button.addEventListener("keyup", onKeyUp);
    button.addEventListener("blur", release);
    button.addEventListener("click", onClick);
    button.addEventListener("contextmenu", onContextMenu);

    return () => {
      disposed = true;
      clearTimeout(timer);
      clear();
      delete button.dataset.away;
      button.removeAttribute("aria-disabled");
      button.removeEventListener("pointerdown", onPointerDown);
      button.removeEventListener("pointerup", release);
      button.removeEventListener("pointercancel", release);
      button.removeEventListener("lostpointercapture", release);
      button.removeEventListener("keydown", onKeyDown);
      button.removeEventListener("keyup", onKeyUp);
      button.removeEventListener("blur", release);
      button.removeEventListener("click", onClick);
      button.removeEventListener("contextmenu", onContextMenu);
    };
  }, []);

  return (
    <>
      <button
        aria-describedby={`${id}-hint`}
        {...props}
        ref={buttonRef}
        type="button"
        className={cn(
          "relative inline-flex h-11 shrink-0 cursor-pointer touch-none items-center justify-center gap-2 rounded-lg bg-destructive px-5 text-sm font-medium whitespace-nowrap text-white shadow-sm outline-none select-none [-webkit-touch-callout:none]",
          "transition-[opacity,scale,background-color] duration-200 ease-out hover:bg-destructive/90 dark:bg-destructive/60 dark:hover:bg-destructive/70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "data-holding:scale-[0.98] data-away:pointer-events-none data-away:scale-95 data-away:opacity-0 data-away:transition-none motion-reduce:scale-100",
          "disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
          className,
        )}
      >
        {children}
        <canvas
          ref={canvasRef}
          data-cracks=""
          aria-hidden="true"
          className="pointer-events-none absolute max-w-none rounded-[inherit]"
        />
      </button>
      <span id={`${id}-hint`} hidden>
        {hint}
      </span>
      <span role="status" className="sr-only">
        {status}
      </span>
    </>
  );
}
