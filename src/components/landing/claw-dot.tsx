"use client";

import { useEffect, useRef, useState } from "react";

import { Mascot } from "@/components/mascot";
import { CLAW_END, clawPose } from "@/components/mdx/svg-claw";

// Scene in viewBox units (500 × 250). The word is "uicraft" with a dotless i.
const BASELINE = 168;
const FONT = 96;
const STEM = { width: 13, height: 47 };
const GAP = 7; // space either side of the stem
// above: from the dot centre to the stem top, enough for the lower finger to pass over the letters.
// grip: from the claw's joint to the dot centre.
const DOT = { size: 19, above: 23, grip: 24, startY: -80 };
const STROKE = 1.8;
// Closed, each fingertip rests on the dot's edge, so half a stroke sits outside it.
const TOUCH = DOT.size / 2 + STROKE / 2;
const FINGER = `L 12 ${TOUCH + 3.5} L ${DOT.grip + 1} ${TOUCH}`;
const OPEN = 0.45; // the lab claw opens 30 degrees, which would hit the u here
const END = CLAW_END + 200;

/** The SVG claw technique as a wordmark: a claw drops the dot onto the i. Hover or tap to replay. */
export function ClawDot({ wide = false }: { wide?: boolean }) {
  const sceneRef = useRef<HTMLButtonElement>(null);
  const uRef = useRef<SVGTextElement>(null);
  const craftRef = useRef<SVGTextElement>(null);
  const carriageRef = useRef<SVGGElement>(null);
  const upperRef = useRef<SVGGElement>(null);
  const lowerRef = useRef<SVGGElement>(null);
  const dotRef = useRef<SVGGElement>(null);
  const edgeRef = useRef(0);
  const frameRef = useRef(0);
  const [layout, setLayout] = useState<{ start: number; stemX: number; craftX: number } | null>(null);

  // Centre the word once the font has loaded and the two text runs can be measured.
  useEffect(() => {
    document.fonts.ready.then(() => {
      const u = uRef.current?.getComputedTextLength() ?? 0;
      const craft = craftRef.current?.getComputedTextLength() ?? 0;
      if (!u || !craft) return;
      const start = (500 - (u + GAP + STEM.width + GAP + craft)) / 2;
      const stemX = start + u + GAP;
      setLayout({ start, stemX, craftX: stemX + STEM.width + GAP });
    });
  }, []);

  const dotX = layout ? layout.stemX + STEM.width / 2 : 0;
  const dotY = BASELINE - STEM.height - DOT.above;
  const inset = (layout?.start ?? 85) - 6;
  const viewBox = wide ? `${inset} 74 ${500 - inset * 2} 82` : "0 0 500 250";

  function paint(time: number) {
    const jointX = wide ? dotX - DOT.grip : dotX;
    const jointY = wide ? dotY : dotY - DOT.grip;
    const travel = wide ? jointX - edgeRef.current + DOT.grip + DOT.size : jointY - DOT.startY;
    const pose = clawPose(time, 0, travel, 0);
    const angle = pose.angle * OPEN;
    const x = wide ? jointX - pose.offset : jointX;
    const y = wide ? jointY : jointY - pose.offset;
    const orientation = wide ? "" : "rotate(90)";
    carriageRef.current?.setAttribute("transform", `translate(${x} ${y}) ${orientation}`);
    upperRef.current?.setAttribute("transform", `rotate(${-angle})`);
    lowerRef.current?.setAttribute("transform", `rotate(${angle})`);
    const mascotX = pose.holding && wide ? x + DOT.grip : dotX;
    const mascotY = pose.holding && !wide ? y + DOT.grip : dotY;
    dotRef.current?.setAttribute("transform", `translate(${mascotX - DOT.size / 2} ${mascotY - DOT.size / 2})`);
  }

  /** Finds the footer's own left edge in viewBox units, so the claw comes from there and not from the padding. */
  function measureEdge() {
    const matrix = sceneRef.current?.querySelector("svg")?.getScreenCTM();
    const footer = sceneRef.current?.closest("footer");
    if (matrix && footer) edgeRef.current = (footer.getBoundingClientRect().left - matrix.e) / matrix.a;
  }

  function play() {
    if (frameRef.current) return; // already running
    measureEdge();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      paint(END);
      return;
    }
    const started = performance.now();
    const tick = (now: number) => {
      const time = Math.min(END, now - started);
      paint(time);
      frameRef.current = time < END ? requestAnimationFrame(tick) : 0;
    };
    frameRef.current = requestAnimationFrame(tick);
  }

  useEffect(() => {
    if (!layout) return;
    measureEdge();
    paint(END);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry || entry.intersectionRatio < 0.5) return;
        observer.disconnect();
        play();
      },
      { threshold: 0.5 },
    );
    if (sceneRef.current) observer.observe(sceneRef.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    };
    // Playback reads the measured layout through paint's closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, wide]);

  return (
    <button
      type="button"
      ref={sceneRef}
      onPointerEnter={play}
      onClick={play}
      aria-label="Replay the UICraft mascot drop"
      className={`block w-full cursor-pointer text-foreground focus-visible:outline-2 focus-visible:outline-(--craft-accent) ${wide ? "" : "max-w-sm"}`}
    >
      <svg
        viewBox={viewBox}
        preserveAspectRatio={wide ? "xMidYMax meet" : undefined}
        className={`block w-full ${wide ? "aspect-[4/1] overflow-visible" : ""}`}
        aria-hidden="true"
      >
        <g
          fill="currentColor"
          fontFamily="var(--font-geist-sans), Arial, sans-serif"
          fontSize={FONT}
          fontWeight="800"
          letterSpacing="-3"
          opacity={layout ? 1 : 0}
        >
          <text ref={uRef} x={layout?.start ?? 0} y={BASELINE}>u</text>
          <rect x={layout?.stemX ?? 0} y={BASELINE - STEM.height} width={STEM.width} height={STEM.height} rx="1" />
          <text ref={craftRef} x={layout?.craftX ?? 0} y={BASELINE}>craft</text>
        </g>
        {layout ? (
          <>
            <g ref={dotRef} transform={`translate(${dotX - DOT.size / 2} ${-DOT.size})`}>
              <Mascot size={DOT.size} />
            </g>
            <g
              ref={carriageRef}
              fill="none"
              stroke="currentColor"
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              pointerEvents="none"
              transform={`translate(${dotX} -400)`}
            >
              <path d="M -4000 0 H 0" />
              <g ref={upperRef}><path d={`M 0 0 ${FINGER}`} transform="scale(1 -1)" /></g>
              <g ref={lowerRef}><path d={`M 0 0 ${FINGER}`} /></g>
              <circle r="4.5" fill="var(--craft-sidebar)" />
            </g>
          </>
        ) : null}
      </svg>
    </button>
  );
}
