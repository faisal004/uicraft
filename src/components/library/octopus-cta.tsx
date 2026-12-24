"use client";

import { useEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type OctopusCtaProps = Omit<ComponentProps<"section">, "title"> & {
  title: ReactNode;
  action: string;
  href?: string;
  onAction?: () => Promise<unknown> | void;
  doneLabel?: string;
  failedLabel?: string;
  images?: { idle: string; alert: string; busy: string };
};

type Mood = "idle" | "alert" | "busy";

const IMAGES = {
  idle: "/assets/octopus-desk/idle.webp",
  alert: "/assets/octopus-desk/alert.webp",
  busy: "/assets/octopus-desk/busy.webp",
};

const RINGING = [
  { x: 46, y: 30, rx: 8.5, ry: 14, turn: -4, delay: 0 },
  { x: 55, y: 38, rx: 6, ry: 11, turn: 4, delay: 70 },
  { x: 77, y: 51, rx: 6.5, ry: 9, turn: 3, delay: 130 },
  { x: 91, y: 42, rx: 6.5, ry: 11, turn: -3, delay: 40 },
];

const soft = (x: number, y: number, rx: number, ry: number): CSSProperties => {
  const mask = `radial-gradient(ellipse ${rx}% ${ry}% at ${x}% ${y}%, #000 62%, transparent 100%)`;
  return { maskImage: mask, WebkitMaskImage: mask };
};

const STYLES = `
@keyframes octopus-sigh { 50% { transform: scale(1.008, 0.985); } }
@keyframes octopus-ring { from { transform: rotate(calc(var(--turn) * -1)); } to { transform: rotate(var(--turn)); } }
@keyframes octopus-bell { 50% { transform: translateY(-1.1%); } }
@keyframes octopus-pop { 35% { transform: scale(0.99, 1.022); } 68% { transform: scale(1.008, 0.99); } }
@media (prefers-reduced-motion: reduce) {
  [data-octopus] * { animation: none !important; }
}`;

export function OctopusCta({
  title,
  action,
  href,
  onAction,
  doneLabel = "Connected",
  failedLabel = "Try again",
  images = IMAGES,
  children,
  className,
  ...props
}: OctopusCtaProps) {
  const [near, setNear] = useState(false);
  const [status, setStatus] = useState<"ready" | "working" | "done" | "failed">("ready");
  const mounted = useRef(true);
  const mood: Mood = status === "done" ? "busy" : near || status === "working" ? "alert" : "idle";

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
    "relative inline-flex h-12 items-center rounded-full bg-[#ff8f7a] px-7 text-[15px] font-semibold text-[#3a0d0b]",
    "shadow-[0_10px_24px_-10px_#00000099,inset_0_1px_0_#ffffff66] transition-[transform,background-color] duration-200",
    "hover:bg-[#ffa391] active:scale-[0.97] aria-disabled:cursor-default",
    "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ff8f7a]",
  );
  const watch = {
    onPointerEnter: () => setNear(true),
    onPointerLeave: () => setNear(false),
    onFocus: () => setNear(true),
    onBlur: () => setNear(false),
  };

  return (
    <section
      data-octopus={mood}
      className={cn(
        "@container relative isolate flex min-h-[40rem] w-full flex-col overflow-hidden bg-[#1a4039] text-[#fdeedd]",
        "sm:aspect-2/1 sm:min-h-[26rem] sm:justify-center",
        className,
      )}
      {...props}
    >
      <style>{STYLES}</style>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 -z-10 aspect-3/2 w-[165%] mask-[linear-gradient(transparent,#000_16%)] select-none sm:bottom-[-16%] sm:w-full"
      >
        <Frame src={images.idle} show />
        <div className="absolute inset-0" style={soft(70, 42, 24, 22)}>
          <Frame src={images.idle} show className="origin-[70%_62%] animate-[octopus-sigh_5s_ease-in-out_infinite]" />
        </div>
        <Frame src={images.alert} show={mood === "alert"} />
        <div
          className={cn(
            "absolute inset-0 origin-[70%_66%] transition-opacity duration-150",
            mood === "busy" ? "animate-[octopus-pop_480ms_ease-out] opacity-100" : "opacity-0",
          )}
        >
          <Frame src={images.busy} show />
          {mood === "busy" ? (
            <>
              {RINGING.map((phone) => (
                <div key={phone.x} className="absolute inset-0" style={soft(phone.x, phone.y, phone.rx, phone.ry)}>
                  <Frame
                    src={images.busy}
                    show
                    className="animate-[octopus-ring_90ms_ease-in-out_infinite_alternate]"
                    style={
                      {
                        "--turn": `${phone.turn * 0.45}deg`,
                        transformOrigin: `${phone.x}% ${phone.y + phone.ry}%`,
                        animationDelay: `${phone.delay}ms`,
                      } as CSSProperties
                    }
                  />
                </div>
              ))}
              <div className="absolute inset-0" style={soft(69.4, 63, 3.6, 4)}>
                <Frame src={images.busy} show className="animate-[octopus-bell_260ms_ease-in-out_infinite]" />
              </div>
            </>
          ) : null}
        </div>
      </div>

      <div className="max-w-md px-7 pt-10 sm:w-[40%] sm:max-w-none sm:p-0 sm:pl-[6%]">
        <h2 className="text-[clamp(2.25rem,5.2cqw,4.75rem)] leading-[1.02] font-bold tracking-tight text-balance">{title}</h2>
        {children ? <div className="mt-4 max-w-sm text-base leading-relaxed text-[#fdeedd]/80">{children}</div> : null}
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

function Frame({
  src,
  show,
  className,
  style,
}: {
  src: string;
  show: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={src}
      alt=""
      draggable={false}
      style={style}
      className={cn(
        "absolute inset-0 size-full max-w-none transition-opacity duration-200",
        show ? "opacity-100" : "opacity-0",
        className,
      )}
    />
  );
}
