"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { cn } from "@/lib/utils";

const alphabet = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:.,-/&'!?";

const glyphScale: Record<string, number> = {
  W: 0.57,
  M: 0.65,
  "&": 0.74,
  "1": 1,
  I: 1,
  ":": 1,
  ".": 1,
  ",": 1,
  "'": 1,
  "!": 1,
  "-": 1,
  "/": 1,
};

function scaleOf(character: string) {
  if (character in glyphScale) return glyphScale[character];
  if (/[0-9]/.test(character)) return 0.94;
  if (/[GOQ]/.test(character)) return 0.7;
  if (/[CDHNRUAKBVXYPS]/.test(character)) return 0.76;
  return 0.86;
}

function toCharacters(value: string, length: number, align: "start" | "end") {
  const characters = Array.from(value.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase()).slice(0, length);
  const blanks = Array<string>(length - characters.length).fill(" ");
  return align === "end" ? [...blanks, ...characters] : [...characters, ...blanks];
}

type Tile = {
  top: HTMLElement;
  bottom: HTMLElement;
  falling: HTMLElement;
  landing: HTMLElement;
  current: string;
  next: string;
  target: string;
  drum: string;
  speed: number;
  startsAt: number;
  duration: number;
  turning: boolean;
  sound: boolean;
};

const moving = new Set<Tile>();
let frame = 0;

function print(half: HTMLElement, character: string) {
  const glyph = half.firstElementChild as HTMLElement;
  glyph.textContent = character;
  glyph.style.scale = `${scaleOf(character)} 1`;
}

function shade(half: HTMLElement, amount: number) {
  (half.lastElementChild as HTMLElement).style.opacity = amount.toFixed(3);
}

function nextCharacter(tile: Tile) {
  if (!tile.drum.includes(tile.target)) return tile.target;
  return tile.drum[(tile.drum.indexOf(tile.current) + 1) % tile.drum.length];
}

function lift(tile: Tile) {
  tile.next = nextCharacter(tile);
  tile.duration = tile.next === tile.target ? tile.speed * 2 + 160 : tile.speed;
  tile.turning = true;
  print(tile.falling, tile.current);
  print(tile.landing, tile.next);
  print(tile.top, tile.next);
}

function land(tile: Tile) {
  tile.current = tile.next;
  tile.turning = false;
  print(tile.bottom, tile.current);
  if (tile.sound) click(tile.current === tile.target);
}

function rest(tile: Tile) {
  tile.current = tile.target;
  tile.turning = false;
  print(tile.top, tile.current);
  print(tile.bottom, tile.current);
  shade(tile.bottom, 0);
  for (const leaf of [tile.falling, tile.landing]) {
    leaf.style.visibility = "hidden";
    leaf.style.willChange = "auto";
  }
  moving.delete(tile);
}

function pose(tile: Tile, progress: number) {
  const settling = tile.next === tile.target;
  const fall = settling ? Math.min(1, progress / 0.62) : progress;
  const bounce = settling && progress > 0.62 ? Math.sin(((progress - 0.62) / 0.38) * Math.PI) * 9 : 0;
  const angle = 180 * fall ** 1.7 - bounce;
  const upright = angle < 90;
  tile.falling.style.visibility = upright ? "visible" : "hidden";
  tile.landing.style.visibility = upright ? "hidden" : "visible";
  if (upright) {
    tile.falling.style.transform = `perspective(5em) rotateX(${-angle}deg)`;
    shade(tile.falling, (angle / 90) * 0.7);
    shade(tile.bottom, (angle / 90) * 0.35);
  } else {
    tile.landing.style.transform = `perspective(5em) rotateX(${180 - angle}deg)`;
    shade(tile.landing, ((180 - angle) / 90) * 0.4);
    shade(tile.bottom, 0.35 + ((angle - 90) / 90) * 0.3);
  }
}

function tick(now: number) {
  for (const tile of moving) {
    if (now < tile.startsAt) continue;
    if (!tile.turning) lift(tile);
    if (now - tile.startsAt >= tile.duration) {
      const late = now - tile.startsAt - tile.duration;
      land(tile);
      if (tile.current === tile.target) {
        rest(tile);
        continue;
      }
      tile.startsAt = late < tile.speed ? now - late : now;
      lift(tile);
    }
    pose(tile, Math.min(1, (now - tile.startsAt) / tile.duration));
  }
  frame = moving.size > 0 ? requestAnimationFrame(tick) : 0;
}

function turnTo(tile: Tile, target: string, delay: number) {
  tile.target = target;
  if (moving.has(tile)) return;
  if (tile.current === target) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    rest(tile);
    return;
  }
  tile.startsAt = performance.now() + delay;
  tile.falling.style.willChange = "transform";
  tile.landing.style.willChange = "transform";
  moving.add(tile);
  if (!frame) frame = requestAnimationFrame(tick);
}

let audio: { context: AudioContext; noise: AudioBuffer } | null = null;
let lastClick = 0;

function click(final: boolean) {
  if (!audio) {
    const context = new AudioContext();
    const noise = context.createBuffer(1, context.sampleRate * 0.03, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = (Math.random() * 2 - 1) * Math.exp((-i / samples.length) * 7);
    }
    audio = { context, noise };
  }
  const { context, noise } = audio;
  if (context.state === "suspended") {
    void context.resume();
    return;
  }
  if (context.currentTime - lastClick < 0.009) return;
  lastClick = context.currentTime;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = noise;
  source.playbackRate.value = 0.8 + Math.random() * 0.5;
  filter.type = "bandpass";
  filter.frequency.value = final ? 1500 : 2300 + Math.random() * 1400;
  filter.Q.value = 0.9;
  gain.gain.value = (final ? 0.3 : 0.14) * (0.6 + Math.random() * 0.4);
  source.connect(filter).connect(gain).connect(context.destination);
  source.start();
}

function Half({ side, leaf, character }: { side: "top" | "bottom"; leaf?: boolean; character: string }) {
  const top = side === "top";
  return (
    <span
      className={cn(
        "absolute inset-x-[0.045em] block h-[0.755em] overflow-hidden",
        "shadow-[inset_0_0.022em_0_rgb(255_255_255/0.32),inset_0.014em_0_0_rgb(255_255_255/0.07),inset_-0.014em_0_0_rgb(255_255_255/0.07),inset_0_-0.02em_0.02em_rgb(0_0_0/0.55)]",
        top
          ? "top-[0.05em] origin-bottom rounded-t-[0.09em] bg-[linear-gradient(color-mix(in_oklab,var(--flap),white_9%),color-mix(in_oklab,var(--flap),black_16%))]"
          : "bottom-[0.05em] origin-top rounded-b-[0.09em] bg-[linear-gradient(color-mix(in_oklab,var(--flap),white_5%),color-mix(in_oklab,var(--flap),black_10%))]",
        leaf && "invisible backface-hidden",
      )}
    >
      <span
        className={cn(
          "absolute inset-x-[-0.5em] block h-[calc(1.64em/1.5)] text-center text-[1.5em] leading-[calc(1.64em/1.5)] whitespace-pre",
          top ? "top-[calc(-0.05em/1.5)]" : "bottom-[calc(-0.05em/1.5)]",
        )}
        style={{ scale: `${scaleOf(character)} 1` }}
      >
        {character}
      </span>
      <span className="absolute inset-0 block bg-black opacity-0" />
    </span>
  );
}

function FlapTile({
  character,
  drum,
  speed,
  delay,
  sound,
}: {
  character: string;
  drum: string;
  speed: number;
  delay: number;
  sound: boolean;
}) {
  const [initial] = useState(character);
  const root = useRef<HTMLSpanElement>(null);
  const tile = useRef<Tile | null>(null);

  useEffect(() => {
    const [top, bottom, falling, landing] = Array.from(root.current!.children) as HTMLElement[];
    const created: Tile = {
      top,
      bottom,
      falling,
      landing,
      current: initial,
      next: initial,
      target: initial,
      drum: alphabet,
      speed: 60,
      startsAt: 0,
      duration: 0,
      turning: false,
      sound: false,
    };
    tile.current = created;
    return () => {
      rest(created);
      tile.current = null;
    };
  }, [initial]);

  useEffect(() => {
    if (!tile.current) return;
    tile.current.drum = drum;
    tile.current.speed = speed * (0.94 + Math.random() * 0.12);
    tile.current.sound = sound;
  }, [drum, speed, sound]);

  useEffect(() => {
    if (tile.current) turnTo(tile.current, character, delay);
  }, [character, delay]);

  return (
    <span
      ref={root}
      className="relative block h-[1.64em] w-[1em] shrink-0 rounded-[0.13em] bg-black shadow-[0_0_0_0.018em_rgb(0_0_0/0.7),0_0.035em_0.01em_rgb(255_255_255/0.22),0_-0.02em_0.02em_rgb(0_0_0/0.6)] [contain:layout_style]"
    >
      <Half side="top" character={initial} />
      <Half side="bottom" character={initial} />
      <Half side="top" leaf character={initial} />
      <Half side="bottom" leaf character={initial} />
      <span
        className={cn(
          "absolute inset-0 block",
          "bg-[linear-gradient(#000,#000),linear-gradient(#000_93%,rgb(255_255_255/0.4)_93%),linear-gradient(#000_93%,rgb(255_255_255/0.4)_93%)] bg-[length:100%_max(1px,0.028em),0.085em_0.32em,0.085em_0.32em] bg-[position:center,left_0.045em_center,right_0.045em_center] bg-no-repeat",
          "before:absolute before:top-[0.7em] before:left-[0.03em] before:h-[0.24em] before:w-[0.07em] before:rounded-[0.018em] before:bg-[linear-gradient(#4a4a4a,#d6d6d6_22%,#8a8a8a_48%,#4d4d4d_72%,#1a1a1a)]",
          "after:absolute after:top-[0.7em] after:right-[0.03em] after:h-[0.24em] after:w-[0.07em] after:rounded-[0.018em] after:bg-[linear-gradient(#4a4a4a,#d6d6d6_22%,#8a8a8a_48%,#4d4d4d_72%,#1a1a1a)]",
        )}
      />
    </span>
  );
}

export type SplitFlapProps = {
  value: string;
  length?: number;
  align?: "start" | "end";
  characters?: string;
  speed?: number;
  delay?: number;
  sound?: boolean;
  className?: string;
};

export function SplitFlap({
  value,
  length = Array.from(value).length,
  align = "start",
  characters = alphabet,
  speed = 60,
  delay = 0,
  sound = false,
  className,
}: SplitFlapProps) {
  return (
    <span
      data-slot="split-flap"
      className={cn(
        "inline-block align-middle font-[family-name:Helvetica_Neue,Helvetica,Arial,sans-serif] font-bold text-[#f5f4ef] [--flap:#2b2b2b]",
        className,
      )}
    >
      <span className="sr-only">{value}</span>
      <span aria-hidden="true" className="flex gap-[max(1px,round(0.1em,1px))] select-none">
        {toCharacters(value, length, align).map((character, index) => (
          <FlapTile
            key={index}
            character={character}
            drum={characters}
            speed={speed}
            delay={delay + index * 18}
            sound={sound}
          />
        ))}
      </span>
    </span>
  );
}

export type SplitFlapColumn = {
  label: string;
  length: number;
  align?: "start" | "end";
  characters?: string;
  wideOnly?: boolean;
  className?: string;
};

export type SplitFlapRow = {
  values: string[];
  blinking?: boolean;
};

export type SplitFlapBoardProps = {
  columns: SplitFlapColumn[];
  rows: SplitFlapRow[];
  label: string;
  header?: ReactNode;
  speed?: number;
  sound?: boolean;
  className?: string;
};

const columnGap = 0.75;
const lampWidth = 0.7;
const boardPadding = 1.1;

function widthInTiles(columns: SplitFlapColumn[]) {
  const tiles = columns.reduce((total, { length }) => total + length + (length - 1) * 0.13, 0);
  return tiles + columns.length * columnGap + lampWidth + boardPadding * 2;
}

function Lamps({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className="flex w-[0.7em] flex-col items-end gap-[0.24em]">
      {[0, 1].map((lamp) => (
        <span
          key={lamp}
          className="relative block size-[0.42em] rounded-full bg-[radial-gradient(circle_at_35%_30%,#5a4a26,#1f1a0f_70%)] shadow-[0_0_0_0.05em_#000,0_0.08em_0_rgb(255_255_255/0.15)]"
        >
          <span
            className={cn(
              "absolute inset-0 rounded-full bg-[radial-gradient(circle_at_40%_35%,#fff6d0,#ffc02e_45%,#d98200)] opacity-0 shadow-[0_0_0.6em_#ffae00a0]",
              on &&
                "animate-[split-flap-lamp_1.1s_steps(1)_infinite] motion-reduce:animate-none motion-reduce:opacity-100",
            )}
            style={{ animationDelay: lamp ? "-0.55s" : "0s" }}
          />
        </span>
      ))}
    </span>
  );
}

export function SplitFlapBoard({
  columns,
  rows,
  label,
  header,
  speed,
  sound,
  className,
}: SplitFlapBoardProps) {
  const wide = widthInTiles(columns);
  const narrow = widthInTiles(columns.filter((column) => !column.wideOnly));

  return (
    <div data-slot="split-flap-board" className={cn("@container w-full [--flap:#2b2b2b]", className)}>
      <style>{"@keyframes split-flap-lamp{0%{opacity:1}50%{opacity:0}}"}</style>
      <div
        className="text-[length:max(6px,round(down,calc(100cqi/var(--tiles)),0.5px))] [--tiles:var(--narrow)] @xl:[--tiles:var(--wide)]"
        style={{ "--wide": wide, "--narrow": narrow } as CSSProperties}
      >
        <div className="mx-auto w-fit rounded-[0.5em] bg-[linear-gradient(#262626,#1b1b1b_12%,#161616_88%,#0d0d0d)] px-[1.1em] pt-[0.9em] pb-[1.2em] text-[#f5f4ef] shadow-[inset_0_0.06em_0_rgb(255_255_255/0.22),inset_0_-0.1em_0.1em_#000,0_0_0_1px_#000,0_1.2em_2.4em_-1em_rgb(0_0_0/0.55)]">
          {header ? <div className="mb-[0.9em] flex items-center justify-between gap-[1em]">{header}</div> : null}
          <div role="table" aria-label={label} className="grid gap-[0.42em]">
            <div role="row" className="flex gap-[0.75em]">
              {columns.map((column) => (
                <span
                  key={column.label}
                  role="columnheader"
                  className={cn("block shrink-0 overflow-visible", column.wideOnly && "hidden @xl:block")}
                  style={{ width: `calc(${column.length}em + ${column.length - 1} * max(1px, round(0.1em, 1px)))` }}
                >
                  <span className="block text-[length:max(8px,0.62em)] leading-[1.6] font-medium whitespace-nowrap text-[#b9b6ab]">
                    {column.label}
                  </span>
                </span>
              ))}
            </div>
            {rows.map((row, rowIndex) => (
              <div key={rowIndex} role="row" className="flex items-center gap-[0.75em]">
                {columns.map((column, columnIndex) => (
                  <span
                    key={column.label}
                    role="cell"
                    className={cn("flex shrink-0", column.wideOnly && "hidden @xl:flex")}
                  >
                    <SplitFlap
                      value={row.values[columnIndex] ?? ""}
                      length={column.length}
                      align={column.align}
                      characters={column.characters}
                      speed={speed}
                      sound={sound}
                      delay={rowIndex * 90 + columnIndex * 40}
                      className={cn("[--flap:inherit]", column.className)}
                    />
                  </span>
                ))}
                <Lamps on={row.blinking ?? false} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const plastic = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="p" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.62" numOctaves="3" seed="4" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="linear" slope="1.5" intercept="-0.25"/><feFuncG type="linear" slope="1.5" intercept="-0.25"/><feFuncB type="linear" slope="1.5" intercept="-0.25"/><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer></filter><rect width="100%" height="100%" filter="url(#p)"/></svg>',
)}")`;

const shellDepth = 1.9;
const wellDepth = 0.42;
const bevel = 0.09;
const wellInset = 0.34;
const bevelSteps = 7;
const cornerRadius = 0.36;
const cornerSteps = 8;
const knobSteps = 9;

const restingTilt = { x: -13, y: -25 };

function digitsAt(date: Date, timeZone: string | undefined, hour12: boolean) {
  const parts = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: hour12 ? "h12" : "h23",
    timeZone,
  }).formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const hour = read("hour");
  return {
    hour: hour12 ? hour.replace(/^0/, " ") : hour,
    minute: read("minute"),
    second: read("second"),
    period: read("dayPeriod"),
  };
}

function useDigits(timeZone: string | undefined, hour12: boolean) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    let timer = 0;
    const tick = () => {
      setNow(new Date());
      timer = window.setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    timer = window.setTimeout(tick, 200);
    return () => window.clearTimeout(timer);
  }, []);

  return now ? digitsAt(now, timeZone, hour12) : null;
}

function useTilt(interactive: boolean) {
  const stage = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const area = stage.current;
    const shell = body.current;
    if (!area || !shell || !interactive) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const angle = { ...restingTilt };
    const target = { ...restingTilt };
    const velocity = { x: 0, y: 0 };
    let drag: { id: number; x: number; y: number; fromX: number; fromY: number } | null = null;
    let request = 0;
    let last = 0;

    const paint = () => {
      shell.style.transform = `rotateX(${angle.x.toFixed(2)}deg) rotateY(${angle.y.toFixed(2)}deg)`;
      shell.style.setProperty("--glare", `${(angle.y * 1.6).toFixed(1)}%`);
    };
    const step = (now: number) => {
      const elapsed = Math.min(0.032, (now - last) / 1000 || 0.016);
      last = now;
      let settled = true;
      for (const axis of ["x", "y"] as const) {
        const stiffness = drag ? 320 : 90;
        const damping = drag ? 32 : 13;
        velocity[axis] += ((target[axis] - angle[axis]) * stiffness - velocity[axis] * damping) * elapsed;
        angle[axis] += velocity[axis] * elapsed;
        if (Math.abs(target[axis] - angle[axis]) > 0.02 || Math.abs(velocity[axis]) > 0.05) settled = false;
      }
      paint();
      request = settled ? 0 : requestAnimationFrame(step);
    };
    const aim = (x: number, y: number) => {
      target.x = Math.min(16, Math.max(-28, x));
      target.y = Math.min(40, Math.max(-40, y));
      if (still.matches) {
        Object.assign(angle, target);
        paint();
      } else if (!request) {
        last = performance.now();
        request = requestAnimationFrame(step);
      }
    };
    const down = (event: PointerEvent) => {
      if (event.button !== 0 || !event.isPrimary) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, fromX: target.x, fromY: target.y };
      area.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (drag) {
        if (drag.id !== event.pointerId) return;
        aim(drag.fromX - (event.clientY - drag.y) * 0.3, drag.fromY + (event.clientX - drag.x) * 0.3);
        return;
      }
      if (event.pointerType !== "mouse" || still.matches) return;
      const box = area.getBoundingClientRect();
      aim(
        restingTilt.x - ((event.clientY - box.top) / box.height - 0.5) * 10,
        restingTilt.y + ((event.clientX - box.left) / box.width - 0.5) * 16,
      );
    };
    const release = (event: PointerEvent) => {
      if (drag && drag.id !== event.pointerId) return;
      drag = null;
      aim(restingTilt.x, restingTilt.y);
    };
    const leave = () => {
      if (!drag) aim(restingTilt.x, restingTilt.y);
    };

    area.addEventListener("pointerdown", down);
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerup", release);
    area.addEventListener("pointercancel", release);
    area.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(request);
      area.removeEventListener("pointerdown", down);
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerup", release);
      area.removeEventListener("pointercancel", release);
      area.removeEventListener("pointerleave", leave);
    };
  }, [interactive]);

  return { stage, body };
}

function mixed(color: "white" | "black", amount: number) {
  return `color-mix(in oklab, var(--shell), ${color} ${amount}%)`;
}

function toneFacing(degrees: number) {
  const radians = (degrees * Math.PI) / 180;
  const light = -18 - 44 * Math.sin(radians) - 10 * Math.cos(radians);
  return light > 0 ? mixed("white", light) : mixed("black", -light);
}

function grained(paint: string, offset = 0): CSSProperties {
  return {
    backgroundImage: `${plastic}, ${paint}`,
    backgroundBlendMode: "soft-light, normal",
    backgroundSize: "120px 120px, 100% 100%",
    backgroundPosition: `0 ${-offset}em, 0 0`,
  };
}

const sides = [
  { facing: -90, className: "inset-x-(--r) top-0 h-(--d) origin-top", turn: "rotateX(-90deg)", back: "to bottom" },
  { facing: 90, className: "inset-x-(--r) bottom-0 h-(--d) origin-bottom", turn: "rotateX(90deg)", back: "to top" },
  { facing: 180, className: "inset-y-(--r) left-0 w-(--d) origin-left", turn: "rotateY(90deg)", back: "to right" },
  { facing: 0, className: "inset-y-(--r) right-0 w-(--d) origin-right", turn: "rotateY(-90deg)", back: "to left" },
];

const corners = [
  { from: -90, style: { right: `${cornerRadius}em`, top: `${cornerRadius}em` } },
  { from: 0, style: { right: `${cornerRadius}em`, bottom: `${cornerRadius}em` } },
  { from: 90, style: { left: `${cornerRadius}em`, bottom: `${cornerRadius}em` } },
  { from: 180, style: { left: `${cornerRadius}em`, top: `${cornerRadius}em` } },
];

function Shell({ lip }: { lip: number }) {
  const depth = shellDepth - bevel;
  const turn = 90 / cornerSteps;
  const strip = 2 * cornerRadius * Math.tan((turn * Math.PI) / 360);
  const falloff = (direction: string) => `linear-gradient(${direction}, transparent, rgb(0 0 0 / 0.26))`;

  return (
    <>
      {sides.map(({ facing, className, turn: rotation, back }) => (
        <span
          key={facing}
          className={cn("absolute block", className)}
          style={
            {
              "--r": `calc(${cornerRadius}em - 1px)`,
              "--d": `calc(${depth}em + 1.5px)`,
              transform: `translateZ(calc(${-bevel}em + 1.5px)) ${rotation}`,
              ...grained(`linear-gradient(${toneFacing(facing)} 0 0)`),
            } as CSSProperties
          }
        >
          <span className="absolute inset-0 block" style={{ backgroundImage: falloff(back) }} />
        </span>
      ))}
      {corners.map(({ from, style }) => (
        <span key={from} className="absolute block size-0 transform-3d" style={style}>
          {Array.from({ length: cornerSteps }, (_, step) => {
            const facing = from + (step + 0.5) * turn;
            return (
              <span
                key={step}
                className="absolute left-0 block origin-left"
                style={{
                  width: `calc(${depth}em + 1.5px)`,
                  height: `calc(${strip}em + 2px)`,
                  top: `calc(${-strip / 2}em - 1px)`,
                  transform: `rotateZ(${facing}deg) translate3d(${cornerRadius}em, 0, calc(${-bevel}em + 1.5px)) rotateY(90deg)`,
                  ...grained(
                    `linear-gradient(${toneFacing(facing - turn / 2)}, ${toneFacing(facing + turn / 2)})`,
                    step * strip,
                  ),
                }}
              >
                <span className="absolute inset-0 block" style={{ backgroundImage: falloff("to right") }} />
              </span>
            );
          })}
        </span>
      ))}
      {Array.from({ length: bevelSteps + 1 }, (_, step) => {
        const front = step === 0;
        const round = (step / bevelSteps) * (Math.PI / 2);
        const inset = bevel * (1 - Math.sin(round));
        const frame = wellInset - inset - (front ? 0 : 0.03);
        return (
          <span
            key={step}
            className="absolute block"
            style={{
              inset: `${inset}em`,
              padding: `${frame}em ${frame}em ${frame + lip - wellInset}em`,
              borderRadius: `${cornerRadius - inset}em`,
              transform: `translateZ(${-bevel * (1 - Math.cos(round))}em)`,
              mask: "linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)",
              ...grained(
                front
                  ? `linear-gradient(165deg, ${mixed("white", 26)}, ${mixed("white", 10)} 12%, var(--shell) 34%, ${mixed("black", 18)} 78%, ${mixed("black", 30)})`
                  : `linear-gradient(${mixed("white", 40 - step * 2)}, ${mixed("white", 8)} 10%, ${mixed("black", step * 3)} 30%, ${mixed("black", 24 + step * 5)})`,
                step * 1.7,
              ),
            }}
          />
        );
      })}
    </>
  );
}

const wellWalls = [
  { className: "inset-x-0 top-0 h-(--d) origin-top", turn: "rotateX(-90deg)", paint: ["black", 93, 84, "to bottom"] },
  { className: "inset-x-0 bottom-0 h-(--d) origin-bottom", turn: "rotateX(90deg)", paint: ["black", 24, 74, "to top"] },
  { className: "inset-y-0 left-0 w-(--d) origin-left", turn: "rotateY(90deg)", paint: ["black", 58, 86, "to right"] },
  { className: "inset-y-0 right-0 w-(--d) origin-right", turn: "rotateY(-90deg)", paint: ["black", 46, 82, "to left"] },
] as const;

function Well({ lip }: { lip: number }) {
  return (
    <span
      className="absolute block transform-3d"
      style={{ inset: `${wellInset}em ${wellInset}em ${lip}em`, "--d": `calc(${wellDepth}em + 1px)` } as CSSProperties}
    >
      <span
        className="absolute inset-0 block bg-[linear-gradient(#030303,#131313)]"
        style={{ transform: `translateZ(${-wellDepth}em)` }}
      />
      {wellWalls.map(({ className, turn, paint: [color, near, far, direction] }) => (
        <span
          key={className}
          className={cn("absolute block", className)}
          style={{
            transform: turn,
            ...grained(`linear-gradient(${direction}, ${mixed(color, near)}, ${mixed(color, far)})`),
          }}
        />
      ))}
      <span className="absolute inset-[-0.012em] block border-[0.012em] border-x-white/15 border-t-black/40 border-b-white/45 [transform:translateZ(0.003em)]" />
    </span>
  );
}

function Knob() {
  return (
    <span
      className="absolute top-[46%] left-full block size-0 transform-3d"
      style={{ transform: `translateZ(${-shellDepth * 0.52}em) rotateY(90deg)` }}
    >
      <span className="absolute top-[-0.4em] left-[-0.4em] block size-[0.8em] rounded-full bg-[radial-gradient(rgb(0_0_0/0.75)_55%,transparent_70%)] [transform:translateZ(0.006em)]" />
      {Array.from({ length: knobSteps }, (_, step) => (
        <span
          key={step}
          className="absolute top-[-0.29em] left-[-0.29em] block size-[0.58em] rounded-full bg-[repeating-conic-gradient(#0c0c0c_0_5deg,#4d4d4d_5deg_10deg)]"
          style={{ transform: `translateZ(${0.02 + step * 0.024}em)` }}
        />
      ))}
      <span
        className="absolute top-[-0.25em] left-[-0.25em] block size-[0.5em] rounded-full bg-[conic-gradient(from_40deg,#8d8d8d,#3a3a3a,#a8a8a8,#444,#8d8d8d,#333,#9c9c9c,#3d3d3d,#8d8d8d)] shadow-[inset_0_0_0_0.02em_rgb(255_255_255/0.35)]"
        style={{ transform: `translateZ(${0.03 + knobSteps * 0.024}em)` }}
      />
    </span>
  );
}

export type SplitFlapClockProps = {
  timeZone?: string;
  hour12?: boolean;
  seconds?: boolean;
  label?: string;
  interactive?: boolean;
  speed?: number;
  sound?: boolean;
  className?: string;
};

export function SplitFlapClock({
  timeZone,
  hour12 = false,
  seconds = false,
  label,
  interactive = true,
  speed = 80,
  sound = false,
  className,
}: SplitFlapClockProps) {
  const digits = useDigits(timeZone, hour12);
  const { stage, body } = useTilt(interactive);
  const lip = label || hour12 ? 0.62 : 0.34;
  const flap = { speed, sound };
  const hour = digits?.hour ?? "  ";
  const minute = digits?.minute ?? "  ";
  const second = digits?.second ?? "  ";

  return (
    <div
      data-slot="split-flap-clock"
      className={cn("@container w-full [--flap:#2b2b2b] [--shell:#2f2f2f]", className)}
    >
      {digits ? (
        <time className="sr-only">
          {[label, `${hour.trim()}:${minute}`, digits.period].filter(Boolean).join(" ")}
        </time>
      ) : null}
      <div
        ref={stage}
        aria-hidden="true"
        className={cn(
          "grid place-items-center py-[1.05em] perspective-[24em] select-none",
          interactive && "cursor-grab touch-pan-y active:cursor-grabbing",
        )}
        style={{ fontSize: `round(down, calc(100cqi / ${seconds ? 7.9 : 6.6}), 1px)` }}
      >
        <div
          ref={body}
          className="relative transform-3d"
          style={{
            padding: `0.34em 0.34em ${lip}em`,
            transformOrigin: `50% 50% ${-shellDepth / 2}em`,
            transform: `rotateX(${restingTilt.x}deg) rotateY(${restingTilt.y}deg)`,
          }}
        >
          <span
            className="absolute inset-x-[-0.5em] bottom-[-1.6em] block h-[3.2em] bg-[radial-gradient(closest-side,rgb(0_0_0/0.6),rgb(0_0_0/0.28)_55%,transparent)]"
            style={{ transform: `translateZ(${-shellDepth / 2}em) rotateX(90deg)` }}
          />
          <Shell lip={lip} />
          <Well lip={lip} />
          <Knob />
          <div
            className="relative flex items-center gap-[0.1em] px-[0.26em] py-[0.24em]"
            style={{ transform: `translateZ(${-wellDepth + 0.05}em)` }}
          >
            <SplitFlap value={hour[0]} characters={hour12 ? " 1" : "012"} {...flap} className="[--flap:inherit]" />
            <SplitFlap value={hour[1]} characters="0123456789" {...flap} className="[--flap:inherit]" />
            <span className="grid gap-[0.34em] px-[0.09em]">
              {[0, 1].map((dot) => (
                <span
                  key={dot}
                  className="block size-[0.15em] rounded-full bg-[radial-gradient(circle_at_35%_30%,#fff,#d9d6cc_50%,#8b887f)] shadow-[0_0.03em_0.04em_#000]"
                />
              ))}
            </span>
            <SplitFlap value={minute[0]} characters="012345" {...flap} className="[--flap:inherit]" />
            <SplitFlap value={minute[1]} characters="0123456789" {...flap} className="[--flap:inherit]" />
            {seconds ? (
              <span className="flex gap-[0.05em] self-end pl-[0.1em] text-[0.56em]">
                <SplitFlap value={second[0]} characters="012345" {...flap} className="[--flap:inherit]" />
                <SplitFlap value={second[1]} characters="0123456789" {...flap} className="[--flap:inherit]" />
              </span>
            ) : null}
          </div>
          <span
            className="absolute inset-x-[0.34em] top-[0.34em] block bg-[linear-gradient(112deg,transparent_22%,rgb(255_255_255/0.13)_30%,rgb(255_255_255/0.05)_46%,transparent_47%,transparent_54%,rgb(255_255_255/0.07)_55%,transparent_64%)] bg-size-[180%_100%]"
            style={{
              bottom: `${lip}em`,
              transform: "translateZ(-0.05em)",
              backgroundPositionX: "calc(50% + var(--glare, -40%))",
            }}
          />
          {label || hour12 ? (
            <span
              className="absolute bottom-0 flex items-center justify-between text-[0.24em] font-medium text-[oklch(from_var(--shell)_clamp(0.22,(0.62-l)*1000,0.94)_0.02_h)]"
              style={{ height: `${lip / 0.24}em`, insetInline: `${0.38 / 0.24}em`, transform: "translateZ(0.02em)" }}
            >
              <span>{label}</span>
              <span>{hour12 ? digits?.period : null}</span>
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
