"use client";

import { useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

const NEW_FOR_DAYS = 7;

const noChanges = () => () => {};

function isNew(date: string | undefined) {
  return date !== undefined && Date.now() - Date.parse(date) < NEW_FOR_DAYS * 86_400_000;
}

const badge =
  "inline-flex h-4 shrink-0 items-center rounded-full bg-(--craft-accent) px-1.5 text-[10px] leading-none font-medium text-white tabular-nums";

/**
 * Marks something published in the last week. Decided in the browser, so it expires without a new build.
 * Pass the dates of the whole list as `among`: when everything there is new, only the latest day is marked.
 */
export function NewBadge({ date, among, className }: { date?: string; among?: (string | undefined)[]; className?: string }) {
  const show = useSyncExternalStore(
    noChanges,
    () => isNew(date) && !(among && among.every(isNew) && among.some((other) => other! > date!)),
    () => false,
  );
  return show ? <span className={cn(badge, className)}>New</span> : null;
}

/** The same mark for a whole section: how many of its items are new, or just "New" when all of them are. */
export function NewCount({ dates, className }: { dates: (string | undefined)[]; className?: string }) {
  const count = useSyncExternalStore(noChanges, () => dates.filter(isNew).length, () => 0);
  if (count === 0) return null;
  return <span className={cn(badge, className)}>{count === dates.length ? "New" : `${count} new`}</span>;
}
