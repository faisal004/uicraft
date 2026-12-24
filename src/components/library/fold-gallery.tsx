"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

import { cn } from "@/lib/utils";

export type FoldImage = { src: string; alt: string };

export type FoldGalleryProps = {
  images: FoldImage[];
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  direction?: "horizontal" | "vertical";
  folds?: number;
  duration?: number;
  shade?: number;
  className?: string;
};

type Run = { from: number; to: number };

const easeInOut = (time: number) =>
  time < 0.5 ? 4 * time ** 3 : 1 - (-2 * time + 2) ** 3 / 2;

function movesBackward(from: number, to: number, count: number) {
  return (to - from + count) % count > count / 2;
}

export function FoldGallery({
  images,
  index,
  defaultIndex = 0,
  onIndexChange,
  direction = "horizontal",
  folds = 6,
  duration = 1200,
  shade = 0.5,
  className,
}: FoldGalleryProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [internalIndex, setInternalIndex] = useState(defaultIndex);
  const target = index ?? internalIndex;
  const [shown, setShown] = useState(target);
  const [run, setRun] = useState<Run | null>(null);

  const count = images.length;
  const vertical = direction === "vertical";
  const pleats = Math.max(2, Math.round(folds / 2) * 2);
  const targetSrc = images[target]?.src;

  useEffect(() => {
    if (run || target === shown || !targetSrc) return;

    let cancelled = false;
    const image = new Image();
    image.src = targetSrc;
    image
      .decode()
      .catch(() => undefined)
      .then(() => {
        if (cancelled) return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setShown(target);
        else setRun({ from: shown, to: target });
      });

    return () => {
      cancelled = true;
    };
  }, [run, shown, target, targetSrc]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!run || !stage) return;

    const sheets = Array.from(stage.querySelectorAll<HTMLElement>("[data-sheet]"), (sheet) =>
      Array.from(sheet.children) as HTMLElement[],
    );
    const backward = movesBackward(run.from, run.to, count);
    const started = performance.now();
    let frame = 0;

    function draw(progress: number) {
      if (!stage) return;
      const size = vertical ? stage.clientHeight : stage.clientWidth;
      const pleat = size / pleats;
      const seam = backward ? size * progress : size * (1 - progress);
      stage.style.perspective = `${Math.max(stage.clientWidth, stage.clientHeight)}px`;

      sheets.forEach((panels, sheetIndex) => {
        const incoming = sheetIndex === 1;
        const leading = incoming === backward;
        const start = leading ? 0 : seam;
        const span = leading ? seam : size - seam;
        const step = span / pleats;
        const depth = Math.sqrt(Math.max(0, pleat * pleat - step * step));

        panels.forEach((panel, i) => {
          const near = i % 2 === 0 ? 0 : -depth;
          const far = i % 2 === 0 ? -depth : 0;
          const angle = Math.atan2(far - near, step);
          const position = start + step * i;
          const shadow = panel.lastElementChild as HTMLElement;

          panel.style.visibility = span > 0.5 ? "visible" : "hidden";
          panel.style.transform = vertical
            ? `translate3d(0, ${position}px, ${near}px) rotateX(${angle}rad)`
            : `translate3d(${position}px, 0, ${near}px) rotateY(${-angle}rad)`;
          shadow.style.background = `linear-gradient(${vertical ? "to bottom" : "to right"}, rgb(0 0 0 / ${(-near / pleat) * shade}), rgb(0 0 0 / ${(-far / pleat) * shade}))`;
        });
      });
    }

    function tick(now: number) {
      const time = Math.min(1, Math.max(0, (now - started) / duration));
      draw(easeInOut(time));
      if (time < 1) {
        frame = requestAnimationFrame(tick);
        return;
      }
      setShown(run!.to);
      setRun(null);
    }

    draw(0);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [count, duration, pleats, run, shade, vertical]);

  function go(step: number) {
    if (count < 2) return;
    const next = (target + step + count) % count;
    setInternalIndex(next);
    onIndexChange?.(next);
  }

  function onKeyDown(event: KeyboardEvent) {
    const forward = event.key === "ArrowRight" || event.key === "ArrowDown";
    const backward = event.key === "ArrowLeft" || event.key === "ArrowUp";
    if (!forward && !backward) return;
    event.preventDefault();
    go(forward ? 1 : -1);
  }

  const current = images[shown];
  if (!current) return null;

  return (
    <div
      ref={stageRef}
      className={cn("relative isolate aspect-3/2 w-full overflow-hidden bg-black", className)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={current.src}
        alt={current.alt}
        className={cn("absolute inset-0 size-full object-cover", run && "invisible")}
      />

      {run ? (
        <div aria-hidden="true" className="absolute inset-0 transform-3d">
          {[run.from, run.to].map((imageIndex, sheet) => (
            <div key={sheet} data-sheet className="absolute inset-0 transform-3d">
              {Array.from({ length: pleats }, (_, i) => (
                <div
                  key={i}
                  className="absolute top-0 left-0 origin-top-left overflow-hidden outline outline-transparent"
                  style={{
                    width: vertical ? "100%" : `${100 / pleats}%`,
                    height: vertical ? `${100 / pleats}%` : "100%",
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={images[imageIndex].src}
                    alt=""
                    className="absolute max-w-none object-cover"
                    style={{
                      width: vertical ? "100%" : `${pleats * 100}%`,
                      height: vertical ? `${pleats * 100}%` : "100%",
                      left: vertical ? 0 : `${-i * 100}%`,
                      top: vertical ? `${-i * 100}%` : 0,
                    }}
                  />
                  <span className="absolute inset-0" />
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : null}

      <button
        type="button"
        aria-label="Show next image"
        onClick={() => go(1)}
        onKeyDown={onKeyDown}
        className="absolute inset-0 size-full cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
      />
      <span className="sr-only" aria-live="polite">
        {current.alt}
      </span>
    </div>
  );
}
