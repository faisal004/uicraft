"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

export type ParticleTextProps = {
  words: string[];
  interval?: number;
  gap?: number;
  size?: number;
  scatter?: number;
  repel?: number;
  className?: string;
};

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  pull: number;
};

const MAX_PARTICLES = 12_000;
const DAMPING = 0.82;
const STEP = 1000 / 60;

function shuffle<T>(items: T[]) {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function ParticleText({
  words,
  interval = 2600,
  gap = 1.25,
  size = 1.2,
  scatter = 90,
  repel = 44,
  className,
}: ParticleTextProps) {
  const textRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rebuildRef = useRef<() => void>(() => undefined);
  const [turn, setTurn] = useState(0);
  const word = words[turn % words.length] ?? "";

  useEffect(() => {
    if (words.length < 2 || interval <= 0) return;
    const timer = setInterval(() => {
      if (!document.hidden) setTurn((value) => value + 1);
    }, interval);
    return () => clearInterval(timer);
  }, [interval, words.length]);

  useEffect(() => {
    const text = textRef.current;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!text || !canvas || !context) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pointer = { x: -9999, y: -9999 };
    let particles: Particle[] = [];
    let origin = { left: 0, top: 0 };
    let frame = 0;
    let last = 0;
    let visible = false;
    let disposed = false;

    function sample(width: number, height: number) {
      const mask = document.createElement("canvas");
      mask.width = Math.max(1, Math.ceil(width));
      mask.height = Math.max(1, Math.ceil(height));
      const ink = mask.getContext("2d", { willReadFrequently: true });
      if (!ink || !text) return [];

      const style = getComputedStyle(text);
      ink.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      if (style.letterSpacing !== "normal") ink.letterSpacing = style.letterSpacing;
      const content = text.textContent ?? "";
      const metrics = ink.measureText(content);
      const baseline =
        height / 2 + (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
      ink.fillText(content, 0, baseline);

      const { data } = ink.getImageData(0, 0, mask.width, mask.height);
      let spacing = Math.max(1, gap);
      let points: [number, number][] = [];
      do {
        points = [];
        for (let y = 0; y < mask.height; y += spacing) {
          for (let x = 0; x < mask.width; x += spacing) {
            const alpha = data[(Math.floor(y) * mask.width + Math.floor(x)) * 4 + 3];
            if (alpha > 120) points.push([x + scatter, y + scatter]);
          }
        }
        spacing *= 1.25;
      } while (points.length > MAX_PARTICLES);

      return shuffle(points);
    }

    function rebuild() {
      if (disposed || !text || !canvas || !context) return;
      const width = text.offsetWidth;
      const height = text.offsetHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round((width + scatter * 2) * ratio);
      canvas.height = Math.round((height + scatter * 2) * ratio);
      canvas.style.width = `${width + scatter * 2}px`;
      canvas.style.height = `${height + scatter * 2}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);

      const wrapper = text.parentElement!;
      const nextOrigin = { left: wrapper.offsetLeft, top: wrapper.offsetTop };
      const shiftX = particles.length ? origin.left - nextOrigin.left : 0;
      const shiftY = particles.length ? origin.top - nextOrigin.top : 0;
      origin = nextOrigin;

      const points = sample(width, height);
      const total = points.length ? Math.max(points.length, particles.length) : 0;
      const previous = particles;

      particles = Array.from({ length: Math.min(total, MAX_PARTICLES) }, (_, index) => {
        const [targetX, targetY] = points[index % points.length];
        const existing =
          previous[index] ??
          (previous.length ? previous[Math.floor(Math.random() * previous.length)] : undefined);
        const angle = Math.random() * Math.PI * 2;
        const distance = Math.random() * scatter;

        return {
          x: existing ? existing.x + shiftX : targetX + Math.cos(angle) * distance,
          y: existing ? existing.y + shiftY : targetY + Math.sin(angle) * distance,
          vx: existing?.vx ?? 0,
          vy: existing?.vy ?? 0,
          targetX,
          targetY,
          pull: 0.02 + Math.random() * 0.04,
        };
      });

      if (reducedMotion) {
        for (const particle of particles) {
          particle.x = particle.targetX;
          particle.y = particle.targetY;
        }
      }

      text.style.color = "transparent";
      draw();
      wake();
    }

    function advance() {
      let moving = false;
      for (const particle of particles) {
        const dx = particle.x - pointer.x;
        const dy = particle.y - pointer.y;
        const distance = Math.hypot(dx, dy);
        if (distance < repel && distance > 0) {
          const force = (1 - distance / repel) * 3;
          particle.vx += (dx / distance) * force;
          particle.vy += (dy / distance) * force;
        }
        particle.vx = (particle.vx + (particle.targetX - particle.x) * particle.pull) * DAMPING;
        particle.vy = (particle.vy + (particle.targetY - particle.y) * particle.pull) * DAMPING;
        particle.x += particle.vx;
        particle.y += particle.vy;
        if (
          Math.abs(particle.vx) + Math.abs(particle.vy) > 0.02 ||
          Math.abs(particle.targetX - particle.x) + Math.abs(particle.targetY - particle.y) > 0.1
        ) {
          moving = true;
        }
      }
      return moving;
    }

    function draw() {
      if (!canvas || !context) return;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = getComputedStyle(canvas).color;
      context.beginPath();
      for (const particle of particles) context.rect(particle.x, particle.y, size, size);
      context.fill();
    }

    function tick(now: number) {
      let moving = true;
      let steps = 0;
      while (now - last >= STEP && steps < 4) {
        moving = advance();
        last += STEP;
        steps += 1;
      }
      if (steps === 4) last = now;
      if (steps > 0) draw();
      frame = moving && visible ? requestAnimationFrame(tick) : 0;
    }

    function wake() {
      if (frame || !visible || reducedMotion) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }

    function onPointerMove(event: PointerEvent) {
      if (!visible || !canvas) return;
      const rect = canvas.getBoundingClientRect();
      const wasNear = pointer.x > -9999;
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const near =
        x > scatter - repel &&
        y > scatter - repel &&
        x < rect.width - scatter + repel &&
        y < rect.height - scatter + repel;
      pointer.x = near ? x : -9999;
      pointer.y = near ? y : -9999;
      if (near || wasNear) wake();
    }

    const resizeObserver = new ResizeObserver(rebuild);
    const themeObserver = new MutationObserver(draw);
    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      wake();
    });

    rebuildRef.current = rebuild;
    document.fonts.ready.then(() => {
      if (disposed) return;
      resizeObserver.observe(text);
      intersectionObserver.observe(canvas);
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme"],
    });
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      rebuildRef.current = () => undefined;
    };
  }, [gap, repel, scatter, size]);

  useEffect(() => {
    if (turn > 0) rebuildRef.current();
  }, [turn, word]);

  return (
    <span className={cn("relative inline-block whitespace-nowrap", className)}>
      <span className="sr-only">{words.join(", ")}</span>
      <span ref={textRef} aria-hidden="true" className="inline-block">
        {word}
      </span>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute max-w-none"
        style={{ left: -scatter, top: -scatter }}
      />
    </span>
  );
}
