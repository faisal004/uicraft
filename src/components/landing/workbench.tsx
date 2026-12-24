"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";

import { pixelMorph } from "@/components/landing/pixel-morph";
import metal from "@/components/landing/metal.module.css";
import { cn } from "@/lib/utils";

export type Exhibit = {
  lab: { slug: string; title: string; href: string };
  component: { slug: string; title: string; href: string };
};

type Side = "lab" | "component";
type View = { index: number; side: Side };

const STAY = 7600;
const PRESS_AFTER = 3600;

const loadComponents = () => import("@/components/library/demos");
const BenchComponent = dynamic(() => loadComponents().then((mod) => mod.ComponentBench), { ssr: false });

const experiments: Record<string, { load: () => Promise<unknown>; Demo: ComponentType }> = {
  "vault-card": experiment(() => import("@/components/mdx/vault-card").then((mod) => mod.VaultCard)),
  "waving-flag": experiment(() => import("@/components/mdx/waving-flag").then((mod) => mod.WavingFlagBench)),
  "zigzag-fold": experiment(() => import("@/components/mdx/zigzag-fold").then((mod) => mod.ZigzagFold)),
  "svg-claw": experiment(() => import("@/components/mdx/svg-claw").then((mod) => mod.SvgClawDemo)),
  "text-to-particles": experiment(() => import("@/components/mdx/text-to-particles").then((mod) => mod.TextToParticlesDemo)),
  "blob-carousel": experiment(() => import("@/components/mdx/blob-carousel").then((mod) => mod.BlobCarousel)),
  "blob-morph": experiment(() => import("@/components/mdx/blob-morph").then((mod) => mod.BlobMorph)),
  "silhouette-morph": experiment(() => import("@/components/mdx/silhouette-morph").then((mod) => mod.SilhouetteMorph)),
};

function experiment(load: () => Promise<ComponentType>) {
  return { load, Demo: dynamic(load, { ssr: false }) as ComponentType };
}

const viewKey = (view: View) => `${view.index}-${view.side}`;

function follow(view: View, count: number): View {
  return view.side === "lab"
    ? { index: view.index, side: "component" }
    : { index: (view.index + 1) % count, side: "lab" };
}

/** Shows one lab experiment at a time turning into the component made from it. Runs on its own until someone touches it. */
export function Workbench({ exhibits, className }: { exhibits: Exhibit[]; className?: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ index: 0, side: "lab" });
  const pixelsRef = useRef<HTMLCanvasElement>(null);
  const [leaving, setLeaving] = useState<View | null>(null);
  const [touring, setTouring] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [visible, setVisible] = useState(false);

  const exhibit = exhibits[view.index];
  const current = exhibit[view.side];
  const key = viewKey(view);

  function show(next: View) {
    if (viewKey(next) === key) return;
    setLeaving(view);
    setView(next);
  }

  function choose(next: View) {
    setTouring(false);
    show(next);
  }

  function step(by: number) {
    choose({ index: (view.index + by + exhibits.length) % exhibits.length, side: view.side });
  }

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.3 });
    if (rootRef.current) observer.observe(rootRef.current);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (!leaving) return;
    const from = stageRef.current?.querySelector<HTMLElement>("[data-layer=leaving]");
    const to = stageRef.current?.querySelector<HTMLElement>("[data-layer=current]");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!from || !to || !pixelsRef.current || reduced) {
      setLeaving(null);
      return;
    }
    return pixelMorph(pixelsRef.current, from, to, () => setLeaving(null));
  }, [leaving, key]);

  useEffect(() => {
    if (!touring || hovered || !visible) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const next = follow(view, exhibits.length);
    if (next.side === "lab") experiments[exhibits[next.index].lab.slug].load();
    else loadComponents();
    const press = window.setTimeout(() => {
      stageRef.current?.querySelector<HTMLButtonElement>("[data-layer=current] :is([aria-label^=Next], [aria-label^='Show next'], .zigzag-fold-controls button)")?.click();
    }, PRESS_AFTER);
    const advance = window.setTimeout(() => {
      if (document.hidden) return;
      setLeaving(view);
      setView(next);
    }, STAY);
    return () => {
      window.clearTimeout(press);
      window.clearTimeout(advance);
    };
  }, [touring, hovered, visible, view, exhibits]);

  const control =
    cn(metal.round, "size-9 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-(--craft-accent)");

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label="Workbench: lab experiments and the components made from them"
      onPointerEnter={(event) => event.pointerType === "mouse" && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onPointerDownCapture={() => setTouring(false)}
      onFocusCapture={(event) => event.target.matches(":focus-visible") && setTouring(false)}
      className={cn("flex min-w-0 flex-col border-foreground/10 bg-(--craft-page)", className)}
    >
      <div className={cn(metal.bar, "flex h-12 shrink-0 items-center gap-2.5 border-b border-foreground/10 pr-3 pl-4 text-[13px]")}>
        <span className={cn("truncate transition-colors", view.side === "lab" ? "text-foreground" : "text-foreground/45")}>
          {exhibit.lab.title}
        </span>
        <ArrowRight className="size-3.5 shrink-0 text-foreground/40" aria-label="became" />
        <span className={cn("truncate transition-colors", view.side === "component" ? "text-foreground" : "text-foreground/45")}>
          {exhibit.component.title}
        </span>
        <Link
          href={current.href}
          aria-label={`Open ${current.title}`}
          className="ml-auto flex shrink-0 items-center gap-2 rounded-full text-foreground/70 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--craft-accent)"
        >
          Open
          <span className={cn(metal.round, metal.linked, "size-7")}>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </span>
        </Link>
      </div>

      <div ref={stageRef} className={cn(metal.stage, "workbench-stage relative isolate min-h-0 flex-1 overflow-hidden")}>
        {(leaving ? [leaving, view] : [view]).map((item) => {
          const isCurrent = item === view;
          const { Demo } = experiments[exhibits[item.index].lab.slug];
          return (
            <div
              key={viewKey(item)}
              data-layer={isCurrent ? "current" : "leaving"}
              inert={!isCurrent}
              className="workbench-layer"
            >
              {item.side === "lab" ? <Demo /> : <BenchComponent slug={exhibits[item.index].component.slug} />}
            </div>
          );
        })}
        {leaving ? <canvas ref={pixelsRef} key={`pixels-${key}`} aria-hidden="true" className="pointer-events-none absolute inset-0 z-1 size-full" /> : null}
      </div>

      <div className={cn(metal.bar, "flex h-16 shrink-0 items-center justify-between border-t border-foreground/10 px-3")}>
        <div role="group" aria-label="Version" className={cn(metal.track, "relative grid grid-cols-2 p-1")}>
          <span
            aria-hidden="true"
            className={cn(metal.thumb, "absolute inset-y-1 left-1 w-[calc(50%-0.25rem)]", view.side === "component" && "translate-x-full")}
          />
          {(["lab", "component"] as const).map((side) => (
            <button
              key={side}
              type="button"
              aria-pressed={side === view.side}
              onClick={() => choose({ index: view.index, side })}
              className="relative h-8 rounded-full px-4 text-xs text-foreground/60 transition-[color,scale] duration-200 ease-out hover:text-foreground focus-visible:outline-2 focus-visible:outline-(--craft-accent) active:scale-[0.97] motion-reduce:active:scale-100 aria-pressed:text-foreground"
            >
              {side === "lab" ? "Experiment" : "Component"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" aria-label="Previous pair" onClick={() => step(-1)} className={control}>
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <span className="min-w-12 text-center font-mono text-[11px] tabular-nums text-foreground/55">
            {view.index + 1} of {exhibits.length}
          </span>
          <button type="button" aria-label="Next pair" onClick={() => step(1)} className={control}>
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
