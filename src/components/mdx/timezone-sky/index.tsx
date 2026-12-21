"use client";

import { useEffect, useRef, useState } from "react";
import { W } from "./kit";
import { cities } from "./cities";
import { clock, period, render, type Layers, type Scene } from "./engine";

function shifted(zone: string, real: Date, forced: number | null) {
  if (forced === null) return real;
  const gap = (((forced - clock(zone, real).hour) % 24) + 24) % 24;
  return new Date(real.getTime() + gap * 3600000);
}

export function TimezoneSky({ thumbnail = false }: { thumbnail?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const redraw = useRef(() => {});
  const scene = useRef<Scene>({ city: 0, prev: 0, start: -Infinity, from: 0, hour: 0 });
  const [index, setIndex] = useState(0);
  const [now, setNow] = useState<Date | null>(null);
  const [announce, setAnnounce] = useState("");
  const forced = useRef<number | null>(null);
  const [preview, setPreview] = useState<number | null>(null);

  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("hour");
    const hour = value === null ? NaN : Number(value);
    forced.current = Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : null;
    setPreview(forced.current);
  }, []);

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const main = element.getContext("2d");
    const art = document.createElement("canvas").getContext("2d");
    const halo = document.createElement("canvas").getContext("2d");
    if (!main || !art || !halo) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let visible = true;
    const layers: Layers = { main, art, halo, scale: 1, width: 0, height: 0 };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(element.clientWidth * dpr);
      const height = Math.round(element.clientHeight * dpr);
      for (const target of [element, art.canvas, halo.canvas]) {
        target.width = width;
        target.height = height;
      }
      layers.width = width;
      layers.height = height;
      layers.scale = width / W;
    };

    const loop = (time: number) => {
      if (layers.width > 0) render(layers, scene.current, time, shifted(cities[scene.current.city].zone, new Date(), forced.current), thumbnail || motion.matches);
      if (visible && !thumbnail && !motion.matches) frame = requestAnimationFrame(loop);
    };

    const start = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(loop);
    };

    const sizes = new ResizeObserver(() => {
      resize();
      start();
    });
    const view = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
    });
    const still = window.setInterval(() => {
      if (thumbnail || motion.matches) start();
    }, 1000);

    redraw.current = start;
    sizes.observe(element);
    view.observe(element);
    motion.addEventListener("change", start);
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      view.disconnect();
      window.clearInterval(still);
      motion.removeEventListener("change", start);
    };
  }, [thumbnail]);

  function choose(next: number, at: number) {
    if (next === index) return;
    const current = scene.current;
    scene.current = { city: next, prev: current.city, start: at, from: current.hour, hour: current.hour };
    redraw.current();
    setIndex(next);
    const time = clock(cities[next].zone, shifted(cities[next].zone, new Date(), forced.current));
    setAnnounce(`${cities[next].name}, ${time.text}, ${period(time.hour).toLowerCase()}`);
  }

  const city = cities[index];
  const time = now ? clock(city.zone, shifted(city.zone, now, preview)) : null;

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="w-[min(100%,26rem)] overflow-hidden rounded-[24px] bg-white text-zinc-950 shadow-[0_0_0_1px_rgb(0_0_0/0.06),0_2px_4px_rgb(0_0_0/0.04),0_16px_40px_-16px_rgb(0_0_0/0.25)] dark:bg-zinc-900 dark:text-white dark:shadow-[0_0_0_1px_rgb(255_255_255/0.08),0_16px_40px_-16px_rgb(0_0_0/0.7)]">
        <canvas
          ref={canvas}
          role="img"
          aria-label={time ? `${city.name} skyline at ${time.text}, ${period(time.hour).toLowerCase()}` : `${city.name} skyline`}
          className="block aspect-[360/230] w-full"
        />
        <div className="flex items-end justify-between px-5 pt-4 pb-5">
          <div className="min-w-0">
            <div key={city.name} className="tz-swap text-[15px] font-medium">{city.name}</div>
            <div className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">
              {time ? `${period(time.hour)} · ${time.offset}` : "\u00a0"}
            </div>
          </div>
          <div className="text-[2.5rem] leading-none font-semibold tracking-[-0.03em] tabular-nums" aria-hidden="true">
            {(time?.text ?? "--:--").split("").map((char, i) => (
              <span key={`${i}-${char}`} className="tz-char">{char}</span>
            ))}
          </div>
        </div>
      </div>
      {!thumbnail && (
        <div
          role="group"
          aria-label="City"
          className="flex flex-wrap items-center justify-center gap-0.5 rounded-full bg-zinc-100 p-1 shadow-[inset_0_1px_2px_rgb(0_0_0/0.06)] dark:bg-zinc-900 dark:shadow-[inset_0_1px_2px_rgb(0_0_0/0.5)]"
        >
          {cities.map((item, i) => (
            <button
              key={item.zone}
              type="button"
              aria-pressed={i === index}
              onClick={(event) => choose(i, event.timeStamp)}
              className="h-8 rounded-full px-3 text-xs font-medium text-zinc-500 outline-none transition-[color,background-color,box-shadow,scale] duration-200 ease-out select-none hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400/60 active:scale-[0.96] aria-pressed:bg-white aria-pressed:text-zinc-950 aria-pressed:shadow-[0_0_0_1px_rgb(0_0_0/0.06),0_1px_2px_rgb(0_0_0/0.1)] motion-reduce:active:scale-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:aria-pressed:bg-zinc-700 dark:aria-pressed:text-white"
            >
              {item.short}
            </button>
          ))}
        </div>
      )}
      <span className="sr-only" aria-live="polite">{announce}</span>
      <style>{`
        .tz-char { display: inline-block; animation: tz-in 520ms cubic-bezier(0.22, 1, 0.36, 1) both; }
        .tz-swap { animation: tz-in 520ms cubic-bezier(0.22, 1, 0.36, 1) both; }
        @keyframes tz-in { from { opacity: 0; transform: translateY(0.35em); filter: blur(6px); } }
        @media (prefers-reduced-motion: reduce) {
          .tz-char, .tz-swap { animation: none; }
        }
      `}</style>
    </div>
  );
}
