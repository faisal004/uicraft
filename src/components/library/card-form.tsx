"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentProps,
  type FormEvent,
} from "react";
import { Check, LoaderCircle, Lock } from "lucide-react";

import { cn } from "@/lib/utils";

export type CardDetails = {
  number: string;
  name: string;
  expMonth: number;
  expYear: number;
  cvc: string;
  network: string | null;
};

export type CardFormProps = {
  onSubmit: (card: CardDetails) => Promise<void> | void;
  submitLabel?: string;
  pendingLabel?: string;
  successLabel?: string;
  successMessage?: string;
  issuer?: string;
  from?: string;
  to?: string;
  duration?: number;
  className?: string;
};

type Field = "number" | "name" | "expiry" | "cvc";
type Status = "idle" | "pending" | "paid" | "error";
type Spark = { x: number; y: number; vx: number; vy: number; age: number; life: number };

const FIELDS: Field[] = ["number", "name", "expiry", "cvc"];
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/=";
const CELL = { width: 9, height: 15 };
const BLEED = 48;

const NETWORKS = [
  { name: "Visa", pattern: /^4/ },
  { name: "Mastercard", pattern: /^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/ },
  { name: "Amex", pattern: /^3[47]/ },
  { name: "Discover", pattern: /^(6011|64[4-9]|65)/ },
  { name: "RuPay", pattern: /^(60|81|82|508)/ },
];

const digitsOf = (value: string) => value.replace(/\D/g, "");
const networkOf = (digits: string) =>
  NETWORKS.find((network) => network.pattern.test(digits))?.name ?? null;
const groupsOf = (digits: string) =>
  networkOf(digits) === "Amex" ? [4, 6, 5] : [4, 4, 4, 4];
const cvcLengthOf = (digits: string) => (networkOf(digits) === "Amex" ? 4 : 3);

function group(characters: string, groups: number[]) {
  let start = 0;
  return groups
    .map((size) => characters.slice(start, (start += size)))
    .filter(Boolean)
    .join(" ");
}

function formatNumber(value: string) {
  const digits = digitsOf(value);
  return group(digits, groupsOf(digits));
}

function formatExpiry(value: string) {
  let digits = digitsOf(value);
  if (/^[2-9]/.test(digits)) digits = `0${digits}`;
  if (digits.length === 6) digits = digits.slice(0, 2) + digits.slice(4);
  return digits.length > 2 ? `${digits.slice(0, 2)} / ${digits.slice(2, 4)}` : digits;
}

function passesLuhn(digits: string) {
  const sum = [...digits].reverse().reduce((total, digit, index) => {
    const value = Number(digit) * (index % 2 ? 2 : 1);
    return total + (value > 9 ? value - 9 : value);
  }, 0);
  return sum % 10 === 0;
}

function validate(values: Record<Field, string>): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  const digits = digitsOf(values.number);
  const length = groupsOf(digits).reduce((total, size) => total + size, 0);
  if (!digits) errors.number = "Enter your card number.";
  else if (digits.length !== length || !passesLuhn(digits)) errors.number = "Check the card number.";

  if (!values.name.trim()) errors.name = "Enter the name on the card.";

  const expiry = digitsOf(values.expiry);
  const month = Number(expiry.slice(0, 2));
  const end = new Date(2000 + Number(expiry.slice(2)), month, 1);
  if (expiry.length !== 4 || month < 1 || month > 12) errors.expiry = "Use MM / YY.";
  else if (end <= new Date()) errors.expiry = "This card has expired.";

  const cvcLength = cvcLengthOf(digits);
  if (digitsOf(values.cvc).length !== cvcLength) errors.cvc = `Enter ${cvcLength} digits.`;

  return errors;
}

const easeInOut = (value: number) =>
  value < 0.5 ? 2 * value * value : 1 - (-2 * value + 2) ** 2 / 2;

function useSeam(color: string, duration: number) {
  const cardRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const seam = useRef({ progress: 0, target: 0, shimmer: false, wake: () => {} });

  useEffect(() => {
    const card = cardRef.current;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!card || !canvas || !context) return;

    const state = seam.current;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let columns = 0;
    let glyphs: string[] = [];
    let heat = new Float32Array(0);
    let sparks: Spark[] = [];
    let frame = 0;
    let last = 0;

    const randomGlyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];

    function draw() {
      if (!card || !context) return;
      const x = easeInOut(state.progress) * width;
      const moving = state.progress > 0 && state.progress < 1;

      card.style.clipPath = state.progress > 0 ? `inset(0 0 0 ${x}px)` : "";
      context.clearRect(-BLEED, -BLEED, width + BLEED * 2, height + BLEED * 2);
      if (state.progress === 0 && sparks.length === 0) return;

      context.save();
      context.beginPath();
      context.roundRect(0, 0, width, height, width * 0.045);
      context.clip();
      context.beginPath();
      context.rect(0, 0, x, height);
      context.clip();
      const vault = context.createRadialGradient(x, height / 2, 0, x, height / 2, width);
      vault.addColorStop(0, "#2a1868");
      vault.addColorStop(0.5, "#140b33");
      vault.addColorStop(1, "#0b0620");
      context.fillStyle = vault;
      context.fillRect(0, 0, width, height);
      context.font = "500 11px ui-monospace, SFMono-Regular, Menlo, monospace";
      context.textAlign = "center";
      context.textBaseline = "middle";
      glyphs.forEach((glyph, index) => {
        const warmth = heat[index];
        const tone = Math.round(143 + 112 * warmth);
        context.fillStyle = `rgb(${tone} ${tone - 16} 255 / ${0.4 + warmth * 0.6})`;
        context.fillText(
          glyph,
          ((index % columns) + 0.5) * CELL.width,
          (Math.floor(index / columns) + 0.5) * CELL.height,
        );
      });
      context.restore();

      for (const spark of sparks) {
        context.globalAlpha = 1 - spark.age / spark.life;
        context.fillStyle = spark.age / spark.life < 0.35 ? color : "#b7a6ff";
        context.fillRect(spark.x, spark.y, 1.8, 1.8);
      }
      context.globalAlpha = 1;

      if (moving) {
        const glow = context.createLinearGradient(0, -14, 0, height + 14);
        glow.addColorStop(0, "rgb(201 187 255 / 0)");
        glow.addColorStop(0.5, "#fff");
        glow.addColorStop(1, "rgb(201 187 255 / 0)");
        context.save();
        context.shadowColor = "#8f7cff";
        context.shadowBlur = 16;
        context.fillStyle = glow;
        context.fillRect(x - 1, -14, 2, height + 28);
        context.restore();
      }
    }

    function advance(elapsed: number) {
      const before = easeInOut(state.progress) * width;
      const step = (elapsed * 1000) / Math.max(1, duration);
      const distance = state.target - state.progress;
      state.progress =
        Math.abs(distance) <= step ? state.target : state.progress + Math.sign(distance) * step;
      const x = easeInOut(state.progress) * width;
      const travelled = Math.abs(x - before);

      for (let i = 0; i < Math.min(40, travelled * 3); i += 1) {
        const direction = Math.sign(x - before);
        sparks.push({
          x: before + Math.random() * (x - before),
          y: Math.random() * height,
          vx: -direction * (20 + Math.random() * 90),
          vy: (Math.random() - 0.5) * 70,
          age: 0,
          life: 0.35 + Math.random() * 0.6,
        });
      }

      for (const spark of sparks) {
        spark.age += elapsed;
        spark.x += spark.vx * elapsed;
        spark.y += spark.vy * elapsed;
      }
      sparks = sparks.filter((spark) => spark.age < spark.life);

      const cooling = Math.exp(-elapsed * 2.2);
      let warm = false;
      for (let index = 0; index < heat.length; index += 1) {
        heat[index] *= cooling;
        const left = (index % columns) * CELL.width;
        if (left >= Math.min(before, x) - CELL.width && left <= Math.max(before, x) && travelled > 0) {
          heat[index] = 0.5 + Math.random() * 0.5;
        }
        if (state.shimmer && Math.random() < elapsed * 0.25) heat[index] = 0.8;
        if (heat[index] > 0.02) {
          warm = true;
          if (Math.random() < heat[index] * 0.4) glyphs[index] = randomGlyph();
        }
      }

      return (
        state.progress !== state.target ||
        sparks.length > 0 ||
        (state.progress > 0 && (state.shimmer || warm))
      );
    }

    function tick(now: number) {
      const active = advance(Math.min(0.05, (now - last) / 1000));
      last = now;
      draw();
      frame = active ? requestAnimationFrame(tick) : 0;
    }

    state.wake = () => {
      if (reducedMotion.matches) {
        state.progress = state.target;
        draw();
        return;
      }
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };

    const observer = new ResizeObserver(() => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = card.offsetWidth;
      height = card.offsetHeight;
      canvas.width = Math.round((width + BLEED * 2) * ratio);
      canvas.height = Math.round((height + BLEED * 2) * ratio);
      context.setTransform(ratio, 0, 0, ratio, BLEED * ratio, BLEED * ratio);
      columns = Math.ceil(width / CELL.width);
      const count = columns * Math.ceil(height / CELL.height);
      glyphs = Array.from({ length: count }, randomGlyph);
      heat = new Float32Array(count);
      draw();
    });
    observer.observe(card);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      state.wake = () => {};
    };
  }, [color, duration]);

  const sweep = useCallback((target: 0 | 1, shimmer: boolean) => {
    seam.current.target = target;
    seam.current.shimmer = shimmer;
    seam.current.wake();
  }, []);

  return { cardRef, canvasRef, sweep };
}

function CardPreview({
  values,
  flipped,
  issuer,
  from,
  to,
}: {
  values: Record<Field, string>;
  flipped: boolean;
  issuer: string;
  from: string;
  to: string;
}) {
  const digits = digitsOf(values.number);
  const groups = groupsOf(digits);
  const length = groups.reduce((total, size) => total + size, 0);
  const number = group(digits.padEnd(length, "•"), groups);
  const face =
    "absolute inset-0 overflow-hidden rounded-[4.5cqw] text-white backface-hidden ring-1 ring-white/20 ring-inset";
  const background = `linear-gradient(135deg, ${from}, ${to})`;

  return (
    <div
      className={cn(
        "absolute inset-0 transition-transform duration-500 ease-[cubic-bezier(0.3,0.7,0.2,1)] transform-3d motion-reduce:transition-none",
        flipped && "rotate-y-180",
      )}
    >
      <div className={face} style={{ background }}>
        <svg
          viewBox="0 0 340 214"
          fill="none"
          stroke="currentColor"
          className="absolute inset-0 size-full"
        >
          {Array.from({ length: 16 }, (_, index) => (
            <path
              key={index}
              opacity="0.08"
              d={`M-10 ${76 + index * 9} C 60 ${40 + index * 9} 110 ${116 + index * 9} 180 ${76 + index * 9} S 290 ${40 + index * 9} 350 ${76 + index * 9}`}
            />
          ))}
          <g strokeWidth="1.6" strokeLinecap="round" opacity="0.85">
            <path d="M297 27a6 6 0 0 1 0 8M302 23a12 12 0 0 1 0 16M307 19a18 18 0 0 1 0 24" />
          </g>
          <g stroke="#5c3e0c" strokeOpacity="0.55">
            <rect x="26" y="68" width="44" height="34" rx="6" fill="#e3c06f" />
            <path d="M26 80h13M57 80h13M26 91h13M57 91h13M48 68v7M48 95v7" />
            <rect x="39" y="75" width="18" height="20" rx="4" />
          </g>
        </svg>
        <div className="absolute inset-0 bg-linear-to-br from-white/0 from-30% via-white/12 via-47% to-white/0 to-60%" />
        <p className="absolute top-[11%] left-[7.6%] text-[4.8cqw] leading-none font-bold">
          {issuer}
        </p>
        <p className="absolute top-[57%] left-[7.6%] flex font-mono text-[6.2cqw] leading-none font-semibold [text-shadow:0_1px_1px_rgb(0_0_0/0.35)]">
          {[...number].map((character, index) => (
            <span
              key={`${index}${character}`}
              className={cn(
                "inline-block w-[0.7em] text-center transition duration-200 ease-out starting:translate-y-1 starting:opacity-0 motion-reduce:transition-none",
                character === "•" && "opacity-45",
              )}
            >
              {character}
            </span>
          ))}
        </p>
        <div className="absolute inset-x-[7.6%] bottom-[10%] flex items-end justify-between gap-[4cqw] text-[3.8cqw] leading-tight">
          <p className="min-w-0 flex-1 truncate font-medium tracking-wide uppercase">
            {values.name || <span className="opacity-50">Name on card</span>}
          </p>
          <p className="font-mono tabular-nums">
            {values.expiry.replaceAll(" ", "") || <span className="opacity-50">MM/YY</span>}
          </p>
          <p className="min-w-[17cqw] text-right text-[4.4cqw] font-bold italic">
            {networkOf(digits)}
          </p>
        </div>
      </div>

      <div className={cn(face, "rotate-y-180")} style={{ background }}>
        <div className="absolute inset-x-0 top-[12%] h-[20%] bg-black/75" />
        <div className="absolute top-[45%] right-[7.6%] left-[7.6%] flex h-[17%] items-center justify-end rounded-[1cqw] bg-white/90 px-[3cqw] font-mono text-[4.8cqw] text-zinc-900 italic">
          {digitsOf(values.cvc).padEnd(cvcLengthOf(digits), "•")}
        </div>
        <p className="absolute top-[66%] right-[7.6%] text-[3cqw] opacity-70">Security code</p>
      </div>
    </div>
  );
}

function TextField({
  label,
  error,
  className,
  ...props
}: ComponentProps<"input"> & { label: string; error?: string }) {
  const id = useId();

  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 text-base tabular-nums outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-destructive/20 sm:text-sm"
        {...props}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function CardForm({
  onSubmit,
  submitLabel = "Pay now",
  pendingLabel = "Processing",
  successLabel = "Paid",
  successMessage = "Payment complete.",
  issuer = "Northwind",
  from = "#16205a",
  to = "#5a3fd0",
  duration = 1300,
  className,
}: CardFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const mounted = useRef(true);
  const [values, setValues] = useState<Record<Field, string>>({
    number: "",
    name: "",
    expiry: "",
    cvc: "",
  });
  const [checked, setChecked] = useState<Partial<Record<Field, boolean>>>({});
  const [flipped, setFlipped] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [failure, setFailure] = useState("");
  const { cardRef, canvasRef, sweep } = useSeam(to, duration);

  const errors = validate(values);
  const errorFor = (field: Field) => (checked[field] ? errors[field] : undefined);
  const digits = digitsOf(values.number);
  const locked = status === "pending" || status === "paid";

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function update(field: Field, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function updateFormatted(field: Field, format: (value: string) => string) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const input = event.currentTarget;
      const caret = input.selectionStart ?? input.value.length;
      const atEnd = caret === input.value.length;
      const digitsBefore = digitsOf(input.value.slice(0, caret)).length;
      const formatted = format(input.value);

      if (!atEnd) {
        let position = 0;
        for (let seen = 0; position < formatted.length && seen < digitsBefore; position += 1) {
          if (/\d/.test(formatted[position])) seen += 1;
        }
        input.value = formatted;
        input.setSelectionRange(position, position);
      }
      update(field, formatted);
    };
  }

  const check = (field: Field) => () => {
    if (values[field]) setChecked((current) => ({ ...current, [field]: true }));
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (locked) return;

    setFlipped(false);
    setChecked({ number: true, name: true, expiry: true, cvc: true });
    const invalid = FIELDS.find((field) => errors[field]);
    if (invalid) {
      formRef.current?.querySelector<HTMLInputElement>(`[data-field="${invalid}"]`)?.focus();
      return;
    }

    const expiry = digitsOf(values.expiry);
    setStatus("pending");
    setFailure("");
    sweep(1, true);

    try {
      await Promise.all([
        onSubmit({
          number: digits,
          name: values.name.trim(),
          expMonth: Number(expiry.slice(0, 2)),
          expYear: 2000 + Number(expiry.slice(2)),
          cvc: values.cvc,
          network: networkOf(digits),
        }),
        new Promise((resolve) => setTimeout(resolve, duration)),
      ]);
      if (!mounted.current) return;
      setStatus("paid");
      sweep(1, false);
    } catch (error) {
      if (!mounted.current) return;
      setFailure(error instanceof Error && error.message ? error.message : "Payment failed. Try again.");
      setStatus("error");
      sweep(0, false);
    }
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={submit}
      className={cn("w-full max-w-sm text-foreground", className)}
    >
      <div aria-hidden="true" className="@container relative aspect-340/214 w-full">
        <div ref={cardRef} className="absolute inset-0 perspective-[1000px]">
          <CardPreview values={values} flipped={flipped} issuer={issuer} from={from} to={to} />
        </div>
        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute max-w-none"
          style={{
            left: -BLEED,
            top: -BLEED,
            width: `calc(100% + ${BLEED * 2}px)`,
            height: `calc(100% + ${BLEED * 2}px)`,
          }}
        />
      </div>

      <fieldset disabled={locked} className="mt-6 grid grid-cols-2 gap-4">
        <legend className="sr-only">Card details</legend>
        <TextField
          label="Card number"
          data-field="number"
          className="col-span-2"
          inputMode="numeric"
          autoComplete="cc-number"
          placeholder="1234 1234 1234 1234"
          value={values.number}
          error={errorFor("number")}
          onChange={updateFormatted("number", formatNumber)}
          onBlur={check("number")}
        />
        <TextField
          label="Name on card"
          data-field="name"
          className="col-span-2"
          autoComplete="cc-name"
          placeholder="Ada Okafor"
          value={values.name}
          error={errorFor("name")}
          onChange={(event) => update("name", event.target.value)}
          onBlur={check("name")}
        />
        <TextField
          label="Expiry date"
          data-field="expiry"
          inputMode="numeric"
          autoComplete="cc-exp"
          placeholder="MM / YY"
          value={values.expiry}
          error={errorFor("expiry")}
          onChange={updateFormatted("expiry", formatExpiry)}
          onBlur={check("expiry")}
        />
        <TextField
          label="Security code"
          data-field="cvc"
          inputMode="numeric"
          autoComplete="cc-csc"
          placeholder={"•".repeat(cvcLengthOf(digits))}
          value={values.cvc}
          error={errorFor("cvc")}
          onChange={(event) =>
            update("cvc", digitsOf(event.target.value).slice(0, cvcLengthOf(digits)))
          }
          onFocus={() => setFlipped(true)}
          onBlur={() => {
            setFlipped(false);
            check("cvc")();
          }}
        />
      </fieldset>

      <button
        type="submit"
        aria-disabled={locked}
        className={cn(
          "mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-zinc-800 bg-linear-to-b from-zinc-700 via-zinc-800 to-zinc-950 px-4 text-sm font-medium text-white shadow-[0_1px_1px_rgb(0_0_0/0.08),0_2px_6px_rgb(0_0_0/0.16),inset_0_1px_0_rgb(255_255_255/0.18)] outline-none transition-[filter,transform,box-shadow] duration-150 ease-out focus-visible:ring-3 focus-visible:ring-ring/50 dark:border-zinc-700",
          locked
            ? "cursor-default"
            : "hover:brightness-110 active:translate-y-px active:scale-[0.99] motion-reduce:active:transform-none",
        )}
      >
        {status === "pending" ? (
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
        ) : status === "paid" ? (
          <Check aria-hidden="true" className="size-4 text-emerald-400" />
        ) : (
          <Lock aria-hidden="true" className="size-3.5 opacity-70" />
        )}
        {status === "pending" ? pendingLabel : status === "paid" ? successLabel : submitLabel}
      </button>

      <p
        role="status"
        className={cn(
          "mt-3 min-h-5 text-center text-sm",
          status === "error" ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {status === "error" ? failure : status === "paid" ? successMessage : null}
      </p>
    </form>
  );
}
