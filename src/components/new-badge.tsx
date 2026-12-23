"use client";

import { useSyncExternalStore } from "react";

import styles from "@/components/new-badge.module.css";
import { cn } from "@/lib/utils";

const NEW_FOR_DAYS = 7;
const DAY = 86_400_000;

const noChanges = () => () => {};

type Stage = "seedling" | "bud" | "flower";

function age(date: string) {
  return Math.max(0, (Date.now() - Date.parse(date)) / DAY);
}

function isNew(date: string | undefined): date is string {
  return date !== undefined && age(date) < NEW_FOR_DAYS;
}

function stageOf(date: string): Stage {
  const days = age(date);
  if (days < 2) return "seedling";
  return days < 5 ? "bud" : "flower";
}

/** Pixel art, one letter per pixel. `top` leans when its link is hovered, `stem` stays planted. */
const plants: Record<Stage, { top: string[]; stem: string[] }> = {
  seedling: {
    top: ["", "", ".......lll.", "......llll.", ".lll..lsl..", ".llll.sl...", "..llsls....", "....lss...."],
    stem: [".....s.....", ".....s.....", ".....s....."],
  },
  bud: {
    top: ["....p.p....", "...ppppp...", "...ppppp...", "....ppp....", ".....s....."],
    stem: [".....s.lll.", ".....slll..", ".ll..ss....", ".lll.s.....", "..llss.....", ".....s....."],
  },
  flower: {
    top: ["...pp.pp...", "..ppp.ppp..", "..pphhhpp..", "....hhh....", "..pphhhpp..", "..ppp.ppp..", "...ppspp..."],
    stem: [".....s.lll.", ".ll..slll..", ".lllss.....", ".....s....."],
  },
};

const colors: Record<string, string> = {
  l: "var(--leaf)",
  s: "var(--stem)",
  p: "var(--petal)",
  h: "var(--heart)",
};

function pixels(rows: string[], offset = 0) {
  return rows.flatMap((row, y) =>
    Array.from(row, (pixel, x) =>
      colors[pixel] ? (
        <rect key={`${x}-${y}`} x={x} y={y + offset} width="1" height="1" fill={colors[pixel]} />
      ) : null,
    ),
  );
}

function Mark({ stage, className, children }: { stage: Stage; className?: string; children: string }) {
  const { top, stem } = plants[stage];

  return (
    <span className={cn(styles.badge, "inline-flex h-[18px] shrink-0 items-end gap-1 px-1.5 pb-px", className)}>
      <svg
        viewBox="0 0 11 11"
        shapeRendering="crispEdges"
        aria-hidden="true"
        className={cn(styles.plant, "mb-[3px] size-[11px] overflow-visible")}
      >
        <g>{pixels(stem, top.length)}</g>
        <g className={styles.top}>{pixels(top)}</g>
      </svg>
      <span className="font-heading text-[11px] leading-4 font-normal tracking-normal text-(--ink)">{children}</span>
    </span>
  );
}

/**
 * Marks something published in the last week with a small plant that grows as the week goes on.
 * Decided in the browser, so it expires without a new build.
 * Pass the dates of the whole list as `among`: when everything there is new, only the latest day is marked.
 */
export function NewBadge({ date, among, className }: { date?: string; among?: (string | undefined)[]; className?: string }) {
  const stage = useSyncExternalStore(
    noChanges,
    () => {
      if (!isNew(date)) return null;
      if (among?.every(isNew) && among.some((other) => other! > date)) return null;
      return stageOf(date);
    },
    () => null,
  );
  return stage ? (
    <Mark stage={stage} className={className}>
      new
    </Mark>
  ) : null;
}

/** The same mark for a whole section: how many of its items are new, or just "new" when all of them are. */
export function NewCount({ dates, className }: { dates: (string | undefined)[]; className?: string }) {
  const count = useSyncExternalStore(noChanges, () => dates.filter(isNew).length, () => 0);
  if (count === 0) return null;
  const latest = dates.filter(isNew).sort().at(-1)!;
  return (
    <Mark stage={stageOf(latest)} className={className}>
      {count === dates.length ? "new" : `${count} new`}
    </Mark>
  );
}
