"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Check, LoaderCircle } from "lucide-react";

import { cn } from "@/lib/utils";

const TEETH = 13;
const BLEED = 4;
const NOTCH = 9;
const HOLE = 1.9;
const FRAY = [2, -2.4, 1.5, -1.8, 2.6, -1.4, 1.9, -2.6];
const FLIGHT = 2600;
const TEAR = 0.16;

const css = `
@keyframes coupon-tug {
  from { transform: rotate(1deg); }
  to { transform: rotate(3deg); }
}
@keyframes coupon-settle {
  from { transform: scale(0.9); }
}
@media (prefers-reduced-motion: no-preference) {
  .coupon-stub[data-busy] { animation: coupon-tug 240ms ease-in-out infinite alternate; }
  .coupon-settle { animation: coupon-settle 480ms cubic-bezier(.2,1.5,.4,1); }
}
`;

function seam(side: "body" | "stub", torn: boolean) {
  const dip = side === "body" ? -1 : 1;
  const arc = [0, 0.38, 0.71, 0.92, 1];
  const points: string[] = [];
  const add = (offset: number, percent: number, shift: number) => {
    const x = side === "body" ? `calc(100% - ${BLEED - offset}px)` : `${BLEED + offset}px`;
    points.push(`${x} calc(${percent}% + ${shift}px)`);
  };

  arc.forEach((y, index) => add(dip * arc[4 - index] * NOTCH, 0, y * NOTCH));
  for (let tooth = 0; tooth < TEETH; tooth++) {
    const at = (part: number) => ((tooth + part) / TEETH) * 100;
    if (torn && tooth > 0 && tooth < TEETH - 1) {
      const fray = FRAY[tooth % FRAY.length];
      add(fray * -0.3, at(0.32), 0);
      add(fray, at(0.5), 0);
      add(fray * 0.3, at(0.7), 0);
    }
    if (tooth < TEETH - 1) {
      [-1, -0.7, 0, 0.7, 1].forEach((y) => add(dip * Math.sqrt(1 - y * y) * HOLE, at(1), y * HOLE));
    }
  }
  [...arc].reverse().forEach((y, index) => add(dip * arc[index] * NOTCH, 100, -y * NOTCH));

  return side === "body"
    ? `polygon(0% 0%,${points.join(",")},0% 100%)`
    : `polygon(100% 0%,${points.join(",")},100% 100%)`;
}

const EDGES = {
  body: [seam("body", false), seam("body", true)],
  stub: [seam("stub", false), seam("stub", true)],
};

type Flight = { left: number; top: number; width: number; height: number };

function flightPath({ left, top, width, height }: Flight) {
  const rise = top + height * 1.6 + 60;
  const room = Math.min(110, Math.max(24, window.innerWidth - left - width * 1.3));
  return Array.from({ length: 61 }, (_, index) => {
    const time = index / 60;
    const tear = Math.min(1, time / TEAR);
    const air = Math.max(0, (time - TEAR) / (1 - TEAR));
    const loose = Math.min(1, air * 4);
    const x = Math.sin(air * Math.PI * 2.5) * room * (0.4 + air * 0.6);
    const y = -rise * air ** 1.5;
    const roll = (2 + 13 * tear ** 2) * (1 - loose) + Math.cos(air * Math.PI * 2.5) * 20 * loose;
    return {
      offset: time,
      transformOrigin: `${BLEED + (width / 2 - BLEED) * loose}px ${height - (height / 2) * loose}px`,
      transform: `translate(${x}px, ${y}px) perspective(900px) rotate(${roll}deg) rotateY(${air ** 1.2 * 540}deg)`,
    };
  });
}

const stubClass =
  "flex h-full flex-col items-center justify-center gap-1.5 rounded-r-2xl bg-(--ticket) bg-linear-to-b from-white/25 to-transparent pl-2 text-sm font-semibold text-[#1d1a12] @sm:text-base";

function FlyingStub({ flight, label, color, onDone }: { flight: Flight; label: string; color: string; onDone: () => void }) {
  const piece = useRef<HTMLSpanElement>(null);
  const done = useRef(onDone);

  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    const animation = piece.current?.animate(flightPath(flight), { duration: FLIGHT, fill: "both" });
    const land = setTimeout(() => done.current(), FLIGHT + 100);
    return () => {
      clearTimeout(land);
      animation?.cancel();
    };
  }, [flight]);

  return createPortal(
    <span
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-100 overflow-hidden"
      style={{ "--ticket": color } as CSSProperties}
    >
      <span ref={piece} className="absolute block will-change-transform transform-3d" style={flight}>
        <span className="absolute inset-0 drop-shadow-[0_6px_8px_rgb(0_0_0/0.22)] backface-hidden">
          <span className={stubClass} style={{ clipPath: EDGES.stub[1] }}>
            <ArrowRight className="size-5" />
            {label}
          </span>
        </span>
        <span className="absolute inset-0 transform-[rotateY(180deg)] drop-shadow-[0_6px_8px_rgb(0_0_0/0.22)] backface-hidden">
          <span
            className="block h-full -scale-x-100 rounded-r-2xl bg-[color-mix(in_oklab,var(--ticket),white_50%)]"
            style={{ clipPath: EDGES.stub[1] }}
          />
        </span>
      </span>
    </span>,
    document.body,
  );
}

export type CouponTicketProps = {
  title: string;
  onClaim: (code: string) => Promise<unknown> | void;
  description?: string;
  defaultCode?: string;
  defaultClaimed?: boolean;
  label?: string;
  hint?: string;
  claimLabel?: string;
  claimedLabel?: string;
  claimedMessage?: string;
  ticket?: string;
  className?: string;
};

export function CouponTicket({
  title,
  onClaim,
  description,
  defaultCode = "",
  defaultClaimed = false,
  label = "Discount code",
  hint,
  claimLabel = "Claim",
  claimedLabel = "You're in",
  claimedMessage = "Discount applied.",
  ticket = "#ffd23f",
  className,
}: CouponTicketProps) {
  const id = useId();
  const [code, setCode] = useState(defaultCode);
  const [status, setStatus] = useState<"idle" | "checking" | "claimed">(defaultClaimed ? "claimed" : "idle");
  const [error, setError] = useState("");
  const [flight, setFlight] = useState<Flight | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const stub = useRef<HTMLButtonElement>(null);
  const slot = useRef<HTMLParagraphElement>(null);
  const moveFocus = useRef(false);

  const checking = status === "checking";
  const claimed = status === "claimed";

  useEffect(() => {
    if (claimed && moveFocus.current) slot.current?.focus({ preventScroll: true });
    moveFocus.current = false;
  }, [claimed]);

  async function claim(event: FormEvent) {
    event.preventDefault();
    if (status !== "idle") return;
    const value = code.trim().toUpperCase();
    if (!value) {
      setError("Enter a code first.");
      input.current?.focus();
      return;
    }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setCode(value);
    setError("");
    setStatus("checking");
    try {
      await onClaim(value);
      const place = stub.current?.getBoundingClientRect();
      if (place && !still) {
        setFlight({ left: place.left, top: place.top, width: place.width, height: place.height });
      }
      moveFocus.current = true;
      setStatus("claimed");
    } catch (reason) {
      setStatus("idle");
      setError(reason instanceof Error && reason.message ? reason.message : "That code didn't work. Try another one.");
      input.current?.focus();
      if (!still) {
        card.current?.animate(
          { transform: ["none", "translateX(-6px)", "translateX(5px)", "translateX(-3px)", "none"] },
          { duration: 320, easing: "ease-out" },
        );
      }
    }
  }

  return (
    <form
      noValidate
      onSubmit={claim}
      aria-label={title}
      className={cn("@container w-full max-w-lg text-left", className)}
      style={{ "--ticket": ticket } as CSSProperties}
    >
      <style href="coupon-ticket" precedence="default">
        {css}
      </style>
      {flight && <FlyingStub flight={flight} label={claimLabel} color={ticket} onDone={() => setFlight(null)} />}

      <div
        ref={card}
        className="relative grid grid-cols-[minmax(0,1fr)_5.5rem] drop-shadow-[0_6px_10px_rgb(0_0_0/0.12)] @sm:grid-cols-[minmax(0,1fr)_8rem]"
      >
        <div
          className="rounded-l-2xl bg-(--ticket) bg-linear-to-b from-white/25 to-transparent p-4 pb-2 text-[#1d1a12] @sm:p-6 @sm:pb-3"
          style={{ clipPath: EDGES.body[claimed ? 1 : 0] }}
        >
          <p className="text-3xl leading-none font-semibold tracking-tighter text-balance break-words @sm:text-5xl">
            {title}
          </p>
          {description && <p className="mt-2 text-sm text-pretty opacity-80">{description}</p>}

          <label htmlFor={`${id}-code`} className="sr-only">
            {label}
          </label>
          <div className="relative mt-5 @sm:mt-6 @sm:max-w-64">
            <input
              ref={input}
              id={`${id}-code`}
              value={code}
              placeholder={label}
              onChange={(event) => {
                setCode(event.target.value);
                setError("");
              }}
              readOnly={status !== "idle"}
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              maxLength={32}
              aria-invalid={error ? true : undefined}
              aria-describedby={`${id}-note`}
              className="h-11 w-full rounded-xl bg-white/50 px-3 font-mono text-base font-medium uppercase outline-none placeholder:font-sans placeholder:text-sm placeholder:normal-case placeholder:text-[#1d1a12]/70 focus-visible:ring-2 focus-visible:ring-[#1d1a12] aria-invalid:ring-2 aria-invalid:ring-[#a3121f] @sm:px-3.5 @sm:tracking-wide"
            />
          </div>
          <p
            id={`${id}-note`}
            aria-live="polite"
            className={cn("mt-2 min-h-5 text-[13px] leading-5", error && "font-medium text-[#8f0f1b]")}
          >
            {error || (claimed ? claimedMessage : hint)}
          </p>
        </div>

        <div className="relative -ml-2">
          <button
            ref={stub}
            type="submit"
            aria-disabled={checking || undefined}
            aria-busy={checking || undefined}
            className={cn(
              "group h-full w-full cursor-pointer outline-none aria-busy:cursor-default",
              claimed && "invisible",
            )}
          >
            <span
              data-busy={checking || undefined}
              className="coupon-stub relative block h-full origin-[4px_100%] rounded-r-2xl transition-transform duration-250 ease-out group-hover:rotate-1 group-active:rotate-3 motion-reduce:transition-none motion-reduce:group-hover:rotate-0 motion-reduce:group-active:rotate-0"
            >
              <span className={stubClass} style={{ clipPath: EDGES.stub[0] }}>
                {checking ? (
                  <LoaderCircle aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />
                ) : (
                  <ArrowRight
                    aria-hidden="true"
                    className="size-5 transition-transform duration-250 group-hover:translate-x-1 motion-reduce:transition-none"
                  />
                )}
                <span className="rounded-md px-1.5 py-0.5 group-focus-visible:ring-2 group-focus-visible:ring-[#1d1a12]">
                  {claimLabel}
                </span>
              </span>
            </span>
          </button>
          {claimed && (
            <p
              ref={slot}
              tabIndex={-1}
              className="absolute inset-y-0 right-0 left-4 grid place-content-center justify-items-center gap-2 rounded-r-2xl border border-l-0 border-dashed border-foreground/30 px-1 text-center text-sm font-medium text-foreground outline-none"
            >
              <span className="coupon-settle grid size-9 place-items-center rounded-full bg-emerald-600 text-white">
                <Check aria-hidden="true" className="size-5" strokeWidth={2.5} />
              </span>
              {claimedLabel}
            </p>
          )}
        </div>
      </div>
    </form>
  );
}
