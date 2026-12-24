import { useSyncExternalStore } from "react";

const CHRISTMAS_ENDS = new Date(2026, 11, 29).getTime();

const subscribe = () => () => {};

/** True through December 28, 2026 in the visitor's own time zone. Checked in the browser because pages are built ahead of time. */
export function useChristmas() {
  return useSyncExternalStore(subscribe, () => Date.now() < CHRISTMAS_ENDS, () => false);
}
