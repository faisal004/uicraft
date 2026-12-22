"use client";

import Link from "next/link";
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import cardSizes from "@/lib/canvas-cards.json";
import { version as clipsVersion } from "@/lib/clips-version.json";
import { cn } from "@/lib/utils";

export type CanvasCraft = {
  slug: string;
  title: string;
  href: string;
  concept: string;
};

const COLUMN_WIDTHS = [cardSizes.width, cardSizes.width, cardSizes.screenWidth, cardSizes.width, cardSizes.width];
const SCREEN_COLUMN = 2;
const GAP = 28;
const COLUMN_SHIFTS = [0, 150, 40, 210, 100];
const ROTATION = 7;
const DRAG_THRESHOLD = 5;
const SMOOTHING = 14;
const GLIDE = 10;
const QUANTUM = 120;
const KEEP_MARGIN = 480;
const PATTERN_WIDTH = COLUMN_WIDTHS.reduce((sum, width) => sum + width + GAP, 0);
const COLUMN_LEFTS = COLUMN_WIDTHS.map((_, index) =>
  COLUMN_WIDTHS.slice(0, index).reduce((sum, width) => sum + width + GAP, 0),
);

const SCREENS: Record<string, number> = cardSizes.screens;
const CARDS: Record<string, number> = cardSizes.cards;
const LIGHT_ONLY = new Set(cardSizes.lightOnly);
const CLIPS_URL = (process.env.NEXT_PUBLIC_CLIPS_URL ?? "").replace(/\/+$/, "");
const BROWSE_ZOOM = 0.74;
const MAX_ZOOM = 1.25;
/** How far the camera pulls back between two crafts, relative to its closest zoom. */
const PULL_BACK = 0.48;
const HOLD = 2600;
const TRAVEL = 2600;
const RESUME_AFTER = 2200;
const REMEMBER = 10;

type Item = { craft: CanvasCraft; height: number };
type Camera = { x: number; y: number; zoom: number };
type View = { left: number; top: number; right: number; bottom: number };

const smooth = (value: number) => {
  const t = Math.min(1, Math.max(0, value));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const mod = (value: number, size: number) => ((value % size) + size) % size;


function columnLeft(column: number) {
  return Math.floor(column / COLUMN_WIDTHS.length) * PATTERN_WIDTH + COLUMN_LEFTS[mod(column, COLUMN_WIDTHS.length)];
}

function viewFor(x: number, y: number, width: number, height: number): View {
  return {
    left: Math.floor(-x / QUANTUM) * QUANTUM - KEEP_MARGIN,
    top: Math.floor(-y / QUANTUM) * QUANTUM - KEEP_MARGIN,
    right: Math.ceil((width - x) / QUANTUM) * QUANTUM + KEEP_MARGIN,
    bottom: Math.ceil((height - y) / QUANTUM) * QUANTUM + KEEP_MARGIN,
  };
}

const sameView = (a: View, b: View) =>
  a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom;

type Placed = { key: string; x: number; y: number; width: number; item: Item };

function layout(lists: { items: Item[]; screens: Item[] }, view: View): Placed[] {
  const placed: Placed[] = [];
  const approx = PATTERN_WIDTH / COLUMN_WIDTHS.length;
  for (let column = Math.floor(view.left / approx) - 2; column <= Math.ceil(view.right / approx) + 1; column++) {
    const x = columnLeft(column);
    const width = COLUMN_WIDTHS[mod(column, COLUMN_WIDTHS.length)];
    if (x + width < view.left || x > view.right) continue;
    const items = mod(column, COLUMN_WIDTHS.length) === SCREEN_COLUMN && lists.screens.length ? lists.screens : lists.items;
    const count = items.length;
    const cycle = items.reduce((sum, item) => sum + item.height + GAP, 0);
    const start = mod(Math.floor(column / (items === lists.screens ? COLUMN_WIDTHS.length : 1)) * ROTATION, count);
    const shift = COLUMN_SHIFTS[mod(column, COLUMN_SHIFTS.length)] + mod(Math.floor(column / COLUMN_WIDTHS.length), 3) * 70;
    const offsets: number[] = [];
    let running = 0;
    for (let index = 0; index < count; index++) {
      offsets.push(running);
      running += items[mod(start + index, count)].height + GAP;
    }
    const firstCycle = Math.floor((view.top - shift) / cycle) - 1;
    const lastCycle = Math.floor((view.bottom - shift) / cycle) + 1;
    for (let round = firstCycle; round <= lastCycle; round++) {
      for (let index = 0; index < count; index++) {
        const item = items[mod(start + index, count)];
        const y = shift + round * cycle + offsets[index];
        if (y + item.height < view.top || y > view.bottom) continue;
        placed.push({ key: `${column}:${round}:${index}`, x, y, width, item });
      }
    }
  }
  return placed;
}

/** Every experiment on an endless canvas. A camera tours it, resting on one craft at a time, until someone takes over. */
export function CraftCanvas({ crafts, className }: { crafts: CanvasCraft[]; className?: string }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const offset = useRef({ x: 0, y: 0 });
  const target = useRef({ x: 0, y: 0 });
  const size = useRef({ width: 1440, height: 900 });
  const zoom = useRef(BROWSE_ZOOM);
  const zoomTarget = useRef(BROWSE_ZOOM);
  const browsing = useRef(true);
  const dragged = useRef(false);
  const [view, setView] = useState<View>(() => viewFor(0, 0, 1440, 900));
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [moved, setMoved] = useState(false);
  const [spotlight, setSpotlight] = useState<string | null>(null);
  const hovered = useRef(false);
  const focused = useRef(false);
  const pressed = useRef(false);
  const lastTouch = useRef(-Infinity);
  const [lists] = useState(() => {
    const items: Item[] = crafts
      .filter((craft) => !(craft.slug in SCREENS))
      .map((craft) => ({
        craft,
        height: CARDS[craft.slug] ?? cardSizes.defaultHeight,
      }));
    const screens: Item[] = crafts
      .filter((craft) => craft.slug in SCREENS)
      .map((craft) => ({ craft, height: SCREENS[craft.slug] }));
    return { items, screens };
  });

  const apply = useCallback(() => {
    const { x, y } = offset.current;
    const layer = layerRef.current;
    const z = zoom.current;
    if (layer) layer.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${z})`;
    const next = viewFor(x / z, y / z, size.current.width / z, size.current.height / z);
    setView((current) => (sameView(current, next) ? current : next));
  }, []);

  /** Hands the canvas to the visitor: the tour stops and every craft comes back to full strength. */
  const takeOver = useCallback((settle = true) => {
    lastTouch.current = performance.now();
    if (browsing.current) return;
    browsing.current = true;
    target.current = { ...offset.current };
    zoomTarget.current = settle ? Math.max(zoom.current, BROWSE_ZOOM) : zoom.current;
    setSpotlight(null);
  }, []);

  const panBy = useCallback(
    (dx: number, dy: number) => {
      takeOver();
      target.current.x += dx;
      target.current.y += dy;
      setMoved(true);
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        offset.current = { ...target.current };
        apply();
      }
    },
    [apply, takeOver],
  );

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const measure = () => {
      size.current = { width: viewport.clientWidth, height: viewport.clientHeight };
      apply();
    };
    offset.current = { x: GAP * 2, y: -40 };
    target.current = { ...offset.current };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [apply]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const onWheel = (event: WheelEvent) => {
      // Stacked layouts scroll as a page, so the wheel belongs to the page there.
      if (document.documentElement.scrollHeight > window.innerHeight + 1) return;
      event.preventDefault();
      const scale = event.deltaMode === 1 ? 16 : 1;

      const dx = event.shiftKey && event.deltaX === 0 ? event.deltaY : event.deltaX;
      const dy = event.shiftKey && event.deltaX === 0 ? 0 : event.deltaY;
      panBy(-dx * scale, -dy * scale);
    };
    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", onWheel);
  }, [panBy]);

  useEffect(() => {
    const viewport = viewportRef.current;
    const layer = layerRef.current;
    if (!viewport || !layer) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const recent: string[] = [];
    let trip: { from: Camera; to: Camera; key: string; lit: boolean } | null = null;
    let elapsed = 0;
    let request = 0;
    let last = 0;

    const focus = () => {
      const { width, height } = size.current;
      const stacked = width >= window.innerWidth;
      return { x: width * (stacked ? 0.5 : 0.54), y: height / 2, room: stacked ? 0.76 : 0.6 };
    };

    const depart = () => {
      const { width, height } = size.current;
      const at = focus();
      const from = {
        x: (at.x - offset.current.x) / zoom.current,
        y: (at.y - offset.current.y) / zoom.current,
        zoom: zoom.current,
      };
      const cells = layout(lists, { left: from.x - 1100, right: from.x + 1100, top: from.y - 1000, bottom: from.y + 1000 })
        .map((cell) => {
          const x = cell.x + cell.width / 2;
          const y = cell.y + cell.item.height / 2;
          return { cell, x, y, distance: Math.hypot(x - from.x, y - from.y) };
        })
        .filter(({ cell }) => !recent.includes(cell.item.craft.slug));
      if (!cells.length) return;
      const reachable = cells.filter(({ distance }) => distance > 380 && distance < 1000);
      const next = recent.length && reachable.length
        ? reachable[Math.floor(Math.random() * reachable.length)]
        : cells.reduce((best, item) => (item.distance < best.distance ? item : best));
      recent.push(next.cell.item.craft.slug);
      if (recent.length > REMEMBER) recent.shift();
      const fit = Math.min(MAX_ZOOM, (width * at.room) / next.cell.width, (height * 0.72) / next.cell.item.height);
      trip = { from, to: { x: next.x, y: next.y, zoom: fit }, key: next.cell.key, lit: false };
      elapsed = 0;
      browsing.current = false;
      layer.style.willChange = "transform";
    };

    const tour = (dt: number) => {
      if (!trip) return;
      elapsed += dt * 1000;
      const { from, to } = trip;
      const t = Math.min(1, elapsed / TRAVEL);
      const along = smooth((t - 0.12) / 0.76);
      const near = Math.log(from.zoom) + (Math.log(to.zoom) - Math.log(from.zoom)) * smooth(t);
      const far = Math.log(Math.min(from.zoom, to.zoom) * PULL_BACK);
      const back = Math.sin(Math.PI * t) ** 2;
      const at = focus();
      zoom.current = Math.exp(near + (far - near) * back);
      offset.current = {
        x: at.x - (from.x + (to.x - from.x) * along) * zoom.current,
        y: at.y - (from.y + (to.y - from.y) * along) * zoom.current,
      };
      if (!trip.lit && t > 0.5) {
        trip.lit = true;
        setSpotlight(trip.key);
      }
      apply();
      if (t === 1) layer.style.willChange = "";
    };

    const browse = (dt: number) => {
      const ease = 1 - Math.exp(-SMOOTHING * dt);
      const grown = zoom.current + (zoomTarget.current - zoom.current) * (1 - Math.exp(-5 * dt));
      const dx = target.current.x - offset.current.x;
      const dy = target.current.y - offset.current.y;
      if (Math.abs(dx) < 0.1 && Math.abs(dy) < 0.1 && Math.abs(zoomTarget.current - zoom.current) < 0.001) return;
      const ratio = grown / zoom.current;
      const cx = size.current.width / 2;
      const cy = size.current.height / 2;
      zoom.current = grown;
      target.current = { x: cx + (target.current.x - cx) * ratio, y: cy + (target.current.y - cy) * ratio };
      offset.current = {
        x: cx + (offset.current.x - cx) * ratio + dx * ratio * ease,
        y: cy + (offset.current.y - cy) * ratio + dy * ratio * ease,
      };
      apply();
    };

    const step = (now: number) => {
      const dt = Math.min(64, now - last) / 1000;
      last = now;
      const waiting = pressed.current || still.matches;
      const held = waiting || hovered.current || focused.current;
      if (browsing.current) {
        browse(dt);
        if (!held && now - lastTouch.current > RESUME_AFTER) depart();
      } else if (elapsed < TRAVEL) {
        if (!waiting) tour(dt);
      } else if (!held) {
        elapsed += dt * 1000;
        if (elapsed > TRAVEL + HOLD) depart();
      }
      request = requestAnimationFrame(step);
    };

    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(request);
      if (!entry?.isIntersecting) return;
      last = performance.now();
      request = requestAnimationFrame(step);
    });
    observer.observe(viewport);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(request);
    };
  }, [apply, lists]);

  useEffect(() => {
    const read = () => setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const viewport = event.currentTarget;
    const pointerId = event.pointerId;
    const start = { x: event.clientX, y: event.clientY };
    let last = { ...start, t: performance.now() };
    let velocity = { x: 0, y: 0 };
    let panning = false;
    dragged.current = false;
    pressed.current = true;
    target.current = { ...offset.current };

    const onMove = (move: PointerEvent) => {
      if (move.pointerId !== pointerId) return;
      if (!panning) {
        if (Math.hypot(move.clientX - start.x, move.clientY - start.y) < DRAG_THRESHOLD) return;
        panning = true;
        dragged.current = true;
        viewport.setPointerCapture(pointerId);
        viewport.dataset.panning = "";
      }
      const now = performance.now();
      const dx = move.clientX - last.x;
      const dy = move.clientY - last.y;
      const dt = Math.max(1, now - last.t);
      velocity = {
        x: velocity.x * 0.6 + (dx / dt) * 16 * 0.4,
        y: velocity.y * 0.6 + (dy / dt) * 16 * 0.4,
      };
      last = { x: move.clientX, y: move.clientY, t: now };
      panBy(dx, dy);
    };

    const onUp = (up: PointerEvent) => {
      if (up.pointerId !== pointerId) return;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      delete viewport.dataset.panning;
      pressed.current = false;
      if (!panning || performance.now() - last.t > 90) return;
      panBy(velocity.x * GLIDE, velocity.y * GLIDE);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const onClickCapture = (event: React.MouseEvent) => {
    if (!dragged.current) return;
    event.preventDefault();
    event.stopPropagation();
    dragged.current = false;
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const step = event.shiftKey ? 640 : 200;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const move = moves[event.key];
    if (!move || event.target !== event.currentTarget) return;
    event.preventDefault();
    panBy(move[0], move[1]);
  };

  const onFocusCapture = (event: React.FocusEvent) => {
    if (!event.target.matches(":focus-visible")) return;
    focused.current = true;
    takeOver(false);
    const card = (event.target as HTMLElement).closest<HTMLElement>("[data-cell]");
    const viewport = viewportRef.current;
    if (!card || !viewport) return;
    viewport.scrollTo(0, 0);
    target.current = { ...offset.current };
    const cardBox = card.getBoundingClientRect();
    const box = viewport.getBoundingClientRect();
    const margin = GAP * 2;
    let dx = 0;
    let dy = 0;
    if (cardBox.left < box.left + margin) dx = box.left + margin - cardBox.left;
    else if (cardBox.right > box.right - margin) dx = box.right - margin - cardBox.right;
    if (cardBox.top < box.top + margin) dy = box.top + margin - cardBox.top;
    else if (cardBox.bottom > box.bottom - margin) dy = box.bottom - margin - cardBox.bottom;
    if (dx || dy) panBy(dx, dy);
  };

  const placed = layout(lists, view);

  return (
    <div className={cn(
        "relative overflow-hidden bg-linear-to-b from-(--craft-page) to-(--craft-muted-surface) to-50% lg:bg-linear-to-r",
        className,
      )}>
      <div
        ref={viewportRef}
        role="region"
        aria-label="Every experiment on an endless canvas. Drag, scroll, or use the arrow keys to look around."
        tabIndex={0}
        onPointerDownCapture={onPointerDown}
        onPointerEnter={(event) => {
          hovered.current = event.pointerType === "mouse";
        }}
        onPointerLeave={() => {
          hovered.current = false;
        }}
        onClickCapture={onClickCapture}
        onKeyDown={onKeyDown}
        onFocusCapture={onFocusCapture}
        onBlurCapture={() => {
          focused.current = false;
        }}
        className="absolute inset-0 cursor-grab max-lg:mask-t-from-75% lg:mask-l-from-62% touch-pan-y overflow-hidden select-none outline-none focus-visible:ring-3 focus-visible:ring-(--craft-accent) focus-visible:ring-inset data-panning:cursor-grabbing lg:touch-none"
      >
        <div ref={layerRef} className="absolute top-0 left-0 origin-top-left">
          {placed.map((cell) => (
            <CanvasCard
              key={cell.key}
              craft={cell.item.craft}
              x={cell.x}
              y={cell.y}
              width={cell.width}
              height={cell.item.height}
              theme={theme}
              state={spotlight === null ? "open" : spotlight === cell.key ? "lit" : "faded"}
            />
          ))}
          <div className={cn("transition-opacity duration-1000", spotlight !== null && "opacity-40")}>
            <CanvasGuides placed={placed} view={view} />
          </div>
        </div>
      </div>

      <p
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 h-8 items-center border border-foreground/10 bg-(--craft-page)/90 px-3 font-mono text-[10px] text-foreground/60 uppercase backdrop-blur-sm transition-opacity duration-500 ${moved ? "opacity-0" : "opacity-100"}`}
      >
        Drag to explore · click to open
      </p>
    </div>
  );
}

const GUIDE = "pointer-events-none absolute top-0 left-0 border-dashed border-foreground/35 dark:border-foreground/25";

const MERGE = 12;

function gapLines(placed: Placed[]) {
  const columns = new Map<number, { width: number; edges: number[] }>();
  for (const cell of placed) {
    const column = columns.get(cell.x) ?? { width: cell.width, edges: [] };
    column.edges.push(cell.y, cell.y + cell.item.height);
    columns.set(cell.x, column);
  }
  const sorted = [...columns].sort(([a], [b]) => a - b);
  const lines: { x: number; y: number }[] = [];
  for (let index = 1; index < sorted.length; index++) {
    const [leftX, left] = sorted[index - 1];
    const [rightX, right] = sorted[index];
    if (rightX - (leftX + left.width) !== GAP) continue;
    let last = -Infinity;
    for (const y of [...left.edges, ...right.edges].sort((a, b) => a - b)) {
      if (y - last < MERGE) continue;
      lines.push({ x: leftX + left.width, y });
      last = y;
    }
  }
  return { columns: sorted, lines };
}

const CanvasGuides = memo(function CanvasGuides({ placed, view }: { placed: Placed[]; view: View }) {
  const { columns, lines } = gapLines(placed);
  return (
    <div aria-hidden="true">
      {columns.map(([x, { width }]) => (
        <div
          key={`c${x}`}
          style={{ width, height: view.bottom - view.top, transform: `translate(${x}px, ${view.top}px)` }}
          className={`${GUIDE} border-x`}
        />
      ))}
      {placed.map((cell) => (
        <div
          key={`r${cell.key}`}
          style={{ width: cell.width, height: cell.item.height, transform: `translate(${cell.x}px, ${cell.y}px)` }}
          className={`${GUIDE} border-y`}
        />
      ))}
      {lines.map(({ x, y }) => (
        <div key={`j${x}:${y}`} style={{ width: GAP, transform: `translate(${x}px, ${y}px)` }} className={`${GUIDE} h-0 border-t`} />
      ))}
    </div>
  );
});

const CanvasCard = memo(function CanvasCard({
  craft,
  x,
  y,
  width,
  height,
  theme,
  state,
}: {
  craft: CanvasCraft;
  x: number;
  y: number;
  width: number;
  height: number;
  theme: "dark" | "light";
  state: "open" | "lit" | "faded";
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const clip = `${CLIPS_URL}/clips/${craft.slug}-${LIGHT_ONLY.has(craft.slug) ? "light" : theme}`;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const still = state === "faded" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting && !still) video.play().catch(() => {});
      else video.pause();
    });
    observer.observe(video);
    return () => observer.disconnect();
  }, [clip, state]);

  return (
    <div
      data-cell=""
      style={{ width, height, transform: `translate(${x}px, ${y}px)` }}
      className={cn(
        "absolute top-0 left-0 transition-opacity duration-1000 ease-out [contain:layout_style] focus-within:opacity-100",
        state === "faded" && "opacity-25 hover:opacity-100 hover:duration-200",
      )}
    >
      <Link
        href={craft.href}
        draggable={false}
        className="relative flex size-full flex-col overflow-hidden bg-(--craft-page) shadow-[0_1px_2px_rgb(0_0_0/0.04),0_6px_16px_-4px_rgb(0_0_0/0.08),0_24px_48px_-16px_rgb(0_0_0/0.14)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--craft-accent) dark:bg-[#141414] dark:shadow-[0_24px_48px_-16px_rgb(0_0_0/0.8)]"
      >
        <video
          key={clip}
          ref={videoRef}
          src={`${clip}.mp4?v=${clipsVersion}`}
          poster={`${clip}.jpg?v=${clipsVersion}`}
          muted
          loop
          playsInline
          preload="none"
          disablePictureInPicture
          aria-hidden="true"
          className="pointer-events-none min-h-0 w-full flex-1 bg-(--craft-muted-surface) object-cover"
        />
        <span className="flex h-10 shrink-0 items-center justify-between gap-3 border-t border-foreground/[0.07] px-4">
          <span className="truncate text-[13px] font-medium">{craft.title}</span>
          <span className="shrink-0 font-mono text-[10px] text-foreground/40 uppercase">{craft.concept}</span>
        </span>
      </Link>
    </div>
  );
});
