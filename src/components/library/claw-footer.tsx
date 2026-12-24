"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type FooterColumn = {
  title: string;
  links: { label: string; href: string }[];
};

export type ClawFooterProps = {
  word: string;
  letter?: number;
  columns?: FooterColumn[];
  children?: ReactNode;
  speed?: number;
  replayOnHover?: boolean;
  className?: string;
  wordClassName?: string;
};

type Metrics = {
  width: number;
  bottom: number;
  charX: number;
  left: number;
  right: number;
  top: number;
};

const FONT_SIZE = 240;
const BASELINE = 300;
const REACH = 58;
const BITE = 34;
const SPREAD = 26;
const TIMING = { approach: 1300, beat: 160, open: 280, lift: 220, retreat: 800 };
const PLACED = TIMING.approach;
const OPENING = PLACED + TIMING.beat;
const OPENED = OPENING + TIMING.open;
const LIFTED = OPENED + TIMING.lift;
const END = LIFTED + TIMING.retreat;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const between = (time: number, from: number, to: number) => clamp((time - from) / (to - from));
const easeOut = (value: number) => 1 - (1 - value) ** 3;
const easeIn = (value: number) => value ** 3;
const easeInOut = (value: number) =>
  value < 0.5 ? 4 * value ** 3 : 1 - (2 - 2 * value) ** 3 / 2;

function clawPose(time: number, travel: number) {
  const holding = time < OPENING;
  const lift = 18 * easeInOut(between(time, OPENED, LIFTED));
  const retreat = (travel - 18) * easeIn(between(time, LIFTED, END));
  const approach = travel * (1 - easeInOut(between(time, 0, PLACED)));
  const swing = Math.sin(time / 210) * 2.4 * (1 - easeOut(between(time, 0, PLACED)));

  return {
    holding,
    offset: holding ? approach : lift + retreat,
    angle: SPREAD * easeOut(between(time, OPENING, OPENED)),
    swing,
  };
}

export function ClawFooter({
  word,
  letter = 0,
  columns = [],
  children,
  speed = 1,
  replayOnHover = true,
  className,
  wordClassName,
}: ClawFooterProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const textRef = useRef<SVGTextElement>(null);
  const letterRef = useRef<SVGGElement>(null);
  const armRef = useRef<SVGGElement>(null);
  const leftRef = useRef<SVGPathElement>(null);
  const rightRef = useRef<SVGPathElement>(null);
  const replayRef = useRef<() => void>(() => undefined);
  const [metrics, setMetrics] = useState<Metrics | null>(null);

  const position = Math.min(Math.max(0, letter), word.length - 1);
  const character = word[position];

  useEffect(() => {
    let cancelled = false;

    document.fonts.ready.then(() => {
      const text = textRef.current;
      const context = document.createElement("canvas").getContext("2d");
      if (cancelled || !text || !context) return;

      const style = getComputedStyle(text);
      context.font = `${style.fontStyle} ${style.fontWeight} ${FONT_SIZE}px ${style.fontFamily}`;
      const ink = context.measureText(character);
      const charX = text.getStartPositionOfChar(position).x;

      setMetrics({
        width: text.getComputedTextLength(),
        bottom: Math.max(4, context.measureText(word).actualBoundingBoxDescent),
        charX,
        left: charX - ink.actualBoundingBoxLeft,
        right: charX + ink.actualBoundingBoxRight,
        top: BASELINE - ink.actualBoundingBoxAscent,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [character, position, word, wordClassName]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!metrics || !svg) return;

    const center = (metrics.left + metrics.right) / 2;
    const joint = metrics.top - REACH;
    const travel = metrics.top + BASELINE;
    let frame = 0;
    let started = false;

    function paint(time: number) {
      const pose = clawPose(time, travel);
      const swing = `rotate(${pose.swing} ${center} ${-travel})`;
      armRef.current?.setAttribute(
        "transform",
        `${swing} translate(${center} ${joint - pose.offset})`,
      );
      leftRef.current?.setAttribute("transform", `rotate(${pose.angle})`);
      rightRef.current?.setAttribute("transform", `rotate(${-pose.angle})`);
      letterRef.current?.setAttribute(
        "transform",
        pose.holding ? `${swing} translate(0 ${-pose.offset})` : "",
      );
    }

    function play(from: number, to: number, done?: () => void) {
      const begin = performance.now();
      const length = Math.abs(to - from) / Math.max(0.1, speed);

      function tick(now: number) {
        const progress = clamp((now - begin) / length);
        paint(from + (to - from) * progress);
        if (progress < 1) {
          frame = requestAnimationFrame(tick);
          return;
        }
        frame = 0;
        done?.();
      }

      frame = requestAnimationFrame(tick);
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      paint(END);
      return;
    }

    paint(0);
    replayRef.current = () => {
      if (started && !frame) play(END, 0, () => play(0, END));
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || started) return;
        started = true;
        observer.disconnect();
        play(0, END);
      },
      { threshold: 0.4 },
    );
    observer.observe(svg);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      replayRef.current = () => undefined;
    };
  }, [metrics, speed]);

  const width = metrics?.width ?? word.length * FONT_SIZE * 0.6;
  const height = BASELINE + (metrics?.bottom ?? 4) + 8;
  const halfWidth = metrics ? (metrics.right - metrics.left) / 2 : 0;
  const finger = (side: 1 | -1) =>
    `M 0 0 L ${side * (halfWidth + 22)} ${REACH * 0.45} L ${side * (halfWidth + 5)} ${REACH + BITE}`;

  return (
    <footer className={cn("w-full overflow-hidden bg-background text-foreground", className)}>
      {children || columns.length > 0 ? (
        <div className="flex flex-wrap justify-between gap-x-16 gap-y-10 px-6 pt-10 sm:px-10">
          <div className="max-w-xs text-sm text-muted-foreground">{children}</div>
          <div className="flex flex-wrap gap-x-14 gap-y-8">
            {columns.map((column) => (
              <nav key={column.title} aria-label={column.title}>
                <p className="text-sm font-medium">{column.title}</p>
                <ul className="mt-3 space-y-2">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      <a
                        href={link.href}
                        className="text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>
      ) : null}

      <svg
        ref={svgRef}
        role="img"
        aria-label={word}
        viewBox={`-24 0 ${width + 48} ${height}`}
        onPointerEnter={() => {
          if (replayOnHover) replayRef.current();
        }}
        className={cn("block w-full font-bold select-none", wordClassName)}
      >
        <text ref={textRef} x="0" y={BASELINE} fontSize={FONT_SIZE} fill="currentColor">
          {word.slice(0, position)}
          <tspan visibility={metrics ? "hidden" : undefined}>{character}</tspan>
          {word.slice(position + 1)}
        </text>
        {metrics ? (
          <>
            <g ref={letterRef}>
              <text x={metrics.charX} y={BASELINE} fontSize={FONT_SIZE} fill="currentColor">
                {character}
              </text>
            </g>
            <g
              ref={armRef}
              fill="none"
              stroke="currentColor"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M 0 -4000 V 0" />
              <path ref={leftRef} d={finger(-1)} />
              <path ref={rightRef} d={finger(1)} />
              <circle r="13" className="fill-background" />
            </g>
          </>
        ) : null}
      </svg>
    </footer>
  );
}
