"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type CSSProperties, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Check, CreditCard, LoaderCircle, Percent } from "lucide-react";

import { cn } from "@/lib/utils";

const HEIGHT = 32;
const TEETH = 5;
const BLEED = 3;
const FRAY = [1.5, -1.3, 1.1, -1.7, 1.4];

const css = `
@keyframes checkout-tug {
  from { transform: rotate(4deg); }
  to { transform: rotate(9deg); }
}
@keyframes checkout-rise {
  from { transform: translateY(8px); }
}
@media (prefers-reduced-motion: no-preference) {
  .checkout-ticket[data-busy] { animation: checkout-tug 260ms ease-in-out infinite alternate; }
  .checkout-rise { animation: checkout-rise 420ms cubic-bezier(.2,1.4,.4,1); }
}
`;

function tornEdge(side: "stump" | "ticket", torn: boolean) {
  const dip = side === "stump" ? -1 : 1;
  const points: string[] = [];
  const add = (offset: number, y: number) =>
    points.push(`${side === "stump" ? `calc(100% - ${BLEED - offset}px)` : `${BLEED + offset}px`} ${y}px`);
  const pitch = HEIGHT / TEETH;

  add(dip * 3.5, 0);
  add(dip * 2.6, 2.4);
  add(0, 3.5);
  for (let tooth = 0; tooth < TEETH; tooth++) {
    const middle = (tooth + 0.5) * pitch;
    if (torn) {
      add(FRAY[tooth] * -0.4, middle - 1.2);
      add(FRAY[tooth], middle + 0.4);
    }
    if (tooth < TEETH - 1) {
      const y = (tooth + 1) * pitch;
      add(0, y - 1.3);
      add(dip * 1.3, y);
      add(0, y + 1.3);
    }
  }
  add(0, HEIGHT - 3.5);
  add(dip * 2.6, HEIGHT - 2.4);
  add(dip * 3.5, HEIGHT);

  return side === "stump"
    ? `polygon(0px 0px,${points.join(",")},0px ${HEIGHT}px)`
    : `polygon(100% 0px,${points.join(",")},100% ${HEIGHT}px)`;
}

const EDGES = {
  stump: [tornEdge("stump", false), tornEdge("stump", true)],
  ticket: [tornEdge("ticket", false), tornEdge("ticket", true)],
};

const paper = "bg-(--ticket) bg-linear-to-b from-white/25 to-transparent text-[#2b2005]";

const FLIGHT = 2400;
const TEAR = 0.13;

function flightPath(rise: number, width: number, room: number) {
  return Array.from({ length: 61 }, (_, index) => {
    const time = index / 60;
    const tear = Math.min(1, time / TEAR);
    const air = Math.max(0, (time - TEAR) / (1 - TEAR));
    const loose = Math.min(1, air * 5);
    const sway = Math.sin(air * Math.PI * 3);
    const x = sway * Math.min(room, 90) * (0.35 + air * 0.65) - air * 40;
    const y = -rise * air ** 1.35;
    const roll = (6 + 22 * tear ** 2) * (1 - loose) + Math.cos(air * Math.PI * 3) * 26 * loose;
    const flip = air ** 1.2 * 720;
    return {
      offset: time,
      transformOrigin: `${3 + (width / 2 - 3) * loose}px ${HEIGHT - (HEIGHT / 2) * loose}px`,
      transform: `translate(${x}px, ${y}px) perspective(700px) rotate(${roll}deg) rotateY(${flip}deg) scale(${1 + 0.7 * Math.sin(Math.min(1, air * 1.6) * (Math.PI / 2))})`,
    };
  });
}

type Flight = { left: number; top: number; width: number };

function FlyingTicket({ flight, label, color, onDone }: { flight: Flight; label: string; color: string; onDone: () => void }) {
  const piece = useRef<HTMLSpanElement>(null);
  const done = useRef(onDone);

  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    const { left, top, width } = flight;
    const room = Math.max(20, window.innerWidth - left - width * 1.4);
    const animation = piece.current?.animate(flightPath(top + 140, width, room), { duration: FLIGHT, fill: "both" });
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
      <span
        ref={piece}
        className="absolute block will-change-transform transform-3d"
        style={{ left: flight.left, top: flight.top, width: flight.width, height: HEIGHT }}
      >
        <span className="absolute inset-0 drop-shadow-[0_3px_4px_rgb(0_0_0/0.25)] backface-hidden">
          <span
            className={cn("flex h-full items-center rounded-r-md pl-3.5 text-[13px] font-semibold", paper)}
            style={{ clipPath: EDGES.ticket[1] }}
          >
            {label}
          </span>
        </span>
        <span className="absolute inset-0 transform-[rotateY(180deg)] drop-shadow-[0_3px_4px_rgb(0_0_0/0.25)] backface-hidden">
          <span
            className="block h-full -scale-x-100 rounded-r-md bg-[color-mix(in_oklab,var(--ticket),white_45%)]"
            style={{ clipPath: EDGES.ticket[1] }}
          />
        </span>
      </span>
    </span>,
    document.body,
  );
}

function useCount(value: number, delay: number) {
  const [shown, setShown] = useState(value);
  const current = useRef(value);

  useEffect(() => {
    const from = current.current;
    if (from === value) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now() + (still ? 0 : delay);
    let frame = requestAnimationFrame(function step(now) {
      const amount = still ? 1 : Math.min(1, Math.max(0, (now - start) / 700));
      current.current = amount === 1 ? value : from + (value - from) * (1 - (1 - amount) ** 4);
      setShown(current.current);
      if (amount < 1) frame = requestAnimationFrame(step);
    });
    const settle = setTimeout(() => {
      cancelAnimationFrame(frame);
      current.current = value;
      setShown(value);
    }, delay + 900);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
    };
  }, [value, delay]);

  return shown;
}

export type CheckoutDetails = {
  email: string;
  name: string;
  address: string;
  city: string;
  postcode: string;
};

export type CheckoutItem = { name: string; detail?: string; price: number; image?: string };

export type CheckoutDiscount = { amount: number; label: string };

export type CheckoutFormProps = {
  items: CheckoutItem[];
  onClaim: (code: string) => Promise<CheckoutDiscount> | CheckoutDiscount;
  onSubmit: (order: { details: CheckoutDetails; code: string | null }) => Promise<unknown> | void;
  defaultDetails?: Partial<CheckoutDetails>;
  defaultCode?: string;
  payment?: string;
  shipping?: number;
  currency?: string;
  locale?: string;
  claimLabel?: string;
  claimedMessage?: (discount: CheckoutDiscount) => string;
  successMessage?: string;
  ticket?: string;
  className?: string;
};

const fieldClass =
  "h-11 w-full min-w-0 bg-transparent px-3.5 text-base outline-none placeholder:text-muted-foreground focus-visible:relative focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring sm:text-sm";

export function CheckoutForm({
  items,
  onClaim,
  onSubmit,
  defaultDetails,
  defaultCode = "",
  payment,
  shipping = 0,
  currency = "USD",
  locale = "en-US",
  claimLabel = "Claim",
  claimedMessage = (discount) => `You're in. ${discount.label} applied.`,
  successMessage = "Order placed. Thank you.",
  ticket = "#ffd23f",
  className,
}: CheckoutFormProps) {
  const id = useId();
  const [details, setDetails] = useState<CheckoutDetails>({
    email: "",
    name: "",
    address: "",
    city: "",
    postcode: "",
    ...defaultDetails,
  });
  const [code, setCode] = useState(defaultCode);
  const [checking, setChecking] = useState(false);
  const [discount, setDiscount] = useState<CheckoutDiscount | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [codeError, setCodeError] = useState("");
  const [status, setStatus] = useState<"idle" | "pending" | "done">("idle");
  const [failure, setFailure] = useState("");
  const field = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const remove = useRef<HTMLButtonElement>(null);
  const refocus = useRef<"input" | "remove" | null>(null);

  const claimed = discount !== null;
  const locked = status !== "idle";
  const subtotal = items.reduce((sum, item) => sum + item.price, 0);
  const total = Math.max(0, subtotal + shipping - (discount?.amount ?? 0));
  const shownTotal = useCount(total, 250);
  const format = new Intl.NumberFormat(locale, { style: "currency", currency });
  const money = (value: number) => format.format(value);

  useEffect(() => {
    if (refocus.current === "remove") remove.current?.focus({ preventScroll: true });
    if (refocus.current === "input") input.current?.focus({ preventScroll: true });
    refocus.current = null;
  }, [claimed]);

  async function claim() {
    if (checking || claimed || locked) return;
    const value = code.trim().toUpperCase();
    if (!value) {
      setCodeError("Enter a code first.");
      input.current?.focus();
      return;
    }
    setCode(value);
    setCodeError("");
    setChecking(true);
    try {
      const result = await onClaim(value);
      refocus.current = "remove";
      const place = button.current?.getBoundingClientRect();
      if (place && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setFlight({ left: place.left, top: place.top + (place.height - HEIGHT) / 2, width: place.width });
      }
      setDiscount(result);
    } catch (reason) {
      setCodeError(reason instanceof Error && reason.message ? reason.message : "That code didn't work. Try another one.");
      input.current?.focus();
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        field.current?.animate(
          { transform: ["none", "translateX(-5px)", "translateX(4px)", "translateX(-2px)", "none"] },
          { duration: 300, easing: "ease-out" },
        );
      }
    } finally {
      setChecking(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (locked || checking) return;
    if (!claimed && code.trim() && !codeError) {
      await claim();
      return;
    }
    setStatus("pending");
    setFailure("");
    try {
      await onSubmit({ details, code: claimed ? code : null });
      setStatus("done");
    } catch (reason) {
      setFailure(reason instanceof Error && reason.message ? reason.message : "Could not place the order. Try again.");
      setStatus("idle");
    }
  }

  const detail = (key: keyof CheckoutDetails, label: string, more?: ComponentProps<"input">) => (
    <input
      name={key}
      aria-label={label}
      placeholder={label}
      value={details[key]}
      onChange={(event) => setDetails((current) => ({ ...current, [key]: event.target.value }))}
      readOnly={locked}
      required
      {...more}
      className={cn(fieldClass, more?.className)}
    />
  );

  return (
    <form
      onSubmit={submit}
      aria-label="Checkout"
      className={cn(
        "@container w-full max-w-3xl rounded-3xl border bg-card text-left text-card-foreground shadow-sm",
        className,
      )}
      style={{ "--ticket": ticket } as CSSProperties}
    >
      <style href="checkout-form" precedence="default">
        {css}
      </style>

      {flight && (
        <FlyingTicket flight={flight} label={claimLabel} color={ticket} onDone={() => setFlight(null)} />
      )}

      <div className="grid gap-8 p-5 @md:p-7 @xl:grid-cols-2 @3xl:gap-10">
        <div className="grid content-start gap-6">
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-medium">Contact</legend>
            <div className="rounded-xl border">
              {detail("email", "Email", { type: "email", autoComplete: "email", className: "rounded-xl" })}
            </div>
          </fieldset>
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-medium">Deliver to</legend>
            <div className="divide-y rounded-xl border">
              {detail("name", "Full name", { autoComplete: "name", className: "rounded-t-xl" })}
              {detail("address", "Address", { autoComplete: "street-address" })}
              <div className="grid grid-cols-2 divide-x">
                {detail("city", "City", { autoComplete: "address-level2", className: "rounded-bl-xl" })}
                {detail("postcode", "Postcode", { autoComplete: "postal-code", className: "rounded-br-xl" })}
              </div>
            </div>
          </fieldset>
          {payment && (
            <div>
              <p className="mb-2 text-sm font-medium">Pay with</p>
              <p className="flex h-11 items-center gap-2.5 rounded-xl border px-3.5 text-sm">
                <CreditCard aria-hidden="true" className="size-4 text-muted-foreground" />
                {payment}
              </p>
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col">
          <h2 className="text-sm font-medium">Your order</h2>
          <ul className="mt-3 grid gap-3">
            {items.map((item) => (
              <li key={item.name} className="flex items-center gap-3 text-sm">
                {item.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.image} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{item.name}</p>
                  {item.detail && <p className="text-muted-foreground">{item.detail}</p>}
                </div>
                <p className="tabular-nums">{money(item.price)}</p>
              </li>
            ))}
          </ul>

          <div className="mt-6">
            <label htmlFor={`${id}-code`} className="text-sm font-medium">
              Discount code
            </label>
            <div
              ref={field}
              className={cn(
                "relative mt-2 flex h-12 items-center rounded-xl border pr-2 has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring",
                codeError && "border-destructive",
              )}
            >
              <input
                ref={input}
                id={`${id}-code`}
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  setCodeError("");
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  void claim();
                }}
                readOnly={checking || claimed || locked}
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                maxLength={32}
                aria-invalid={codeError ? true : undefined}
                aria-describedby={`${id}-code-note`}
                className="h-full min-w-0 flex-1 rounded-xl bg-transparent px-3.5 font-mono text-base font-medium tracking-wide uppercase outline-none sm:text-sm"
              />

              <span
                aria-hidden="true"
                className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-l-md pr-1", paper)}
                style={{ clipPath: EDGES.stump[claimed ? 1 : 0] }}
              >
                {claimed ? (
                  <Check className="checkout-rise size-4" strokeWidth={3} />
                ) : (
                  <Percent className="size-3.5" strokeWidth={2.5} />
                )}
              </span>

              <div
                className={cn(
                  "-ml-1.5 grid shrink-0",
                  claimed
                    ? "ml-0 grid-cols-[0fr] transition-[grid-template-columns,margin] delay-700 duration-500 ease-out motion-reduce:transition-none"
                    : "grid-cols-[1fr]",
                )}
              >
                <button
                  ref={button}
                  type="button"
                  onClick={claim}
                  aria-disabled={checking || locked || undefined}
                  aria-busy={checking || undefined}
                  className={cn(
                    "group flex h-12 min-w-0 cursor-pointer items-center outline-none aria-disabled:cursor-default",
                    locked && !claimed && "pointer-events-none opacity-40",
                    claimed && "invisible overflow-hidden",
                  )}
                >
                  <span
                    data-busy={checking || undefined}
                    className="checkout-ticket block origin-[3px_100%] rounded-r-md transition-transform duration-200 ease-out group-hover:rotate-4 group-focus-visible:ring-2 group-focus-visible:ring-ring group-active:rotate-8 motion-reduce:transition-none motion-reduce:group-hover:rotate-0 motion-reduce:group-active:rotate-0"
                  >
                    <span
                      className={cn("flex h-8 items-center rounded-r-md pr-3 pl-3.5 text-[13px] font-semibold", paper)}
                      style={{ clipPath: EDGES.ticket[0] }}
                    >
                      {claimLabel}
                    </span>
                  </span>
                </button>
              </div>
            </div>

            <div id={`${id}-code-note`} aria-live="polite" className="mt-2 min-h-5 text-sm">
              {codeError && <p className="text-destructive">{codeError}</p>}
              {discount && (
                <p className="checkout-rise flex justify-between gap-3">
                  <span className="font-medium text-emerald-700 dark:text-emerald-400">{claimedMessage(discount)}</span>
                  {!locked && (
                    <button
                      ref={remove}
                      type="button"
                      aria-label="Remove discount code"
                      onClick={() => {
                        refocus.current = "input";
                        setDiscount(null);
                      }}
                      className="cursor-pointer rounded text-muted-foreground underline underline-offset-3 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      Remove
                    </button>
                  )}
                </p>
              )}
            </div>
          </div>

          <dl className="mt-4 border-t pt-4 text-sm tabular-nums">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd>{money(subtotal)}</dd>
            </div>
            <div className="mt-2 flex justify-between">
              <dt className="text-muted-foreground">Shipping</dt>
              <dd>{shipping ? money(shipping) : "Free"}</dd>
            </div>
            <div
              inert={!claimed}
              className={cn(
                "grid",
                claimed ? "checkout-rise grid-rows-[1fr]" : "grid-rows-[0fr]",
              )}
            >
              <div className="flex justify-between overflow-hidden text-emerald-700 dark:text-emerald-400">
                <dt className="pt-2">{discount?.label ?? "Discount"}</dt>
                <dd className="pt-2">{money(-(discount?.amount ?? 0))}</dd>
              </div>
            </div>
            <div className="mt-4 flex items-baseline justify-between border-t pt-4">
              <dt className="text-base font-medium">Total</dt>
              <dd className="text-2xl font-semibold tracking-tight">
                <span aria-hidden="true">{money(shownTotal)}</span>
                <span className="sr-only">{money(total)}</span>
              </dd>
            </div>
          </dl>

          <button
            type="submit"
            aria-disabled={locked || checking || undefined}
            className="mt-5 inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground tabular-nums outline-none transition-[scale,opacity] duration-150 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card active:scale-[0.985] aria-disabled:pointer-events-none motion-reduce:transition-none"
          >
            {status === "pending" && (
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
            )}
            {status === "done" && <Check aria-hidden="true" className="size-4" />}
            {status === "done" ? "Paid" : status === "pending" ? "Processing" : `Pay ${money(total)}`}
          </button>
          <p role="status" className={cn("mt-3 text-center text-sm empty:hidden", failure && "text-destructive")}>
            {failure || (status === "done" ? successMessage : "")}
          </p>
        </div>
      </div>
    </form>
  );
}
