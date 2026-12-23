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
