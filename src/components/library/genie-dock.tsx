"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const STRIP = 9;
const MAX_NODES = 6000;
const OVERLAP = 3;

export type GenieDockItem = {
  id: string;
  title: string;
  icon: ReactNode;
  content: ReactNode;
  className?: string;
};

export type GenieDockProps = {
  items: GenieDockItem[];
  label: string;
  minimized?: string[];
  defaultMinimized?: string[];
  onMinimizedChange?: (minimized: string[]) => void;
  duration?: number;
  className?: string;
  windowsClassName?: string;
};

export function GenieDock({
  items,
  label,
  minimized,
  defaultMinimized = [],
  onMinimizedChange,
  duration = 600,
  className,
  windowsClassName,
}: GenieDockProps) {
  const id = useId();
  const [ownMinimized, setOwnMinimized] = useState(defaultMinimized);
  const hidden = minimized ?? ownMinimized;

  function toggle(item: string) {
    const next = hidden.includes(item) ? hidden.filter((entry) => entry !== item) : [...hidden, item];
    if (minimized === undefined) setOwnMinimized(next);
    onMinimizedChange?.(next);
  }

  return (
    <div role="group" aria-label={label} className={cn("relative isolate flex w-full flex-col gap-6", className)}>
      <div className={cn("grid flex-1 gap-4 sm:grid-cols-2", windowsClassName)}>
        {items.map((item) => (
          <DockWindow
            key={item.id}
            id={`${id}-${item.id}`}
            item={item}
            minimized={hidden.includes(item.id)}
            duration={duration}
            slotId={`${id}-${item.id}-slot`}
            onMinimize={() => {
              document.getElementById(`${id}-${item.id}-slot`)?.focus({ preventScroll: true });
              toggle(item.id);
            }}
          />
        ))}
      </div>

      <div
        role="toolbar"
        aria-label={`${label} dock`}
        className="mx-auto flex max-w-full gap-2 rounded-2xl border border-border bg-background/80 p-2 shadow-lg backdrop-blur-md"
      >
        {items.map((item) => {
          const isOpen = !hidden.includes(item.id);
          return (
            <button
              key={item.id}
              id={`${id}-${item.id}-slot`}
              type="button"
              title={item.title}
              aria-label={item.title}
              aria-expanded={isOpen}
              aria-controls={`${id}-${item.id}`}
              onClick={() => toggle(item.id)}
              className="relative grid size-11 cursor-pointer place-items-center rounded-xl bg-muted text-foreground outline-none transition-[translate] duration-150 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0 [&_svg]:size-5"
            >
              {item.icon}
              <span
                aria-hidden="true"
                className={cn(
                  "absolute bottom-1 size-1 rounded-full bg-current transition-opacity duration-200",
                  isOpen ? "opacity-60" : "opacity-0",
                )}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function DockWindow({
  id,
  item,
  minimized,
  duration,
  slotId,
  onMinimize,
}: {
  id: string;
  item: GenieDockItem;
  minimized: boolean;
  duration: number;
  slotId: string;
  onMinimize: () => void;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const stripsRef = useRef<HTMLDivElement>(null);
  const progress = useRef(minimized ? 1 : 0);
  const speed = useRef(duration);

  useEffect(() => {
    speed.current = duration;
  });

  useLayoutEffect(() => {
    const panel = panelRef.current!;
    const holder = stripsRef.current!;
    const goal = minimized ? 1 : 0;
    const slot = document.getElementById(slotId);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = 0;

    if (progress.current === goal || reduced || !slot || !panel.offsetWidth) {
      progress.current = goal;
      panel.style.visibility = goal ? "hidden" : "visible";
      return;
    }

    const draw = cutStrips(panel, holder, slot);
    panel.style.visibility = "hidden";

    function paint() {
      draw(progress.current);
    }

    function tick(now: number) {
      const step = last ? Math.min(now - last, 34) : 0;
      last = now;
      const moved = progress.current + ((goal ? 1 : -1) * step) / Math.max(speed.current, 1);
      progress.current = clamp(moved, 0, 1);
      paint();
      if (progress.current !== goal) {
        raf = requestAnimationFrame(tick);
        return;
      }
      holder.replaceChildren();
      if (goal === 0) panel.style.visibility = "visible";
      else slot!.animate({ scale: ["1", "1.1", "1"] }, { duration: 220, easing: "ease-out" });
    }

    paint();
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      holder.replaceChildren();
    };
  }, [minimized, slotId]);

  return (
    <>
      <section
        ref={panelRef}
        id={id}
        aria-label={item.title}
        inert={minimized}
        style={{ visibility: minimized ? "hidden" : "visible" }}
        className={cn(
          "flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground",
          item.className,
        )}
      >
        <header className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-border pr-1.5 pl-4">
          <h3 className="truncate text-sm font-medium">{item.title}</h3>
          <button
            type="button"
            aria-label={`Minimize ${item.title}`}
            onClick={onMinimize}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 stroke-current stroke-[1.75]">
              <path d="M3.5 8h9" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        <div className="min-h-0 flex-1">{item.content}</div>
      </section>
      <div ref={stripsRef} aria-hidden="true" inert className="pointer-events-none absolute inset-0 z-10" />
    </>
  );
}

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

function cornerOf(element: HTMLElement, { width, height }: DOMRect) {
  const radius = getComputedStyle(element).borderTopLeftRadius;
  const size = parseFloat(radius) || 0;
  const limit = Math.min(width, height) / 2;
  return Math.min(radius.endsWith("%") ? (size / 100) * Math.min(width, height) : size, limit);
}

function cutOut(left: number, top: number, width: number, height: number, corner: number, scale: number) {
  if (scale <= 0) return "none";
  const w = width * scale;
  const h = height * scale;
  const r = corner * scale;
  const x = left + (width - w) / 2;
  const y = top + (height - h) / 2;
  const arc = (dx: number, dy: number) => `a${r} ${r} 0 0 1 ${dx} ${dy}`;
  const hole = `M${x + r} ${y}h${w - r * 2}${arc(r, r)}v${h - r * 2}${arc(-r, r)}h${r * 2 - w}${arc(-r, -r)}v${r * 2 - h}${arc(r, -r)}z`;
  return `path(evenodd, "M-20000 -20000H40000V40000H-20000z${hole}")`;
}

function copyPanel(panel: HTMLElement, width: number, height: number) {
  const copy = panel.cloneNode(true) as HTMLElement;
  const before = [panel, ...panel.querySelectorAll<HTMLElement>("*")];
  const after = [copy, ...copy.querySelectorAll<HTMLElement>("*")];
  const scrolled: [HTMLElement, number, number][] = [];

  before.forEach((original, index) => {
    const twin = after[index];
    twin.removeAttribute("id");
    twin.removeAttribute("name");
    twin.removeAttribute("autofocus");
    twin.style.setProperty("animation", "none", "important");
    twin.style.setProperty("transition", "none", "important");
    if (original.scrollTop || original.scrollLeft) scrolled.push([twin, original.scrollTop, original.scrollLeft]);

    if (original instanceof HTMLInputElement && twin instanceof HTMLInputElement && original.type !== "file") {
      twin.value = original.value;
      twin.checked = original.checked;
    } else if (original instanceof HTMLTextAreaElement && twin instanceof HTMLTextAreaElement) {
      twin.value = original.value;
    } else if (original instanceof HTMLSelectElement && twin instanceof HTMLSelectElement) {
      twin.selectedIndex = original.selectedIndex;
    } else if (original instanceof HTMLCanvasElement && twin instanceof HTMLCanvasElement) {
      if (original.width && original.height) twin.getContext("2d")?.drawImage(original, 0, 0);
    } else if (original instanceof HTMLVideoElement) {
      const still = document.createElement("canvas");
      still.width = original.videoWidth;
      still.height = original.videoHeight;
      still.className = original.className;
      still.style.cssText = original.style.cssText;
      if (still.width) still.getContext("2d")?.drawImage(original, 0, 0);
      twin.replaceWith(still);
    } else if (original instanceof HTMLIFrameElement) {
      twin.removeAttribute("src");
      twin.removeAttribute("srcdoc");
    }
  });

  Object.assign(copy.style, {
    position: "absolute",
    top: "0",
    left: "0",
    width: `${width}px`,
    height: `${height}px`,
    maxHeight: "none",
    overflow: panel.scrollTop ? "hidden" : "clip",
    opacity: "1",
    visibility: "visible",
  });

  return {
    copy,
    restoreScroll() {
      for (const [element, top, left] of scrolled) {
        element.scrollTop = top;
        element.scrollLeft = left;
      }
    },
  };
}

function cutStrips(panel: HTMLElement, holder: HTMLElement, source: HTMLElement) {
  const box = panel.getBoundingClientRect();
  const width = panel.offsetWidth;
  const height = panel.offsetHeight;
  let target = source.getBoundingClientRect();

  const gapX = Math.max(box.left - target.right, target.left - box.right);
  const gapY = Math.max(box.top - target.bottom, target.top - box.bottom);
  const sideways = gapX > 0 && gapX > gapY;
  const length = sideways ? width : height;
  const across = sideways ? height : width;
  const nodes = panel.querySelectorAll("*").length + 1;
  const count = clamp(Math.min(Math.round(length / STRIP), Math.floor(MAX_NODES / nodes)), 14, 72);
  const cuts = Array.from({ length: count + 1 }, (_, index) =>
    index === count ? length : Math.round((index * length) / count),
  );
  const radius = getComputedStyle(panel).borderRadius;

  const pieces = Array.from({ length: count }, (_, index) => {
    const strip = document.createElement("div");
    const { copy, restoreScroll } = copyPanel(panel, width, height);
    const depth = cuts[index + 1] - cuts[index] + (index < count - 1 ? OVERLAP : 0);
    Object.assign(strip.style, {
      position: "absolute",
      top: "0",
      left: "0",
      width: `${sideways ? depth : width}px`,
      height: `${sideways ? height : depth}px`,
      overflow: "hidden",
      transformOrigin: "0 0",
      willChange: "transform",
    });
    copy.style.borderRadius = radius;
    copy.style[sideways ? "left" : "top"] = `${-cuts[index]}px`;
    strip.append(copy);
    return { strip, restoreScroll };
  });

  holder.replaceChildren(...pieces.map(({ strip }) => strip));
  pieces.forEach(({ restoreScroll }) => restoreScroll());

  return (value: number) => {
    const from = panel.getBoundingClientRect();
    const root = holder.getBoundingClientRect();
    if (source.isConnected) target = source.getBoundingClientRect();

    const start = sideways ? from.left - root.left : from.top - root.top;
    const side = sideways ? from.top - root.top : from.left - root.left;
    const goalStart = sideways ? target.left - root.left : target.top - root.top;
    const goalLength = Math.max(sideways ? target.width : target.height, 1);
    const opening = sideways ? target.height : target.width;
    const lip = Math.min(cornerOf(source, target), opening * 0.22);
    const goalSide = (sideways ? target.top - root.top : target.left - root.left) + lip;
    const goalAcross = Math.max(opening - lip * 2, 1);

    const covered =
      from.left < target.right && from.right > target.left && from.top < target.bottom && from.bottom > target.top;
    holder.style.clipPath = cutOut(
      target.left - root.left,
      target.top - root.top,
      target.width,
      target.height,
      cornerOf(source, target),
      covered ? smooth(0, 0.35, value) : 1,
    );

    const center = goalStart + goalLength / 2;
    const mouth = clamp(center, start, start + length);
    const reach = Math.max(mouth - start, start + length - mouth, 1);
    const bend = smooth(0, 0.4, value);
    const slide = smooth(0.15, 1, value);

    const edges = cuts.map((cut) => {
      const part = cut / length;
      const row = start + part * length;
      const before = row <= center;
      const far = before ? start : start + length;
      const near = before ? goalStart : goalStart + goalLength;
      const delay = (Math.abs(row - mouth) / reach) * 0.6;
      const position = mix(row, goalStart + (0.2 + part * 0.6) * goalLength, smooth(0, 1, slide * 1.6 - delay));
      const reached = before
        ? smooth(far, Math.max(near, far), position)
        : smooth(-far, Math.max(-near, -far), -position);
      const pinched = 1 - smooth(0, length * 0.35, Math.abs(mouth - far));
      const neck = mix(pinched, 1, reached) * bend;
      return {
        position,
        side: mix(side, goalSide, neck),
        across: mix(across, goalAcross, neck),
      };
    });

    pieces.forEach(({ strip }, index) => {
      const a = edges[index];
      const b = edges[index + 1];
      const size = cuts[index + 1] - cuts[index];
      const ratio = a.across / b.across;
      const scale = a.across / across;
      const skew = (b.side * ratio - a.side) / size;
      const advance = (b.position * ratio - a.position) / size;
      const depth = (ratio - 1) / size;
      strip.style.transform = sideways
        ? `matrix3d(${advance},${skew},0,${depth},0,${scale},0,0,0,0,1,0,${a.position},${a.side},0,1)`
        : `matrix3d(${scale},0,0,0,${skew},${advance},0,${depth},0,0,1,0,${a.side},${a.position},0,1)`;
    });
  };
}
