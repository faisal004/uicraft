"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";

function Loading() {
  return <div className="aspect-video w-full animate-pulse rounded-[20px] bg-white/5" />;
}

const loaders: Record<string, ComponentType> = {
  "lighthouse-beacon": dynamic(() => import("./experiments/01-lighthouse-beacon"), { ssr: false, loading: Loading }),
  "day-to-night": dynamic(() => import("./experiments/02-day-to-night"), { ssr: false, loading: Loading }),
  "weather-clear": dynamic(() => import("./experiments/03-weather-clear"), { ssr: false, loading: Loading }),
  seasons: dynamic(() => import("./experiments/04-seasons"), { ssr: false, loading: Loading }),
  flashlight: dynamic(() => import("./experiments/05-flashlight"), { ssr: false, loading: Loading }),
  "lamp-relight": dynamic(() => import("./experiments/06-lamp-relight"), { ssr: false, loading: Loading }),
  "focus-pull": dynamic(() => import("./experiments/07-focus-pull"), { ssr: false, loading: Loading }),
  "depth-fog": dynamic(() => import("./experiments/08-depth-fog"), { ssr: false, loading: Loading }),
  "parallax-relight": dynamic(() => import("./experiments/09-parallax-relight"), { ssr: false, loading: Loading }),
  "water-ripples": dynamic(() => import("./experiments/10-water-ripples"), { ssr: false, loading: Loading }),
  download: dynamic(() => import("./experiments/11-download"), { ssr: false, loading: Loading }),
  subscribe: dynamic(() => import("./experiments/12-subscribe"), { ssr: false, loading: Loading }),
  "book-a-call": dynamic(() => import("./experiments/13-book-a-call"), { ssr: false, loading: Loading }),
  plant: dynamic(() => import("./experiments/14-plant"), { ssr: false, loading: Loading }),
  deploy: dynamic(() => import("./experiments/15-deploy"), { ssr: false, loading: Loading }),
};

export function ExperimentLoader({ slug }: { slug: string }) {
  const Experiment = loaders[slug];
  return Experiment ? <Experiment /> : null;
}
