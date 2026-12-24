"use client";

import { useEffect, useRef } from "react";
import { Pane } from "tweakpane";

// Mounts a Tweakpane panel into the returned container. `build` runs once and adds bindings to a
// mutable settings object that the render loop reads every frame.
export function usePane(title: string, build: (pane: Pane) => void, { liveRefresh = false } = {}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const buildRef = useRef(build);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const pane = new Pane({ container, title });
    buildRef.current(pane);
    const id = liveRefresh ? window.setInterval(() => pane.refresh(), 150) : 0;
    return () => {
      window.clearInterval(id);
      pane.dispose();
    };
  }, [title, liveRefresh]);

  return containerRef;
}

export const PANE_CLASS = "fixed top-3 right-3 z-10 max-h-[calc(100vh-24px)] w-72 overflow-y-auto";

export function lerpHex(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (p: number, shift: number) => (p >> shift) & 255;
  const mix = (shift: number) => Math.round(ch(pa, shift) + (ch(pb, shift) - ch(pa, shift)) * t);
  return `rgb(${mix(16)}, ${mix(8)}, ${mix(0)})`;
}

// Sample a multi-stop palette at t in 0..1.
export function samplePalette(stops: string[], t: number) {
  if (stops.length === 1) return stops[0];
  const x = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
  const i = Math.min(Math.floor(x), stops.length - 2);
  return lerpHex(stops[i], stops[i + 1], x - i);
}
