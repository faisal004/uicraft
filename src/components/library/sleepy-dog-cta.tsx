"use client";

import { useEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type SleepyDogCtaProps = Omit<ComponentProps<"section">, "title"> & {
  title: ReactNode;
  action: string;
  href?: string;
  onAction?: () => Promise<unknown> | void;
  doneLabel?: string;
  failedLabel?: string;
  images?: { idle: string; awake: string; happy: string; tail: string; sparrow: string };
};

type Mood = "idle" | "awake" | "happy";

const IMAGES = {
  idle: "/assets/sleepy-dog/idle.webp",
  awake: "/assets/sleepy-dog/awake.webp",
  happy: "/assets/sleepy-dog/happy.webp",
  tail: "/assets/sleepy-dog/tail.webp",
  sparrow: "/assets/sleepy-dog/sparrow.webp",
};

const soft = (x: number, y: number, rx: number, ry: number): CSSProperties => {
  const mask = `radial-gradient(ellipse ${rx}% ${ry}% at ${x}% ${y}%, #000 62%, transparent 100%)`;
  return { maskImage: mask, WebkitMaskImage: mask };
};

const STYLES = `
@keyframes sleepy-dog-breathe { 50% { transform: scale(1.006, 1.028); } }
@keyframes sleepy-dog-wag { from { transform: rotate(-7deg); } to { transform: rotate(8deg); } }
@keyframes sleepy-dog-flap { 50% { transform: translateY(-9%) rotate(-2deg); } }
@keyframes sleepy-dog-hop { 30% { transform: translateY(-3%) scale(0.99, 1.03); } 62% { transform: scale(1.015, 0.98); } }
@keyframes sleepy-dog-snore {
  0% { opacity: 0; transform: translate(0, 0) scale(0.5) rotate(-8deg); }
  25% { opacity: 0.85; }
  100% { opacity: 0; transform: translate(-90%, -260%) scale(1.25) rotate(10deg); }
}
@media (prefers-reduced-motion: reduce) {
  [data-sleepy-dog] * { animation: none !important; }
}`;

export function SleepyDogCta({
  title,
  action,
  href,
  onAction,
  doneLabel = "Good choice",
  failedLabel = "Try again",
  images = IMAGES,
  children,
  className,
  ...props
}: SleepyDogCtaProps) {
  const [near, setNear] = useState(false);
  const [status, setStatus] = useState<"ready" | "working" | "done" | "failed">("ready");
  const mounted = useRef(true);
  const mood: Mood = status === "done" ? "happy" : near || status === "working" ? "awake" : "idle";

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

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
    "relative inline-flex h-12 items-center rounded-full bg-[#4a1d0f] px-7 text-[15px] font-semibold text-[#fff3dc]",
    "shadow-[0_10px_24px_-10px_#4a1d0fcc,inset_0_1px_0_#ffffff33] transition-[transform,background-color] duration-200",
    "hover:bg-[#5d2614] active:scale-[0.97] aria-disabled:cursor-default",
    "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4a1d0f]",
  );
  const watch = {
    onPointerEnter: () => setNear(true),
    onPointerLeave: () => setNear(false),
    onFocus: () => setNear(true),
    onBlur: () => setNear(false),
  };

  return (
    <section
      data-sleepy-dog={mood}
      className={cn(
        "@container relative isolate flex min-h-[35rem] w-full flex-col overflow-hidden bg-[#eda01f] text-[#3c160a]",
        "sm:aspect-2/1 sm:min-h-[26rem] sm:justify-center",
        className,
      )}
      {...props}
    >
      <style>{STYLES}</style>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-[-12%] bottom-[-6%] -z-10 aspect-3/2 w-[190%] mask-[linear-gradient(transparent,#000_30%)] select-none sm:right-0 sm:bottom-[-16%] sm:w-full"
      >
        <Frame src={images.idle} show />
        <div className={cn("absolute inset-0 transition-opacity duration-300", mood === "idle" ? "opacity-100" : "opacity-0")}>
          <div className="absolute inset-0" style={soft(70, 60, 27, 24)}>
            <Frame src={images.idle} show className="origin-[70%_74%] animate-[sleepy-dog-breathe_4.4s_ease-in-out_infinite]" />
          </div>
          {[0, 1, 2].map((index) => (
            <span
              key={index}
              className="absolute top-[47%] left-[50%] text-[clamp(1.1rem,2.6vw,2.4rem)] font-black text-[#7a3413] opacity-0 animate-[sleepy-dog-snore_4.4s_ease-out_infinite]"
              style={{ animationDelay: `${index * 1.45}s` }}
            >
              z
            </span>
          ))}
        </div>
        <Frame src={images.awake} show={mood === "awake"} />
        <div
          className={cn(
            "absolute inset-0 origin-[70%_74%] transition-opacity duration-150",
            mood === "happy" ? "animate-[sleepy-dog-hop_520ms_ease-out] opacity-100" : "opacity-0",
          )}
        >
          <Frame src={images.happy} show />
          <div className="absolute top-[27%] left-[79%] h-[30%] w-[17%] origin-[36%_90%] animate-[sleepy-dog-wag_170ms_ease-in-out_infinite_alternate]">
            <Frame src={images.tail} show />
          </div>
          <div className="absolute top-[25%] left-[64%] h-[19%] w-[16%] animate-[sleepy-dog-flap_380ms_ease-in-out_infinite]">
            <Frame src={images.sparrow} show />
          </div>
        </div>
      </div>

      <div className="max-w-md px-7 pt-10 sm:w-[46%] sm:max-w-none sm:p-0 sm:pl-[6%]">
        <h2 className="text-[clamp(2.25rem,5.2cqw,4.75rem)] leading-[1.02] font-bold tracking-tight text-balance">{title}</h2>
        {children ? <div className="mt-4 max-w-sm text-base leading-relaxed text-[#3c160a]/85">{children}</div> : null}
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
