"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";

import { cn } from "@/lib/utils";

const sizes = {
  sm: "h-10 px-4.5 text-sm [&_svg]:size-4",
  md: "h-13 px-6.5 text-base [&_svg]:size-5",
  lg: "h-16 px-9 text-lg [&_svg]:size-6",
};

const metals = {
  silver:
    "[--face-1:#f1f1f3] [--face-2:#c3c4c8] [--face-3:#a6a7ac] [--rim-dark:#5e5f66] [--rim-light:#ffffff] [--ink:#232428] [--cut:rgb(255_255_255/0.75)] [--cut-y:1px]",
  graphite:
    "[--face-1:#56575d] [--face-2:#3a3b40] [--face-3:#292a2e] [--rim-dark:#141417] [--rim-light:#b9bac2] [--ink:#f2f2f4] [--cut:rgb(0_0_0/0.8)] [--cut-y:-1px]",
  gold:
    "[--face-1:#fbe7b0] [--face-2:#dcb567] [--face-3:#b98a3a] [--rim-dark:#6d4712] [--rim-light:#fff6d8] [--ink:#3d2705] [--cut:rgb(255_246_216/0.7)] [--cut-y:1px]",
};

const grain = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='100'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.006 .85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 1.6 0 0 0 -.45'/%3E%3C/filter%3E%3Crect width='400' height='100' filter='url(%23g)'/%3E%3C/svg%3E")`;

const css = `
.metal-button {
  border: 3px solid #0000;
  color: var(--ink);
  text-shadow: 0 var(--cut-y) 0 var(--cut);
  background:
    var(--metal-face, linear-gradient(#0000, #0000) padding-box),
    linear-gradient(var(--face-1), var(--face-2) 45%, var(--face-3)) padding-box,
    var(--metal-rim, linear-gradient(#0000, #0000) border-box),
    linear-gradient(var(--rim-light) 4%, var(--rim-dark) 42%, var(--rim-dark) 58%, var(--rim-light) 96%) border-box;
  box-shadow:
    0 0 0 1px rgb(0 0 0 / 0.45),
    0 1px 0 1px rgb(255 255 255 / 0.12),
    0 10px 16px -8px rgb(0 0 0 / 0.45);
}
.metal-button::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: ${grain};
  mix-blend-mode: overlay;
  opacity: 0.75;
  pointer-events: none;
}
.metal-button svg { filter: drop-shadow(0 var(--cut-y) 0 var(--cut)); }
.metal-button:active:not([data-disabled], :disabled) {
  box-shadow:
    0 0 0 1px rgb(0 0 0 / 0.5),
    inset 0 2px 5px rgb(0 0 0 / 0.35),
    0 3px 5px -3px rgb(0 0 0 / 0.5);
}
@media (forced-colors: active) {
  .metal-button { border-color: ButtonText; }
}
`;

const REACH = 170;

const pieces = new Set<HTMLElement>();
const lights = new Map<HTMLElement, string>();
const painted = new WeakMap<HTMLElement, string>();
let frame = 0;

function gap(a: DOMRect, b: DOMRect) {
  const x = Math.max(a.left - b.right, b.left - a.right, 0);
  const y = Math.max(a.top - b.bottom, b.top - a.bottom, 0);
  return Math.hypot(x, y);
}

function reflect() {
  const sources = [...lights].map(([element, color]) => ({ color, box: element.getBoundingClientRect() }));
  const placed = [...pieces].map((piece) => ({ piece, box: piece.getBoundingClientRect() }));

  for (const { piece, box } of placed) {
    const near = sources
      .map((source) => ({ ...source, strength: Math.max(0, 1 - gap(box, source.box) / REACH) ** 1.6 }))
      .filter((source) => source.strength > 0.01 && source.box.width > 0)
      .sort((a, b) => b.strength - a.strength)
      .slice(0, 5);

    const layers = near.map(({ color, box: light, strength }) => {
      const x = light.left + light.width / 2 - box.left;
      const y = light.top + light.height / 2 - box.top;
      const dx = Math.max(-x, x - box.width, 0);
      const dy = Math.max(-y, y - box.height, 0);
      const start = Math.hypot(dx, dy);
      const end = start + 40 + strength * 110;
      const paint = (amount: number, area: string) =>
        `radial-gradient(circle ${end.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px, color-mix(in srgb, ${color} ${(strength * amount).toFixed(1)}%, transparent) ${start.toFixed(1)}px, transparent) ${area}`;
      return { rim: paint(100, "border-box"), face: paint(38, "padding-box") };
    });

    const rim = layers.map((layer) => layer.rim).join(", ");
    if (painted.get(piece) === rim) continue;
    painted.set(piece, rim);
    if (rim) {
      piece.style.setProperty("--metal-rim", rim);
      piece.style.setProperty("--metal-face", layers.map((layer) => layer.face).join(", "));
    } else {
      piece.style.removeProperty("--metal-rim");
      piece.style.removeProperty("--metal-face");
    }
  }
}

function watch() {
  reflect();
  frame = pieces.size && lights.size ? requestAnimationFrame(watch) : 0;
}

function start() {
  if (!frame) frame = requestAnimationFrame(watch);
}

export type MetalLightProps = useRender.ComponentProps<"div"> & {
  color: string;
};

export function MetalLight({ color, render, ...props }: MetalLightProps) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    lights.set(element, color);
    start();
    return () => {
      lights.delete(element);
      start();
    };
  }, [color]);

  return useRender({ defaultTagName: "div", render, ref: root, props });
}

export type MetalButtonProps = useRender.ComponentProps<"button"> & {
  metal?: keyof typeof metals;
  size?: keyof typeof sizes;
  round?: boolean;
};

export function MetalButton({
  metal = "silver",
  size = "md",
  round = false,
  className,
  children,
  render,
  ...props
}: MetalButtonProps) {
  const root = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    pieces.add(element);
    start();
    return () => {
      pieces.delete(element);
    };
  }, []);

  return useRender({
    defaultTagName: "button",
    render,
    ref: root,
    props: mergeProps<"button">(
      {
        type: render ? undefined : "button",
        className: cn(
          "metal-button relative isolate inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap no-underline outline-none select-none [&_svg]:shrink-0",
          "transition-[scale,box-shadow] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100",
          "focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-ring",
          "disabled:pointer-events-none disabled:opacity-50",
          metals[metal],
          sizes[size],
          round && "aspect-square px-0",
          className,
        ),
        children: (
          <>
            <style href="metal-button" precedence="default">
              {css}
            </style>
            {children}
          </>
        ),
      },
      props,
    ),
  });
}

export type MetalFieldProps = {
  onSend: (message: string) => Promise<unknown> | void;
  label?: string;
  placeholder?: string;
  sendLabel?: string;
  failedMessage?: string;
  metal?: MetalButtonProps["metal"];
  className?: string;
};

export function MetalField({
  onSend,
  label = "Message",
  placeholder = "Ask anything",
  sendLabel = "Send",
  failedMessage = "That didn't send. Try again.",
  metal,
  className,
}: MetalFieldProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "failed">("idle");

  async function send(event: FormEvent) {
    event.preventDefault();
    const text = message.trim();
    if (status === "sending") return;
    if (!text) {
      input.current?.focus();
      return;
    }
    setStatus("sending");
    try {
      await onSend(text);
      setMessage("");
      setStatus("idle");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <form onSubmit={send} aria-busy={status === "sending"} className={cn("w-full max-w-sm", className)}>
      <div className="flex h-16 items-center gap-2 rounded-full border border-input bg-background ps-6 pe-1.5 shadow-sm focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/40">
        <input
          ref={input}
          value={message}
          onChange={(event) => {
            setMessage(event.target.value);
            if (status === "failed") setStatus("idle");
          }}
          readOnly={status === "sending"}
          aria-label={label}
          aria-invalid={status === "failed" || undefined}
          aria-describedby={status === "failed" ? `${id}-error` : undefined}
          placeholder={placeholder}
          autoComplete="off"
          className="h-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
        />
        <MetalButton
          type="submit"
          round
          metal={metal}
          aria-label={sendLabel}
          aria-disabled={status === "sending"}
          className="aria-disabled:cursor-progress"
        >
          {status === "sending" ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true" className="animate-spin">
              <path d="M12 3a9 9 0 1 1-9 9" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 20V4m-7 7 7-7 7 7" />
            </svg>
          )}
        </MetalButton>
      </div>
      {status === "failed" ? (
        <p id={`${id}-error`} role="alert" className="mt-2 ps-6 text-sm text-destructive">
          {failedMessage}
        </p>
      ) : null}
    </form>
  );
}
