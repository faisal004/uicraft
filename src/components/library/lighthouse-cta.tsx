"use client";

import { useEffect, useRef, useState, type ComponentProps, type PointerEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type LighthouseCtaProps = Omit<ComponentProps<"section">, "title"> & {
  title: ReactNode;
  action: string;
  href?: string;
  onAction?: () => Promise<unknown> | void;
  doneLabel?: string;
  failedLabel?: string;
  images?: { idle: string; awake: string; beam: string; lit: string };
};

type Mood = "idle" | "awake" | "lit";

const IMAGES = {
  idle: "/assets/lighthouse-keeper/idle.webp",
  awake: "/assets/lighthouse-keeper/awake.webp",
  beam: "/assets/lighthouse-keeper/beam.webp",
  lit: "/assets/lighthouse-keeper/lit.webp",
};

const LAMP = { x: 0.797, y: 0.195 };
const REST = 258;

const wedge = (color: string, half: number) =>
  `conic-gradient(from calc(var(--beam) - ${half}deg) at ${LAMP.x * 100}% ${LAMP.y * 100}%, transparent, ${color} ${half * 0.7}deg, ${color} ${half * 1.3}deg, transparent ${half * 2}deg)`;

const STYLES = `
@keyframes lighthouse-swell { 50% { transform: translate(-0.35%, 0.5%); } }
@keyframes lighthouse-lamp { 0%, 100% { opacity: 0.75; } 46% { opacity: 1; } 52% { opacity: 0.86; } }
@media (prefers-reduced-motion: reduce) {
  [data-lighthouse] * { animation: none !important; }
}`;

export function LighthouseCta({
  title,
  action,
  href,
  onAction,
  doneLabel = "The light is on",
  failedLabel = "Try again",
  images = IMAGES,
  children,
  className,
  ...props
}: LighthouseCtaProps) {
  const [near, setNear] = useState(false);
  const [status, setStatus] = useState<"ready" | "working" | "done" | "failed">("ready");
  const mounted = useRef(true);
  const artRef = useRef<HTMLDivElement>(null);
  const aim = useRef<number | null>(null);
  const mood: Mood = status === "done" ? "lit" : near || status === "working" ? "awake" : "idle";

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const art = artRef.current;
    if (!art || mood !== "awake") return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let angle = REST;
    let frame = 0;
    let last = performance.now();

    function tick(now: number) {
      const delta = Math.min((now - last) / 1000, 0.05);
      last = now;
      const target = aim.current ?? REST + (still ? 0 : Math.sin(now / 1100) * 14);
      const turn = ((target - angle + 540) % 360) - 180;
      angle += turn * (still ? 1 : 1 - Math.exp(-delta * 7));
      art?.style.setProperty("--beam", `${angle}deg`);
      frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [mood]);

  function point(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === "touch" || !artRef.current) return;
    const box = artRef.current.getBoundingClientRect();
    const x = event.clientX - box.left - box.width * LAMP.x;
    const y = event.clientY - box.top - box.height * LAMP.y;
    aim.current = Math.hypot(x, y) < box.width * 0.04 ? null : (Math.atan2(x, -y) * 180) / Math.PI + 360;
    setNear(true);
  }

  function leave() {
    aim.current = null;
    setNear(false);
  }

  async function run() {
    if (status === "working" || status === "done") return;
    setStatus("working");
    try {
      await onAction?.();
      if (mounted.current) setStatus("done");
    } catch {
      if (mounted.current) setStatus("failed");
    }
  }

  const label = status === "done" ? doneLabel : status === "failed" ? failedLabel : action;
  const button = cn(
    "relative inline-flex h-12 items-center rounded-full bg-[#ffc65a] px-7 text-[15px] font-semibold text-[#2b1a04]",
    "shadow-[0_10px_24px_-10px_#000000aa,inset_0_1px_0_#ffffff88] transition-[transform,background-color] duration-200",
    "hover:bg-[#ffd27a] active:scale-[0.97] aria-disabled:cursor-default",
    "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ffc65a]",
  );
  const watch = {
    onFocus: () => setNear(true),
    onBlur: () => setNear(false),
  };

  return (
    <section
      data-lighthouse={mood}
      className={cn(
        "@container relative isolate flex min-h-[43rem] w-full flex-col overflow-hidden bg-[#0d1536] text-[#fff4de]",
        "sm:aspect-16/9 sm:min-h-[26rem] sm:justify-center",
        className,
      )}
      onPointerMove={point}
      onPointerLeave={leave}
      {...props}
    >
      <style>{STYLES}</style>

      <div
        ref={artRef}
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 -z-10 aspect-3/2 w-[165%] [--beam:258deg] max-sm:mask-[linear-gradient(transparent,#000_12%)] select-none sm:top-0 sm:bottom-auto sm:w-full"
      >
        <Frame src={images.idle} show />
        <div className="absolute inset-0 mask-[linear-gradient(transparent_79%,#000_84%),linear-gradient(90deg,#000_32%,transparent_42%)] mask-intersect">
          <Frame src={images.idle} show className="animate-[lighthouse-swell_6s_ease-in-out_infinite]" />
        </div>
        <Frame src={images.awake} show={mood === "awake"} />
        <div className={cn("absolute inset-0 transition-opacity duration-500", mood === "awake" ? "opacity-100" : "opacity-0")}>
          <div className="absolute inset-0" style={{ maskImage: wedge("#000", 13), WebkitMaskImage: wedge("#000", 13) }}>
            <Frame src={images.beam} show />
          </div>
          <div className="absolute inset-0 mask-[radial-gradient(circle_at_79.7%_19.5%,#000_6%,transparent_11%)]">
            <Frame src={images.beam} show />
          </div>
          <div
            className="absolute inset-0 mix-blend-screen mask-[radial-gradient(circle_at_79.7%_19.5%,transparent_9%,#000_15%,#0009_35%,transparent_80%)]"
            style={{ backgroundImage: wedge("#ffcf7aa6", 9) }}
          />
          <div className="absolute inset-0 animate-[lighthouse-lamp_2.6s_ease-in-out_infinite] bg-[radial-gradient(circle_at_79.7%_19.5%,#ffdc8fcc,#ffb84a55_5%,transparent_15%)] mix-blend-screen" />
        </div>
        <Frame src={images.lit} show={mood === "lit"} className="duration-700" />
        <div
          className={cn(
            "absolute inset-0 bg-[radial-gradient(circle_at_79.7%_19.5%,#ffe2a0bb,#ffb84a44_9%,transparent_26%)] mix-blend-screen transition-opacity duration-700",
            mood === "lit" ? "opacity-100" : "opacity-0",
          )}
        />
      </div>

      <div className="max-w-md px-7 pt-10 sm:w-[46%] sm:max-w-none sm:p-0 sm:pl-[6%]">
        <h2 className="text-[clamp(2.25rem,5.2cqw,4.75rem)] leading-[1.02] font-bold tracking-tight text-balance">{title}</h2>
        {children ? <div className="mt-4 max-w-sm text-base leading-relaxed text-[#fff4de]/80">{children}</div> : null}
        <div className="mt-7">
          {href ? (
            <a href={href} className={button} {...watch}>
              {action}
            </a>
          ) : (
            <button
              type="button"
              className={button}
              aria-disabled={status === "working" || status === "done"}
              aria-busy={status === "working"}
              onClick={run}
              {...watch}
            >
              <span aria-live="polite">{label}</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function Frame({ src, show, className }: { src: string; show: boolean; className?: string }) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={src}
      alt=""
      draggable={false}
      className={cn(
        "absolute inset-0 size-full max-w-none transition-opacity duration-200",
        show ? "opacity-100" : "opacity-0",
        className,
      )}
    />
  );
}
