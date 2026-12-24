"use client";

import { useEffect, useRef } from "react";

import { useChristmas } from "@/lib/use-christmas";

const AREA_PER_FLAKE = 14000;
const MAX_FLAKES = 110;

/** Snow over the whole window. Skipped for reduced motion and inside embedded demos. */
export function ChristmasSnow() {
  const christmas = useChristmas();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || window.self !== window.top) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const flakes = Array.from({ length: MAX_FLAKES }, () => {
      const depth = Math.random();
      return {
        x: Math.random(),
        y: Math.random(),
        radius: 1 + depth * 2.2,
        speed: 18 + depth * 38,
        sway: 6 + Math.random() * 16,
        phase: Math.random() * Math.PI * 2,
        opacity: 0.35 + depth * 0.5,
      };
    });
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;

    function resize() {
      if (!canvas || !context) return;
      const ratio = Math.min(2, window.devicePixelRatio);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    }

    function draw(now: number) {
      if (!context) return;
      const elapsed = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      context.clearRect(0, 0, width, height);
      context.fillStyle = document.documentElement.classList.contains("dark") ? "#fff" : "#9db6fa";
      const count = Math.min(MAX_FLAKES, Math.round((width * height) / AREA_PER_FLAKE));
      for (const flake of flakes.slice(0, count)) {
        flake.y = (flake.y + (flake.speed * elapsed) / height) % 1;
        const x = flake.x * width + Math.sin(now / 1600 + flake.phase) * flake.sway;
        context.globalAlpha = flake.opacity;
        context.beginPath();
        context.arc(x, flake.y * (height + 8) - 4, flake.radius, 0, Math.PI * 2);
        context.fill();
      }
      frame = requestAnimationFrame(draw);
    }

    function start() {
      cancelAnimationFrame(frame);
      context?.clearRect(0, 0, width, height);
      last = 0;
      if (!reducedMotion.matches) frame = requestAnimationFrame(draw);
    }

    resize();
    start();
    window.addEventListener("resize", resize);
    reducedMotion.addEventListener("change", start);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      reducedMotion.removeEventListener("change", start);
    };
  }, [christmas]);

  if (!christmas) return null;

  return <canvas ref={canvasRef} data-og-hide aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 size-full" />;
}
