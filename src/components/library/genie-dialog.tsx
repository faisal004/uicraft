"use client";

import {
  cloneElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";

import { cn } from "@/lib/utils";

const FADE = 160;
const CLOSE_SPEED = 1.2;
const STRIP = 9;
const MAX_NODES = 6000;
const OVERLAP = 3;

type TriggerProps = {
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  "aria-haspopup"?: "dialog";
  "aria-expanded"?: boolean;
};

export type GenieDialogProps = {
  title: ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  trigger?: ReactElement<TriggerProps>;
  description?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  origin?: RefObject<HTMLElement | null>;
  duration?: number;
  closeLabel?: string;
  className?: string;
};

export function GenieDialog({ trigger, open, onOpenChange, origin, ...surface }: GenieDialogProps) {
  const [ownOpen, setOwnOpen] = useState(false);
  const isOpen = open ?? ownOpen;
  const [present, setPresent] = useState(isOpen);
  const [clicked, setClicked] = useState<HTMLElement | null>(null);

  if (isOpen && !present) setPresent(true);

  function change(next: boolean) {
    if (open === undefined) setOwnOpen(next);
    onOpenChange?.(next);
  }

  return (
    <>
      {trigger
        ? cloneElement(trigger, {
            "aria-haspopup": "dialog",
            "aria-expanded": isOpen,
            onClick: (event) => {
              trigger.props.onClick?.(event);
              if (event.defaultPrevented) return;
              setClicked(event.currentTarget);
              change(true);
            },
          })
        : null}
      {present ? (
        <Surface
          {...surface}
          open={isOpen}
          clicked={clicked}
          origin={origin}
          onClose={() => change(false)}
          onExited={() => {
            setClicked(null);
            setPresent(false);
          }}
        />
      ) : null}
    </>
  );
}

type SurfaceProps = Pick<GenieDialogProps, "title" | "description" | "children" | "origin" | "closeLabel" | "className"> & {
  open: boolean;
  duration?: number;
  clicked: HTMLElement | null;
  onClose: () => void;
  onExited: () => void;
};

function Surface({
  open,
  title,
  description,
  children,
  origin,
  clicked,
  duration = 560,
  closeLabel = "Close",
  className,
  onClose,
  onExited,
}: SurfaceProps) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const stripsRef = useRef<HTMLDivElement>(null);
  const pressedOutside = useRef(false);
  const progress = useRef(1);
  const previous = useRef<HTMLElement | null>(null);
  const latest = useRef({ onExited, duration });

  useEffect(() => {
    latest.current = { onExited, duration };
  });

  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    const root = document.documentElement;
    const { overflow, paddingRight } = root.style;
    const scrollbar = window.innerWidth - root.clientWidth;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body) previous.current = active;

    dialog.showModal();
    root.style.overflow = "hidden";
    if (scrollbar > 0) root.style.paddingRight = `${scrollbar}px`;
    const first = panelRef.current!.querySelector<HTMLElement>("[data-autofocus]") ?? panelRef.current!;
    first.focus({ preventScroll: true });

    return () => {
      root.style.overflow = overflow;
      root.style.paddingRight = paddingRight;
      if (dialog.open) dialog.close();
      const back = clicked ?? previous.current;
      if (back?.isConnected) back.focus({ preventScroll: true });
    };
  }, [clicked]);

  useLayoutEffect(() => {
    const backdrop = backdropRef.current!;
    const shadow = shadowRef.current!;
    const panel = panelRef.current!;
    const holder = stripsRef.current!;
    const source = origin?.current ?? clicked ?? previous.current;
    const goal = open ? 0 : 1;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const genie = !reduced && isUsable(source);
    const strips = genie ? cutStrips(panel, holder, source) : null;
    let raf = 0;
    let last = 0;

    function draw() {
      const value = progress.current;
      const moving = value > 0;
      backdrop.style.opacity = String(1 - smooth(0, 1, value));
      shadow.style.transitionDuration = moving ? "0s" : "";
      shadow.style.opacity = moving ? "0" : "1";
      if (strips) {
        panel.style.opacity = moving ? "0" : "1";
        strips(value);
      } else {
        panel.style.opacity = String(1 - value);
      }
    }

    function settle() {
      holder.replaceChildren();
      if (goal === 0) return;
      if (genie) {
        source.animate({ scale: ["1", "1.05", "1"] }, { duration: 220, easing: "ease-out" });
      }
      latest.current.onExited();
    }

    function tick(now: number) {
      const step = last ? Math.min(now - last, 34) : 0;
      last = now;
      const length = genie ? Math.max(latest.current.duration, 1) / (goal ? CLOSE_SPEED : 1) : FADE;
      const moved = progress.current + ((goal ? 1 : -1) * step) / length;
      progress.current = Math.min(1, Math.max(0, moved));
      draw();
      if (progress.current === goal) settle();
      else raf = requestAnimationFrame(tick);
    }

    draw();
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      holder.replaceChildren();
    };
  }, [open, origin, clicked]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-description` : undefined}
      data-lenis-prevent=""
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      onClose={(event) => {
        if (event.target === event.currentTarget && !event.currentTarget.open) onClose();
      }}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none overflow-hidden border-0 bg-transparent p-0 text-left text-base font-normal text-foreground outline-none backdrop:bg-transparent"
    >
      <div ref={backdropRef} aria-hidden="true" className="absolute inset-0 bg-black/45 opacity-0" />
      <div
        className="absolute inset-0 grid place-items-center p-4"
        onPointerDown={(event) => {
          pressedOutside.current = event.target === event.currentTarget;
        }}
        onClick={(event) => {
          if (pressedOutside.current && event.target === event.currentTarget) onClose();
        }}
      >
        <div className={cn("relative flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col rounded-2xl", className)}>
          <div
            ref={shadowRef}
            aria-hidden="true"
            className="absolute inset-0 rounded-[inherit] opacity-0 shadow-2xl transition-opacity duration-200"
          />
          <div
            ref={panelRef}
            tabIndex={-1}
            className="relative min-h-0 w-full overflow-y-auto overscroll-contain rounded-[inherit] border border-border bg-background p-6 opacity-0 outline-none"
          >
            <h2 id={`${id}-title`} className="pr-10 text-lg leading-snug font-semibold tracking-tight">
              {title}
            </h2>
            {description ? (
              <p id={`${id}-description`} className="mt-1.5 text-sm leading-6 text-muted-foreground">
                {description}
              </p>
            ) : null}
            <div className="mt-5">{typeof children === "function" ? children(onClose) : children}</div>
            <button
              type="button"
              aria-label={closeLabel}
              onClick={onClose}
              className="absolute top-4 right-4 grid size-9 cursor-pointer place-items-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 stroke-current stroke-[1.5]">
                <path d="M3.5 3.5l9 9m0-9l-9 9" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>
      </div>
      <div ref={stripsRef} aria-hidden="true" inert className="pointer-events-none absolute inset-0 overflow-hidden" />
    </dialog>
  );
}

function isUsable(element: HTMLElement | null | undefined): element is HTMLElement {
  if (!element?.isConnected) return false;
  const { width, height } = element.getBoundingClientRect();
  return width > 0 && height > 0;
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
