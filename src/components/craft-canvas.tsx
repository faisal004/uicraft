"use client";

import Link from "next/link";
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import cardSizes from "@/lib/canvas-cards.json";
import { version as clipsVersion } from "@/lib/clips-version.json";
import { ThemeToggle } from "@/components/theme-toggle";
import { SidebarTrigger } from "@/components/ui/sidebar";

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
const TEXT_HEIGHT = 320;

type Item = { kind: "craft"; craft: CanvasCraft; height: number } | { kind: "text"; height: number };
type View = { left: number; top: number; right: number; bottom: number };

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

export function CraftCanvas({ crafts }: { crafts: CanvasCraft[] }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const offset = useRef({ x: 0, y: 0 });
  const target = useRef({ x: 0, y: 0 });
  const size = useRef({ width: 1440, height: 900 });
  const frame = useRef(0);
  const dragged = useRef(false);
  const movedRef = useRef(false);
  const [view, setView] = useState<View>(() => viewFor(0, 0, 1440, 900));
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [moved, setMoved] = useState(false);
  const [lists] = useState(() => {
    const items: Item[] = crafts
      .filter((craft) => !(craft.slug in SCREENS))
      .map((craft) => ({
        kind: "craft",
        craft,
        height: CARDS[craft.slug] ?? cardSizes.defaultHeight,
      }));
    items.splice(Math.min(3, items.length), 0, { kind: "text", height: TEXT_HEIGHT });
    const screens: Item[] = crafts
      .filter((craft) => craft.slug in SCREENS)
      .map((craft) => ({ kind: "craft", craft, height: SCREENS[craft.slug] }));
    return { items, screens };
  });

  const apply = useCallback(() => {
    const { x, y } = offset.current;
    const layer = layerRef.current;
    if (layer) layer.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    const next = viewFor(x, y, size.current.width, size.current.height);
    setView((current) => (sameView(current, next) ? current : next));
  }, []);

  const tick = useCallback(() => {
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(64, now - last) / 1000;
      last = now;
      const ease = 1 - Math.exp(-SMOOTHING * dt);
      const dx = target.current.x - offset.current.x;
      const dy = target.current.y - offset.current.y;
      if (Math.abs(dx) < 0.1 && Math.abs(dy) < 0.1) {
        offset.current = { ...target.current };
        apply();
        frame.current = 0;
        return;
      }
      offset.current = { x: offset.current.x + dx * ease, y: offset.current.y + dy * ease };
      apply();
      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, [apply]);

  const panBy = useCallback(
    (dx: number, dy: number) => {
      target.current.x += dx;
      target.current.y += dy;
      if (!movedRef.current) {
        movedRef.current = true;
        setMoved(true);
      }
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        offset.current = { ...target.current };
        apply();
        return;
      }
      if (!frame.current) tick();
    },
    [apply, tick],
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
    const read = () => setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
    },
    [],
  );

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const viewport = event.currentTarget;
    const pointerId = event.pointerId;
    const start = { x: event.clientX, y: event.clientY };
    let last = { ...start, t: performance.now() };
    let velocity = { x: 0, y: 0 };
    let panning = false;
    dragged.current = false;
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
    <div className="relative h-dvh overflow-hidden bg-(--craft-page) max-md:h-[calc(100dvh-3rem)]">
      <div
        ref={viewportRef}
        role="region"
        aria-label="Every experiment on an endless canvas. Drag, scroll, or use the arrow keys to look around."
        tabIndex={0}
        onPointerDownCapture={onPointerDown}
        onClickCapture={onClickCapture}
        onKeyDown={onKeyDown}
        onFocusCapture={onFocusCapture}
        className="absolute inset-0 cursor-grab touch-none overflow-hidden select-none outline-none data-panning:cursor-grabbing"
      >
        <div ref={layerRef} className="absolute top-0 left-0 will-change-transform">
          {placed.map((cell) =>
            cell.item.kind === "text" ? (
              <CanvasNote key={cell.key} x={cell.x} y={cell.y} width={cell.width} height={cell.item.height} count={crafts.length} />
            ) : (
              <CanvasCard
                key={cell.key}
                craft={cell.item.craft}
                x={cell.x}
                y={cell.y}
                width={cell.width}
                height={cell.item.height}
                theme={theme}
              />
            ),
          )}
          <CanvasGuides placed={placed} view={view} />
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-3 p-3 sm:p-4">
        <div className="pointer-events-auto flex items-center gap-1 border border-foreground/10 bg-(--craft-page)/90 p-1 backdrop-blur-sm max-md:hidden">
          <SidebarTrigger aria-label="Show experiments list" className="size-7 rounded-none" />
        </div>
        <div className="pointer-events-auto flex h-9 items-center gap-3 border border-foreground/10 bg-(--craft-page)/90 px-3 backdrop-blur-sm">
          <h1 className="font-heading text-sm">Playground</h1>
          <span className="font-mono text-[10px] tabular-nums text-foreground/45 uppercase">
            {String(crafts.length).padStart(2, "0")} experiments
          </span>
        </div>
        <div className="pointer-events-auto ml-auto border border-foreground/10 bg-(--craft-page)/90 p-1 backdrop-blur-sm max-md:hidden">
          <ThemeToggle className="size-7" />
        </div>
      </div>

      <p
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 border border-foreground/10 bg-(--craft-page)/90 px-3 py-1.5 font-mono text-[10px] text-foreground/55 uppercase backdrop-blur-sm transition-opacity duration-500 ${moved ? "opacity-0" : "opacity-100"}`}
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

function CanvasNote({ x, y, width, height, count }: { x: number; y: number; width: number; height: number; count: number }) {
  return (
    <div
      style={{ width, height, transform: `translate(${x}px, ${y}px)` }}
      className="absolute top-0 left-0 flex flex-col overflow-hidden p-4"
    >
      <p className="font-mono text-[10px] text-foreground/45 uppercase">
        UICraft · {String(count).padStart(2, "0")} experiments
      </p>
      <p className="hero-title font-heading mt-auto text-balance leading-[1.02]" style={{ fontSize: Math.round(width / 10) }}>
        I experiment with what I found cool.
      </p>
      <p className="mt-4 max-w-[30ch] text-sm text-foreground/55">
        Saw something, had to know how it worked, rebuilt it. Click any of them to play.
      </p>
    </div>
  );
}

const CanvasCard = memo(function CanvasCard({
  craft,
  x,
  y,
  width,
  height,
  theme,
}: {
  craft: CanvasCraft;
  x: number;
  y: number;
  width: number;
  height: number;
  theme: "dark" | "light";
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const clip = `${CLIPS_URL}/clips/${craft.slug}-${LIGHT_ONLY.has(craft.slug) ? "light" : theme}`;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting && !still) video.play().catch(() => {});
      else video.pause();
    });
    observer.observe(video);
    return () => observer.disconnect();
  }, [clip]);

  return (
    <div
      data-cell=""
      style={{ width, height, transform: `translate(${x}px, ${y}px)` }}
      className="absolute top-0 left-0 [contain:layout_style]"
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
