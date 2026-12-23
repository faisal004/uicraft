"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Check, LoaderCircle } from "lucide-react";

import { cn } from "@/lib/utils";

const TEETH = 18;
const FRAY = [-2.4, 2.8, -1.7, 2.2, -3, 1.6, -2.2, 3, -1.9, 2.5];
const BLEED = 4;
const NOTCH = 9;
const HOLE = 2.2;
const SLOPE = 0.09;
const TILT = (Math.atan(SLOPE) * 180) / Math.PI;
const TUG = 0.14;

const css = `
@keyframes coupon-fall {
  0% { transform: translateY(${SLOPE * 50}cqw) rotate(0deg) rotateX(0deg) skewY(${-TILT}deg); animation-timing-function: cubic-bezier(.3,0,.7,.6); }
  45% { transform: translateY(5rem) rotate(-7deg) rotateX(-80deg) skewY(0deg); animation-timing-function: cubic-bezier(.3,.5,.4,1); }
  80% { transform: translateY(.75rem) rotate(-.8deg) rotateX(-186deg) skewY(0deg); animation-timing-function: ease-in-out; }
  100% { transform: translateY(1rem) rotate(-1.5deg) rotateX(-180deg) skewY(0deg); }
}
@keyframes coupon-stamp {
  0% { opacity: 0; transform: rotate(-4deg) scale(2.4); }
  70% { opacity: 1; transform: rotate(-11deg) scale(.94); }
  100% { transform: rotate(-10deg) scale(1); }
}
.coupon-stub { transform: translateY(1rem) rotate(-1.5deg) rotateX(-180deg); }
.coupon-stamp { transform: rotate(-10deg); }
@media (prefers-reduced-motion: no-preference) {
  .coupon-stub[data-fresh] { animation: coupon-fall 900ms backwards; }
  .coupon-stamp[data-fresh] { animation: coupon-stamp 280ms cubic-bezier(.5,0,.8,.6) 320ms backwards; }
}
`;

type Side = "body" | "stub" | "back";

function outline(side: Side, torn: number) {
  const dip = side === "body" ? -1 : 1;
  const points: string[] = [];
  const add = (percent: number, x: number, offset: number) => {
    const y =
      side === "stub" ? `${BLEED + offset}px` : `calc(100% - ${BLEED + (side === "body" ? -offset : offset)}px)`;
    points.push(`calc(${percent}% + ${x}px) ${y}`);
  };
  const arc = [0, 0.38, 0.71, 0.92, 1];

  arc.forEach((x, index) => add(0, x * NOTCH, dip * arc[4 - index] * NOTCH));
  for (let tooth = 0; tooth < TEETH; tooth++) {
    const at = (part: number) => ((tooth + part) / TEETH) * 100;
    if (tooth < torn) {
      const fray = FRAY[tooth % FRAY.length];
      add(at(0.3), 0, fray * -0.3);
      add(at(0.48), 0, fray);
      add(at(0.7), 0, fray * 0.35);
    }
    if (tooth < TEETH - 1) {
      [-1, -0.7, 0, 0.7, 1].forEach((x) => add(at(1), x * HOLE, dip * Math.sqrt(1 - x * x) * HOLE));
    }
  }
  [...arc].reverse().forEach((x, index) => add(100, -x * NOTCH, dip * arc[index] * NOTCH));

  return side === "stub"
    ? `polygon(${points.join(",")},100% 100%,0% 100%)`
    : `polygon(0% 0%,100% 0%,${points.reverse().join(",")})`;
}

function barcode(text: string) {
  let seed = 7;
  for (const letter of text) seed = (seed * 31 + letter.charCodeAt(0)) % 100003;
  let x = 0;
  let path = "";
  while (x < 92) {
    seed = (seed * 137 + 91) % 100003;
    const width = 1 + (seed % 3);
    path += `M${x} 0h${width}v28h-${width}z`;
    x += width + 1 + (Math.floor(seed / 7) % 3);
  }
  return path;
}

function createPaperSound() {
  let context: AudioContext | null = null;
  let noise: AudioBuffer | null = null;

  function burst(delay: number, frequency: number, volume: number, length: number, type: BiquadFilterType = "bandpass") {
    if (!context || !noise) return;
    const at = context.currentTime + delay;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = noise;
    filter.type = type;
    filter.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(gain).connect(context.destination);
    source.start(at, Math.random() * 0.8, length + 0.02);
  }

  return {
    unlock() {
      if (!context) {
        context = new AudioContext();
        noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      if (context.state === "suspended") void context.resume();
    },
    snap() {
      for (let i = 0; i < 3; i++) burst(i * 0.009, 1800 + Math.random() * 3000, 0.12 + Math.random() * 0.08, 0.04);
    },
    stamp(delay: number) {
      burst(delay, 380, 0.7, 0.13, "lowpass");
    },
  };
}

const paperSound = createPaperSound();

export type CouponTicketProps = {
  onClaim: (code: string) => Promise<unknown> | void;
  title: string;
  description?: string;
  issuer?: string;
  terms?: string;
  label?: string;
  hint?: string;
  claimLabel?: string;
  pendingLabel?: string;
  claimedLabel?: string;
  claimedMessage?: ReactNode;
  defaultClaimed?: string;
  paper?: string;
  accent?: string;
  duration?: number;
  sound?: boolean;
  className?: string;
};

export function CouponTicket({
  onClaim,
  title,
  description,
  issuer,
  terms,
  label = "Discount code",
  hint,
  claimLabel = "Claim",
  pendingLabel = "Checking",
  claimedLabel = "Claimed",
  claimedMessage = "Discount applied to your order.",
  defaultClaimed,
  paper = "#f6e5b5",
  accent = "#f3bd63",
  duration = 700,
  sound = false,
  className,
}: CouponTicketProps) {
  const id = useId();
  const [code, setCode] = useState(defaultClaimed ?? "");
  const [error, setError] = useState("");
  const [status, setStatus] = useState<"idle" | "pending" | "claimed">(defaultClaimed ? "claimed" : "idle");
  const [fresh, setFresh] = useState(false);
  const [progress, setProgress] = useState(defaultClaimed ? 1 : 0);
  const ticket = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const receipt = useRef<HTMLDivElement>(null);
  const position = useRef(progress);
  const frame = useRef(0);
  const mounted = useRef(false);

  const pending = status === "pending";
  const claimed = status === "claimed";
  const torn = Math.floor(progress * TEETH);
  const tip = progress === 1 ? 100 : ((torn + (progress * TEETH - torn) * 0.3) / TEETH) * 100;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelAnimationFrame(frame.current);
    };
  }, []);

  useEffect(() => {
    if (fresh) receipt.current?.focus({ preventScroll: true });
  }, [fresh]);

  function tear(to: number, time: number) {
    cancelAnimationFrame(frame.current);
    const from = position.current;
    const start = performance.now();
    return new Promise<void>((resolve) => {
      const step = (now: number) => {
        const amount = time > 0 ? Math.min(1, Math.max(0, (now - start) / time)) : 1;
        const next = amount === 1 ? to : from + (to - from) * amount;
        if (sound && Math.floor(next * TEETH) > Math.floor(position.current * TEETH)) paperSound.snap();
        position.current = next;
        setProgress(next);
        if (amount < 1) frame.current = requestAnimationFrame(step);
        else resolve();
      };
      frame.current = requestAnimationFrame(step);
    });
  }

  function refuse(message: string) {
    setError(message);
    input.current?.focus();
  }

  async function claim(event: FormEvent) {
    event.preventDefault();
    if (status !== "idle") return;
    const value = code.trim().toUpperCase();
    if (!value) {
      refuse("Enter a code first.");
      return;
    }

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (sound) paperSound.unlock();
    setError("");
    setCode(value);
    setStatus("pending");
    if (!still) void tear(TUG, 220);

    try {
      await onClaim(value);
    } catch (reason) {
      if (!mounted.current) return;
      setStatus("idle");
      refuse(reason instanceof Error && reason.message ? reason.message : "That code didn't work. Try another one.");
      if (still) return;
      void tear(0, 160);
      ticket.current?.animate(
        { transform: ["none", "translateX(-7px)", "translateX(6px)", "translateX(-4px)", "translateX(2px)", "none"] },
        { duration: 380, easing: "ease-out" },
      );
      return;
    }

    if (!mounted.current) return;
    await tear(1, still ? 0 : duration);
    if (sound) paperSound.stamp(still ? 0 : 0.5);
    setStatus("claimed");
    setFresh(true);
  }

  const face = (copy: boolean) => (
    <div
      className="bg-(--coupon-accent) px-4 pt-7 pb-4 @xs:px-6 [border-radius:0_0_1rem_1rem]"
      style={{ clipPath: outline("stub", torn) }}
    >
      <label htmlFor={copy ? undefined : `${id}-code`} className="text-xs font-semibold">
        {label}
      </label>
      <div className="mt-1.5 flex gap-2">
        <input
          ref={copy ? undefined : input}
          id={copy ? undefined : `${id}-code`}
          name={copy ? undefined : "code"}
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            setError("");
          }}
          readOnly={copy || pending}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          maxLength={32}
          aria-invalid={error ? true : undefined}
          aria-describedby={!copy && (error || hint) ? `${id}-note` : undefined}
          className="h-11 min-w-0 flex-1 rounded-lg border border-(--coupon-ink)/55 bg-white/50 px-3 font-mono text-base font-semibold uppercase outline-none @xs:tracking-wider not-read-only:focus-visible:ring-2 focus-visible:ring-(--coupon-ink) aria-invalid:border-[#8c1622]"
        />
        <button
          type="submit"
          aria-disabled={pending || undefined}
          className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-(--coupon-ink) px-4 text-sm font-semibold text-white outline-none transition-[scale,opacity] duration-150 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-(--coupon-ink) focus-visible:ring-offset-2 focus-visible:ring-offset-(--coupon-accent) active:scale-[0.97] aria-disabled:pointer-events-none motion-reduce:transition-none"
        >
          {status !== "idle" && <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
          {status !== "idle" ? pendingLabel : claimLabel}
        </button>
      </div>
      <p
        id={copy ? undefined : `${id}-note`}
        role={copy ? undefined : "alert"}
        className={cn("mt-2 min-h-4 text-xs leading-4", error && "font-semibold text-[#8c1622]")}
      >
        {error || hint}
      </p>
    </div>
  );

  return (
    <div
      className={cn("@container w-full max-w-sm pb-4 text-(--coupon-ink)", className)}
      style={{ "--coupon-paper": paper, "--coupon-accent": accent, "--coupon-ink": "#342437" } as CSSProperties}
    >
      <style href="coupon-ticket" precedence="default">
        {css}
      </style>

      <div ref={ticket} className="drop-shadow-[0_5px_7px_rgb(23_12_23/0.2)]">
        <div
          className="relative rounded-t-2xl bg-(--coupon-paper) p-3 pb-5"
          style={{ clipPath: outline("body", torn) }}
        >
          <div className="rounded-md border border-(--coupon-ink)/45">
            {(issuer || terms) && (
              <div className="flex justify-between gap-4 border-b border-(--coupon-ink)/45 px-3 py-2 font-mono text-[11px] font-semibold tracking-wide uppercase">
                <span>{issuer}</span>
                <span className="text-right">{terms}</span>
              </div>
            )}
            <div className="flex items-end justify-between gap-4 px-3 pt-5 pb-4">
              <div className="min-w-0">
                <p className="font-[Georgia,serif] text-4xl leading-none font-bold tracking-tighter text-balance break-words @xs:text-5xl">
                  {title}
                </p>
                {description && <p className="mt-2.5 text-sm">{description}</p>}
              </div>
              <svg aria-hidden="true" viewBox="0 0 96 28" className="mb-1 hidden h-8 w-20 shrink-0 @xs:block" preserveAspectRatio="none">
                <path d={barcode(title)} fill="currentColor" />
              </svg>
            </div>
          </div>
          {claimed && (
            <span
              aria-hidden="true"
              data-fresh={fresh || undefined}
              className="coupon-stamp absolute right-5 bottom-9 rounded-md border-[3px] border-[#b3202c] bg-(--coupon-paper)/80 px-3 py-1 text-xl font-black tracking-widest text-[#b3202c] uppercase"
            >
              {claimedLabel}
            </span>
          )}
        </div>

        <div className="relative -mt-2 perspective-[900px]">
          <form
            noValidate
            onSubmit={claim}
            inert={claimed}
            className={cn(claimed && "invisible")}
            style={{ clipPath: progress > 0 ? `inset(-1rem -1rem -1rem ${tip}%)` : undefined }}
          >
            {face(false)}
          </form>

          {progress > 0 && !claimed && (
            <div
              aria-hidden="true"
              inert
              className="absolute inset-0"
              style={{
                clipPath: `inset(-1rem ${100 - tip}% -1rem -1rem)`,
                transformOrigin: `${tip}% 0`,
                transform: `skewY(${-TILT}deg)`,
              }}
            >
              {face(true)}
              <div
                className="absolute inset-y-0 w-5 bg-linear-to-r from-transparent to-black/15"
                style={{ right: `${100 - tip}%`, clipPath: "inset(12px 0 0 0)" }}
              />
            </div>
          )}

          {claimed && (
            <div data-fresh={fresh || undefined} className="coupon-stub absolute inset-0 transform-3d">
              <div aria-hidden="true" inert className="absolute inset-0 backface-hidden">
                {face(true)}
              </div>
              <div className="absolute inset-0 transform-[rotateX(180deg)] backface-hidden">
                <div
                  ref={receipt}
                  tabIndex={-1}
                  className="flex h-full items-center gap-3.5 rounded-t-2xl px-4 @xs:px-6 bg-[color-mix(in_oklab,var(--coupon-accent),white_45%)] pb-2 outline-none"
                  style={{ clipPath: outline("back", TEETH) }}
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-(--coupon-ink) text-white">
                    <Check aria-hidden="true" className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-mono text-base font-bold tracking-wider break-all">
                      {code}
                      <span className="sr-only"> {claimedLabel}</span>
                    </p>
                    <div className="mt-0.5 text-sm">{claimedMessage}</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
