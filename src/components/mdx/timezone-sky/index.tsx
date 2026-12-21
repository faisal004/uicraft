"use client";

import { useEffect, useRef, useState } from "react";
import { Tabs } from "@base-ui/react/tabs";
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
  const paneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (thumbnail) return;
    let dispose = () => {};
    let cancelled = false;
    import("tweakpane").then(({ Pane }) => {
      if (cancelled || !paneRef.current) return;
      const state = { live: true, hour: 12 };
      const pane = new Pane({ container: paneRef.current, title: "Time", expanded: true });
      const apply = () => {
        forced.current = state.live ? null : state.hour;
        setPreview(forced.current);
        redraw.current();
      };
      const live = pane.addBinding(state, "live", { label: "Real time" });
      const hour = pane.addBinding(state, "hour", {
        label: "Hour",
        min: 0,
        max: 23.75,
        step: 0.25,
        format: (value: number) => `${String(Math.floor(value)).padStart(2, "0")}:${String(Math.round((value % 1) * 60)).padStart(2, "0")}`,
      });
      live.on("change", apply);
      hour.on("change", () => {
        state.live = false;
        pane.refresh();
        apply();
      });
      for (const [label, value] of [["Sunrise", 6], ["Noon", 12], ["Sunset", 18], ["Night", 22]] as const) {
        pane.addButton({ title: label }).on("click", () => {
          state.hour = value;
          state.live = false;
          pane.refresh();
          apply();
        });
      }
      pane.addButton({ title: "Back to real time" }).on("click", () => {
        state.live = true;
        pane.refresh();
        apply();
      });
      dispose = () => pane.dispose();
    });
    return () => {
      cancelled = true;
      dispose();
    };
  }, [thumbnail]);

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
    <div className={thumbnail ? "flex w-full flex-col items-center" : "craft-fill relative flex min-h-[560px] w-full flex-col items-center justify-center gap-6 py-16"}>
      {!thumbnail && <div ref={paneRef} data-og-hide className="absolute top-3 right-3 z-10 w-64" />}
      <div className="w-[min(100%,34rem)] overflow-hidden rounded-[24px] bg-white text-zinc-950 shadow-[0_0_0_1px_rgb(0_0_0/0.06),0_2px_4px_rgb(0_0_0/0.04),0_16px_40px_-16px_rgb(0_0_0/0.25)] dark:bg-zinc-900 dark:text-white dark:shadow-[0_0_0_1px_rgb(255_255_255/0.08),0_16px_40px_-16px_rgb(0_0_0/0.7)]">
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
        <Tabs.Root value={index} onValueChange={(value, details) => choose(Number(value), details.event.timeStamp)}>
          <Tabs.List
            aria-label="City"
            className="relative z-0 flex w-fit items-center rounded-full bg-zinc-100 p-1 shadow-[inset_0_1px_2px_rgb(0_0_0/0.06)] dark:bg-zinc-900 dark:shadow-[inset_0_1px_2px_rgb(0_0_0/0.5)]"
          >
            {cities.map((item, i) => (
              <Tabs.Tab
                key={item.zone}
                value={i}
                className="h-8 rounded-full px-3.5 text-sm font-medium whitespace-nowrap text-zinc-500 outline-none select-none transition-[color,scale] duration-200 ease-out hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400/60 active:scale-[0.97] data-[active]:text-zinc-950 motion-reduce:active:scale-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:data-[active]:text-white"
              >
                {item.short}
              </Tabs.Tab>
            ))}
            <Tabs.Indicator className="absolute top-(--active-tab-top) left-0 -z-10 h-(--active-tab-height) w-(--active-tab-width) translate-x-(--active-tab-left) rounded-full bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.06),0_1px_2px_rgb(0_0_0/0.1),0_2px_6px_-2px_rgb(0_0_0/0.08)] transition-[translate,width] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none dark:bg-zinc-700 dark:shadow-[0_0_0_1px_rgb(255_255_255/0.08),inset_0_1px_0_rgb(255_255_255/0.08),0_2px_6px_-1px_rgb(0_0_0/0.5)]" />
          </Tabs.List>
        </Tabs.Root>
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
