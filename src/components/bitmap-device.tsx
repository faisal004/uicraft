"use client";

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";

import { cn } from "@/lib/utils";

export type DrawChannel = (context: CanvasRenderingContext2D, size: number, frame: number) => void;

export type PixelChannel = { name: string; draw: DrawChannel };

const drawRocket: DrawChannel = (context, size, frame) => {
  const tick = frame % 96;
  const lift = tick < 10 ? 0 : Math.round((Math.min(tick - 10, 65) / 65) ** 1.35 * 96);
  const launched = tick >= 10;

  context.save();
  context.scale(size / 64, size / 64);

  const sky = context.createLinearGradient(0, 0, 0, 64);
  sky.addColorStop(0, "#071226");
  sky.addColorStop(1, "#174568");
  context.fillStyle = sky;
  context.fillRect(0, 0, 64, 64);

  for (let i = 0; i < 30; i++) {
    const x = (i * 23 + 7) % 64;
    const y = (i * 17 + 5) % 43;
    context.fillStyle = (i + Math.floor(frame / 6)) % 5 === 0 ? "#ffffff" : "#7599b6";
    context.fillRect(x, y, 1, 1);
  }

  context.fillStyle = "#14273d";
  context.fillRect(0, 54, 64, 10);
  context.fillStyle = "#354a5b";
  context.fillRect(0, 54, 64, 2);
  context.fillStyle = "#607b8a";
  context.fillRect(23, 52, 18, 3);
  context.fillStyle = "#253c51";
  context.fillRect(8, 29, 2, 25);
  for (let y = 31; y < 52; y += 5) context.fillRect(8, y, 9, 1);

  if (launched && tick < 85) {
    const spread = Math.min(18, Math.floor((tick - 10) / 3));
    for (let i = 0; i < 7; i++) {
      const x = 32 + (i - 3) * spread * 0.65;
      const y = 55 + ((i * 3 + frame) % 5);
      context.fillStyle = i % 2 ? "#b9c9c9" : "#e0e6db";
      context.beginPath();
      context.arc(x, y, 3 + (i % 3), 0, Math.PI * 2);
      context.fill();
    }
  }

  if (tick <= 75) {
    context.save();
    context.translate(32, 43 - lift);

    if (launched) {
      const flame = 10 + (frame % 3) * 2;
      context.fillStyle = "#f05a31";
      context.beginPath();
      context.moveTo(-4, 8);
      context.lineTo(0, 8 + flame);
      context.lineTo(4, 8);
      context.fill();
      context.fillStyle = "#ffe371";
      context.beginPath();
      context.moveTo(-2, 8);
      context.lineTo(0, 5 + flame);
      context.lineTo(2, 8);
      context.fill();
    }

    context.fillStyle = "#071b2d";
    context.fillRect(-6, -17, 12, 25);
    context.fillStyle = "#e8eee8";
    context.fillRect(-5, -17, 10, 23);
    context.fillStyle = "#b9d0d5";
    context.fillRect(2, -16, 3, 20);
    context.fillStyle = "#f35b48";
    context.beginPath();
    context.moveTo(-5, -17);
    context.lineTo(0, -27);
    context.lineTo(5, -17);
    context.fill();
    context.fillStyle = "#f35b48";
    context.beginPath();
    context.moveTo(-5, -2);
    context.lineTo(-10, 8);
    context.lineTo(-5, 6);
    context.moveTo(5, -2);
    context.lineTo(10, 8);
    context.lineTo(5, 6);
    context.fill();
    context.fillStyle = "#173b58";
    context.beginPath();
    context.arc(0, -10, 4, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#64d5e6";
    context.beginPath();
    context.arc(-1, -11, 2, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#f35b48";
    context.fillRect(-5, 2, 10, 2);
    context.restore();
  }

  context.restore();
};

const matrixGlyphs = [
  ["111", "101", "101", "101", "111"],
  ["010", "110", "010", "010", "111"],
  ["110", "001", "010", "100", "111"],
  ["111", "001", "011", "001", "111"],
  ["010", "101", "111", "101", "101"],
  ["110", "101", "110", "101", "110"],
  ["101", "101", "010", "101", "101"],
  ["010", "010", "111", "010", "010"],
];

const drawMatrix: DrawChannel = (context, size, frame) => {
  context.fillStyle = "#020907";
  context.fillRect(0, 0, size, size);

  const columns = Math.ceil(size / 5);
  for (let col = 0; col < columns; col++) {
    const speed = 1 + (col % 3);
    const head = (frame * speed + col * 19) % (size + 90) - 45;
    const length = 6 + (col % 6);

    for (let tail = 0; tail < length; tail++) {
      const y = head - tail * 7;
      if (y < -5 || y >= size) continue;
      const glyph = matrixGlyphs[(col * 11 + tail * 7 + Math.floor(frame / 5)) % matrixGlyphs.length];
      context.fillStyle = tail === 0 ? "#d9ffe5" : tail < 3 ? "#56f995" : tail < 6 ? "#18944e" : "#0c472b";
      for (let row = 0; row < 5; row++) {
        for (let bit = 0; bit < 3; bit++) {
          if (glyph[row][bit] === "1") context.fillRect(col * 5 + bit, y + row, 1, 1);
        }
      }
    }
  }
};

const drawStarfield: DrawChannel = (context, size, frame) => {
  context.fillStyle = "#03060f";
  context.fillRect(0, 0, size, size);

  const count = Math.max(28, Math.floor(size * 1.1));
  const cx = size / 2;
  const cy = size / 2;

  for (let i = 0; i < count; i++) {
    const angle = ((i * 47) % 360) * (Math.PI / 180);
    const seed = ((i * 97) % 1000) / 1000;
    const travel = ((frame * (0.8 + seed * 2.4) + seed * size * 2) % (size * 0.95)) / (size * 0.95);
    const radius = 1 + travel * travel * (size * 0.72);
    const x = Math.round(cx + Math.cos(angle) * radius);
    const y = Math.round(cy + Math.sin(angle) * radius);
    if (x < 0 || y < 0 || x >= size || y >= size) continue;

    const bright = travel > 0.75;
    const mid = travel > 0.4;
    context.fillStyle = bright ? "#ffffff" : mid ? "#9eb6ff" : "#3d4f7a";
    const streak = bright ? 2 + Math.floor(travel * 3) : 1;
    context.fillRect(x, y, streak, 1);
    if (bright) context.fillRect(x, y, 1, 1);
  }

  context.fillStyle = "#12182a";
  context.fillRect(Math.round(cx) - 1, Math.round(cy) - 1, 3, 3);
  context.fillStyle = "#6b7a9e";
  context.fillRect(Math.round(cx), Math.round(cy), 1, 1);
};

const drawEqualizer: DrawChannel = (context, size, frame) => {
  const sky = context.createLinearGradient(0, 0, 0, size);
  sky.addColorStop(0, "#0a1020");
  sky.addColorStop(1, "#121828");
  context.fillStyle = sky;
  context.fillRect(0, 0, size, size);

  const bars = Math.max(8, Math.floor(size / 4));
  const gap = Math.max(1, Math.floor(size / 64));
  const width = Math.max(2, Math.floor((size - gap * (bars + 1)) / bars));
  const floor = size - Math.max(2, Math.floor(size * 0.08));

  for (let i = 0; i < bars; i++) {
    const wave =
      0.35 +
      0.35 * Math.sin(frame * 0.18 + i * 0.7) +
      0.25 * Math.sin(frame * 0.31 + i * 1.3) +
      0.15 * Math.sin(frame * 0.09 + i);
    const height = Math.max(2, Math.round(wave * (floor - 4)));
    const x = gap + i * (width + gap);
    const y = floor - height;

    for (let row = 0; row < height; row++) {
      const t = row / height;
      context.fillStyle =
        t > 0.82 ? "#ffe08a" : t > 0.55 ? "#5ce1a2" : t > 0.28 ? "#2f9eef" : "#3155d9";
      context.fillRect(x, y + row, width, 1);
    }

    context.fillStyle = "#d7e0ea";
    context.fillRect(x, y, width, 1);
  }

  context.fillStyle = "#1c2436";
  context.fillRect(0, floor, size, size - floor);
  context.fillStyle = "#3a455c";
  context.fillRect(0, floor, size, 1);
};

const drawFire: DrawChannel = (context, size, frame) => {
  context.fillStyle = "#080604";
  context.fillRect(0, 0, size, size);

  const cols = size;
  for (let x = 0; x < cols; x++) {
    const edge = 1 - Math.abs(x / (size - 1) - 0.5) * 1.7;
    const flicker =
      0.55 +
      0.25 * Math.sin(frame * 0.35 + x * 0.4) +
      0.2 * Math.sin(frame * 0.17 + x * 0.9);
    const height = Math.max(2, Math.round(edge * flicker * size * 0.78));

    for (let row = 0; row < height; row++) {
      const y = size - 1 - row;
      const t = row / height;
      const wobble = Math.sin(frame * 0.4 + x * 0.55 + row * 0.2) * (1 - t) * 1.2;
      const px = Math.round(x + wobble);
      if (px < 0 || px >= size) continue;

      context.fillStyle =
        t > 0.78
          ? "#fff4c2"
          : t > 0.55
            ? "#ffb347"
            : t > 0.32
              ? "#ff6a2b"
              : t > 0.14
                ? "#d1341b"
                : "#6a1a12";
      context.fillRect(px, y, 1, 1);
    }
  }

  context.fillStyle = "#1a120c";
  context.fillRect(0, size - Math.max(2, Math.floor(size * 0.06)), size, size);
  for (let i = 0; i < Math.floor(size / 3); i++) {
    const x = (i * 13 + frame) % size;
    const y = size - 2 - ((i * 5 + Math.floor(frame / 2)) % 4);
    context.fillStyle = i % 2 ? "#3a2a1c" : "#2a1c12";
    context.fillRect(x, y, 2, 1);
  }
};

export const pixelChannels: PixelChannel[] = [
  { name: "Rocket launch", draw: drawRocket },
  { name: "Matrix rain", draw: drawMatrix },
  { name: "Starfield", draw: drawStarfield },
  { name: "Equalizer", draw: drawEqualizer },
  { name: "Fire", draw: drawFire },
];

const resolutions = [32, 64, 128] as const;
export type PixelResolution = (typeof resolutions)[number];

const screenSize = 768;

function drawStatic(context: CanvasRenderingContext2D, size: number) {
  const image = context.createImageData(size, size);
  const band = Math.random() * size;
  for (let index = 0; index < size * size; index++) {
    const bright = Math.abs(Math.floor(index / size) - band) < size * 0.08 ? 90 : 0;
    const level = Math.random() ** 1.6 * 190 + bright;
    image.data.set([level, level, level * 1.08, 255], index * 4);
  }
  context.putImageData(image, 0, 0);
}

function useScreen(
  canvas: RefObject<HTMLCanvasElement | null>,
  body: RefObject<HTMLElement | null>,
  draw: DrawChannel | undefined,
  resolution: number,
  shape: "round" | "square",
) {
  const lastDraw = useRef<DrawChannel | undefined>(undefined);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    const shell = body.current;
    if (!context || !shell || !draw) return;
    const bitmap = document.createElement("canvas");
    bitmap.width = bitmap.height = resolution;
    const picture = bitmap.getContext("2d");
    const sample = document.createElement("canvas");
    sample.width = sample.height = 8;
    const sampler = sample.getContext("2d", { willReadFrequently: true });
    const cell = screenSize / resolution;
    const mask = document.createElement("canvas");
    mask.width = mask.height = cell;
    const dot = mask.getContext("2d");
    if (!picture || !sampler || !dot) return;
    dot.beginPath();
    if (shape === "round") dot.arc(cell / 2, cell / 2, cell * 0.43, 0, Math.PI * 2);
    else dot.rect(cell * 0.07, cell * 0.07, cell * 0.86, cell * 0.86);
    dot.fill();
    const dots = context.createPattern(mask, "repeat");

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const changed = lastDraw.current !== undefined && lastDraw.current !== draw;
    lastDraw.current = draw;
    let snow = changed ? 7 : 0;
    let request = 0;
    let last = 0;
    let frame = 0;
    let visible = false;

    const paint = (noisy: boolean) => {
      picture.clearRect(0, 0, resolution, resolution);
      if (noisy) drawStatic(picture, resolution);
      else draw(picture, resolution, frame);

      context.globalCompositeOperation = "source-over";
      context.clearRect(0, 0, screenSize, screenSize);
      context.imageSmoothingEnabled = false;
      context.drawImage(bitmap, 0, 0, screenSize, screenSize);
      if (dots) {
        context.globalCompositeOperation = "destination-in";
        context.fillStyle = dots;
        context.fillRect(0, 0, screenSize, screenSize);
      }
      context.globalCompositeOperation = "lighter";
      context.globalAlpha = 0.3;
      context.imageSmoothingEnabled = true;
      context.drawImage(bitmap, 0, 0, screenSize, screenSize);
      context.globalAlpha = 1;

      sampler.drawImage(bitmap, 0, 0, 8, 8);
      const { data } = sampler.getImageData(0, 0, 8, 8);
      const sum = [0, 0, 0];
      for (let index = 0; index < data.length; index += 4) {
        for (let channel = 0; channel < 3; channel++) sum[channel] += data[index + channel];
      }
      shell.style.setProperty(
        "--glow",
        `rgb(${sum.map((total) => Math.min(255, Math.round((total / 64) * 1.7))).join(" ")})`,
      );
    };
    const step = (now: number) => {
      request = requestAnimationFrame(step);
      if (now - last < (snow > 0 ? 42 : 85)) return;
      last = now;
      paint(snow > 0);
      if (snow > 0) snow--;
      else frame++;
    };
    const sync = () => {
      cancelAnimationFrame(request);
      if (still.matches) {
        frame = 40;
        paint(false);
      } else if (visible) request = requestAnimationFrame(step);
    };
    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });

    watcher.observe(context.canvas);
    still.addEventListener("change", sync);
    return () => {
      cancelAnimationFrame(request);
      watcher.disconnect();
      still.removeEventListener("change", sync);
    };
  }, [body, canvas, draw, resolution, shape]);
}

let audio: AudioContext | null = null;

function click() {
  audio ??= new AudioContext();
  if (audio.state === "suspended") {
    void audio.resume();
    return;
  }
  const length = Math.round(audio.sampleRate * 0.022);
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * Math.exp((-i / length) * 8);
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  source.buffer = buffer;
  filter.type = "bandpass";
  filter.frequency.value = 2100 + Math.random() * 500;
  gain.gain.value = 0.3;
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start();
}

function useKnob(count: number, index: number, step: number, onTurn: (index: number) => void) {
  const knob = useRef<HTMLDivElement>(null);
  const handler = useRef(onTurn);
  const turnTo = useRef<((index: number) => void) | null>(null);

  useEffect(() => {
    handler.current = onTurn;
  }, [onTurn]);

  useEffect(() => {
    const element = knob.current;
    if (!element || count < 1) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const first = (-(count - 1) * step) / 2;
    let place = 0;
    let goal = first;
    let angle = first;
    let velocity = 0;
    let request = 0;
    let last = 0;
    let started = false;
    let drag: { id: number; from: number; moved: number; raw: number } | null = null;

    const paint = () => element.style.setProperty("--turn", `${angle.toFixed(2)}deg`);
    const frame = (now: number) => {
      const elapsed = Math.min(0.032, (now - last) / 1000 || 0.016);
      last = now;
      velocity += ((goal - angle) * 620 - velocity * 32) * elapsed;
      angle += velocity * elapsed;
      const settled = !drag && Math.abs(goal - angle) < 0.05 && Math.abs(velocity) < 0.2;
      if (settled) angle = goal;
      paint();
      request = settled ? 0 : requestAnimationFrame(frame);
    };
    const run = () => {
      if (still.matches) {
        angle = goal;
        paint();
      } else if (!request) {
        last = performance.now();
        request = requestAnimationFrame(frame);
      }
    };
    const choose = (next: number) => {
      const bounded = Math.min(count - 1, Math.max(0, next));
      if (bounded === place) return;
      place = bounded;
      handler.current(place);
    };
    const pointerAngle = (event: PointerEvent) => {
      const box = element.querySelector("[data-face]")!.getBoundingClientRect();
      return (
        (Math.atan2(event.clientY - box.top - box.height / 2, event.clientX - box.left - box.width / 2) * 180) / Math.PI
      );
    };
    const down = (event: PointerEvent) => {
      if (event.button !== 0 || !event.isPrimary) return;
      event.stopPropagation();
      element.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, from: pointerAngle(event), moved: 0, raw: place };
    };
    const move = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) return;
      event.stopPropagation();
      const now = pointerAngle(event);
      const change = ((now - drag.from + 540) % 360) - 180;
      drag.from = now;
      drag.moved += Math.hypot(event.movementX, event.movementY);
      if (drag.moved < 4) return;
      drag.raw = Math.min(count - 0.7, Math.max(-0.3, drag.raw + change / step));
      const notch = Math.min(count - 1, Math.max(0, Math.round(drag.raw)));
      const off = drag.raw - notch;
      goal = first + (notch + off * Math.abs(off) * 2) * step;
      choose(notch);
      run();
    };
    const up = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) return;
      if (event.type === "pointerup" && drag.moved < 4) choose((place + 1) % count);
      drag = null;
      goal = first + place * step;
      run();
    };
    const key = (event: KeyboardEvent) => {
      const places: Record<string, number> = {
        ArrowRight: place + 1,
        ArrowUp: place + 1,
        ArrowLeft: place - 1,
        ArrowDown: place - 1,
        Home: 0,
        End: count - 1,
      };
      if (!(event.key in places)) return;
      event.preventDefault();
      choose(places[event.key]);
      goal = first + place * step;
      run();
    };

    turnTo.current = (next) => {
      place = next;
      if (!drag) goal = first + place * step;
      if (started) run();
      else {
        started = true;
        angle = goal;
        paint();
      }
    };

    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", up);
    element.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(request);
      turnTo.current = null;
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", up);
      element.removeEventListener("keydown", key);
    };
  }, [count, step]);

  useEffect(() => {
    turnTo.current?.(index);
  }, [count, index, step]);

  return knob;
}

const restingTilt = { x: -11, y: -27 };

function useTilt(interactive: boolean) {
  const stage = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const area = stage.current;
    const shell = body.current;
    if (!area || !shell || !interactive) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const angle = { ...restingTilt };
    const target = { ...restingTilt };
    const velocity = { x: 0, y: 0 };
    let drag: { id: number; x: number; y: number; fromX: number; fromY: number } | null = null;
    let request = 0;
    let last = 0;

    const paint = () => {
      shell.style.transform = `rotateX(${angle.x.toFixed(2)}deg) rotateY(${angle.y.toFixed(2)}deg)`;
      shell.style.setProperty("--glare", `${(angle.y * 1.6).toFixed(1)}%`);
    };
    const step = (now: number) => {
      const elapsed = Math.min(0.032, (now - last) / 1000 || 0.016);
      last = now;
      let settled = true;
      for (const axis of ["x", "y"] as const) {
        velocity[axis] +=
          ((target[axis] - angle[axis]) * (drag ? 320 : 90) - velocity[axis] * (drag ? 32 : 13)) * elapsed;
        angle[axis] += velocity[axis] * elapsed;
        if (Math.abs(target[axis] - angle[axis]) > 0.02 || Math.abs(velocity[axis]) > 0.05) settled = false;
      }
      paint();
      request = settled ? 0 : requestAnimationFrame(step);
    };
    const aim = (x: number, y: number) => {
      target.x = Math.min(14, Math.max(-28, x));
      target.y = Math.min(42, Math.max(-42, y));
      if (still.matches) {
        Object.assign(angle, target);
        paint();
      } else if (!request) {
        last = performance.now();
        request = requestAnimationFrame(step);
      }
    };
    const down = (event: PointerEvent) => {
      if (event.button !== 0 || !event.isPrimary) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, fromX: target.x, fromY: target.y };
      area.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (drag) {
        if (drag.id !== event.pointerId) return;
        aim(drag.fromX - (event.clientY - drag.y) * 0.3, drag.fromY + (event.clientX - drag.x) * 0.3);
        return;
      }
      if (event.pointerType !== "mouse" || still.matches) return;
      const box = area.getBoundingClientRect();
      aim(
        restingTilt.x - ((event.clientY - box.top) / box.height - 0.5) * 10,
        restingTilt.y + ((event.clientX - box.left) / box.width - 0.5) * 16,
      );
    };
    const release = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) return;
      drag = null;
      aim(restingTilt.x, restingTilt.y);
    };
    const leave = () => {
      if (!drag) aim(restingTilt.x, restingTilt.y);
    };

    area.addEventListener("pointerdown", down);
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerup", release);
    area.addEventListener("pointercancel", release);
    area.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(request);
      area.removeEventListener("pointerdown", down);
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerup", release);
      area.removeEventListener("pointercancel", release);
      area.removeEventListener("pointerleave", leave);
    };
  }, [interactive]);

  return { stage, body };
}

const plastic = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="p" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.62" numOctaves="3" seed="4" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="linear" slope="1.5" intercept="-0.25"/><feFuncG type="linear" slope="1.5" intercept="-0.25"/><feFuncB type="linear" slope="1.5" intercept="-0.25"/><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer></filter><rect width="100%" height="100%" filter="url(#p)"/></svg>',
)}")`;

function mixed(color: "white" | "black", amount: number) {
  return `color-mix(in oklab, var(--shell), ${color} ${amount.toFixed(1)}%)`;
}

function toneFacing(degrees: number) {
  const radians = (degrees * Math.PI) / 180;
  const light = -18 - 44 * Math.sin(radians) - 10 * Math.cos(radians);
  return light > 0 ? mixed("white", light) : mixed("black", -light);
}

function grained(paint: string, offset = 0): CSSProperties {
  return {
    backgroundImage: `${plastic}, ${paint}`,
    backgroundBlendMode: "soft-light, normal",
    backgroundSize: "120px 120px, 100% 100%",
    backgroundPosition: `0 ${-offset}em, 0 0`,
  };
}

const width = 5.3;
const height = 3.86;
const depth = 2.3;
const wellDepth = 0.36;
const bevel = 0.1;
const pad = { top: 0.32, right: 1.62, bottom: 0.32, left: 0.32 };
const bevelSteps = 7;
const cornerRadius = 0.42;
const cornerSteps = 8;
const knobSteps = 9;

const sides = [
  { facing: -90, className: "inset-x-(--r) top-0 h-(--d) origin-top", turn: "rotateX(-90deg)", back: "to bottom" },
  { facing: 90, className: "inset-x-(--r) bottom-0 h-(--d) origin-bottom", turn: "rotateX(90deg)", back: "to top" },
  { facing: 180, className: "inset-y-(--r) left-0 w-(--d) origin-left", turn: "rotateY(90deg)", back: "to right" },
  { facing: 0, className: "inset-y-(--r) right-0 w-(--d) origin-right", turn: "rotateY(-90deg)", back: "to left" },
];

const corners = [
  { from: -90, style: { right: `${cornerRadius}em`, top: `${cornerRadius}em` } },
  { from: 0, style: { right: `${cornerRadius}em`, bottom: `${cornerRadius}em` } },
  { from: 90, style: { left: `${cornerRadius}em`, bottom: `${cornerRadius}em` } },
  { from: 180, style: { left: `${cornerRadius}em`, top: `${cornerRadius}em` } },
];

function Shell() {
  const length = depth - bevel;
  const turn = 90 / cornerSteps;
  const strip = 2 * cornerRadius * Math.tan((turn * Math.PI) / 360);
  const falloff = (direction: string) => `linear-gradient(${direction}, transparent, rgb(0 0 0 / 0.3))`;

  return (
    <>
      {sides.map(({ facing, className, turn: rotation, back }) => (
        <span
          key={facing}
          className={cn("absolute block", className)}
          style={
            {
              "--r": `calc(${cornerRadius}em - 1px)`,
              "--d": `calc(${length}em + 1.5px)`,
              transform: `translateZ(calc(${-bevel}em + 1.5px)) ${rotation}`,
              ...grained(`linear-gradient(${toneFacing(facing)} 0 0)`),
            } as CSSProperties
          }
        >
          <span className="absolute inset-0 block" style={{ backgroundImage: falloff(back) }} />
        </span>
      ))}
      {corners.map(({ from, style }) => (
        <span key={from} className="absolute block size-0 transform-3d" style={style}>
          {Array.from({ length: cornerSteps }, (_, step) => {
            const facing = from + (step + 0.5) * turn;
            return (
              <span
                key={step}
                className="absolute left-0 block origin-left"
                style={{
                  width: `calc(${length}em + 1.5px)`,
                  height: `calc(${strip}em + 2px)`,
                  top: `calc(${-strip / 2}em - 1px)`,
                  transform: `rotateZ(${facing}deg) translate3d(${cornerRadius}em, 0, calc(${-bevel}em + 1.5px)) rotateY(90deg)`,
                  ...grained(
                    `linear-gradient(${toneFacing(facing - turn / 2)}, ${toneFacing(facing + turn / 2)})`,
                    step * strip,
                  ),
                }}
              >
                <span className="absolute inset-0 block" style={{ backgroundImage: falloff("to right") }} />
              </span>
            );
          })}
        </span>
      ))}
      {Array.from({ length: bevelSteps + 1 }, (_, step) => {
        const front = step === 0;
        const round = (step / bevelSteps) * (Math.PI / 2);
        const inset = bevel * (1 - Math.sin(round));
        const trim = inset + (front ? 0 : 0.03);
        return (
          <span
            key={step}
            className="absolute block"
            style={{
              inset: `${inset}em`,
              padding: `${pad.top - trim}em ${pad.right - trim}em ${pad.bottom - trim}em ${pad.left - trim}em`,
              borderRadius: `${cornerRadius - inset}em`,
              transform: `translateZ(${-bevel * (1 - Math.cos(round))}em)`,
              mask: "linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)",
              ...grained(
                front
                  ? `linear-gradient(165deg, ${mixed("white", 26)}, ${mixed("white", 10)} 12%, var(--shell) 34%, ${mixed("black", 18)} 78%, ${mixed("black", 30)})`
                  : `linear-gradient(${mixed("white", 40 - step * 2)}, ${mixed("white", 8)} 10%, ${mixed("black", step * 3)} 30%, ${mixed("black", 24 + step * 5)})`,
                step * 1.7,
              ),
            }}
          />
        );
      })}
    </>
  );
}

const wellWalls = [
  { className: "inset-x-0 top-0 h-(--d) origin-top", turn: "rotateX(-90deg)", near: 92, light: 16, direction: "to bottom" },
  { className: "inset-x-0 bottom-0 h-(--d) origin-bottom", turn: "rotateX(90deg)", near: 48, light: 52, direction: "to top" },
  { className: "inset-y-0 left-0 w-(--d) origin-left", turn: "rotateY(90deg)", near: 70, light: 36, direction: "to right" },
  { className: "inset-y-0 right-0 w-(--d) origin-right", turn: "rotateY(-90deg)", near: 60, light: 36, direction: "to left" },
];

const opening: CSSProperties = {
  inset: `${pad.top}em ${pad.right}em ${pad.bottom}em ${pad.left}em`,
};

function Well() {
  return (
    <span
      className="absolute block transform-3d"
      style={{ ...opening, "--d": `calc(${wellDepth}em + 1px)` } as CSSProperties}
    >
      {wellWalls.map(({ className, turn, near, light, direction }) => (
        <span
          key={className}
          className={cn("absolute block", className)}
          style={{
            transform: turn,
            ...grained(
              `linear-gradient(${direction}, ${mixed("black", near)}, color-mix(in oklab, ${mixed("black", 84)}, var(--glow) ${light}%))`,
            ),
          }}
        />
      ))}
      <span className="absolute inset-[-0.012em] block border-[0.012em] border-x-white/15 border-t-black/40 border-b-white/45 [transform:translateZ(0.003em)]" />
    </span>
  );
}

const ink = "text-[oklch(from_var(--shell)_clamp(0.22,(0.62-l)*1000,0.94)_0.02_h)]";

function Knob({
  name,
  values,
  index,
  radius,
  step,
  marks,
  style,
  onTurn,
}: {
  name: string;
  values: string[];
  index: number;
  radius: number;
  step: number;
  marks: string[];
  style: CSSProperties;
  onTurn: (index: number) => void;
}) {
  const knob = useKnob(values.length, index, step, onTurn);
  const first = (-(values.length - 1) * step) / 2;
  const layer = (size: number, z: number): CSSProperties => ({
    left: `${-size}em`,
    top: `${-size}em`,
    width: `${size * 2}em`,
    height: `${size * 2}em`,
    transform: `translateZ(${z}em)`,
  });
  const top = 0.03 + knobSteps * 0.03;

  return (
    <div className="absolute size-0 transform-3d" style={style}>
      {marks.map((mark, position) => {
        const angle = ((first + position * step) * Math.PI) / 180;
        const reach = (radius + 0.17) / 0.15;
        return (
          <span
            key={mark}
            aria-hidden="true"
            className={cn(
              "absolute flex h-[1.4em] w-[3em] items-center justify-center font-semibold tabular-nums transition-opacity duration-200",
              ink,
              position === index ? "opacity-100" : "opacity-65",
            )}
            style={{
              fontSize: "0.15em",
              left: `${Math.sin(angle) * reach * 1.06 - 1.5}em`,
              top: `${-Math.cos(angle) * reach - 0.7}em`,
              transform: "translateZ(0.05em)",
            }}
          >
            {mark}
          </span>
        );
      })}
      <div
        ref={knob}
        role="slider"
        tabIndex={0}
        aria-label={name}
        aria-valuemin={1}
        aria-valuemax={values.length}
        aria-valuenow={index + 1}
        aria-valuetext={values[index]}
        className="group absolute size-0 cursor-pointer touch-none outline-none transform-3d"
      >
        <span
          className="absolute block rounded-full bg-[radial-gradient(closest-side,rgb(0_0_0/0.8)_70%,transparent)]"
          style={{ ...layer(radius * 1.24, 0.006), translate: "0.03em 0.07em" }}
        />
        {Array.from({ length: knobSteps }, (_, level) => (
          <span
            key={level}
            className="absolute block rounded-full bg-[repeating-conic-gradient(#0b0b0b_0_5deg,#4d4d4d_5deg_10deg)]"
            style={{
              ...layer(radius, 0),
              transform: `translateZ(${(0.02 + level * 0.03).toFixed(3)}em) rotateZ(var(--turn, 0deg))`,
            }}
          />
        ))}
        <span
          data-face
          className="absolute block rounded-full bg-[conic-gradient(from_40deg,#a5a5a5,#4a4a4a,#c4c4c4,#555,#a5a5a5,#434343,#b8b8b8,#4d4d4d,#a5a5a5)] shadow-[inset_0_0_0_0.02em_rgb(255_255_255/0.4)] outline-[0.04em] outline-offset-[0.05em] outline-transparent group-focus-visible:outline-white group-focus-visible:outline-solid"
          style={layer(radius * 0.86, top)}
        />
        <span
          className="absolute block rounded-full bg-[#ff4a1c] shadow-[0_0_0_0.012em_rgb(0_0_0/0.35)]"
          style={{
            left: "-0.03em",
            top: `${-radius * 0.78}em`,
            width: "0.06em",
            height: `${radius * 0.42}em`,
            transformOrigin: `50% ${radius * 0.78}em`,
            transform: `translateZ(${top + 0.008}em) rotateZ(var(--turn, 0deg))`,
          }}
        />
      </div>
    </div>
  );
}

function Antenna() {
  return (
    <span
      className="absolute top-0 block size-0 transform-3d"
      style={{ left: `${width / 2}em`, transform: `translateZ(${-depth * 0.62}em)` }}
    >
      {Array.from({ length: 7 }, (_, step) => {
        const radius = 0.42 * Math.cos((step / 7) * 1.35);
        return (
          <span
            key={step}
            className="absolute block rounded-full bg-[linear-gradient(100deg,#3f3f3f,#161616_60%,#0a0a0a)]"
            style={{
              left: `${-radius}em`,
              top: `${-radius}em`,
              width: `${radius * 2}em`,
              height: `${radius * 2}em`,
              transform: `translateY(${-0.01 - step * 0.026}em) rotateX(90deg)`,
            }}
          />
        );
      })}
      {[-34, 27].map((lean) => (
        <span
          key={lean}
          className="absolute block transform-3d"
          style={{
            left: "-0.03em",
            top: "-2em",
            width: "0.06em",
            height: "1.9em",
            transformOrigin: "50% 100%",
            transform: `translateX(${lean > 0 ? 0.1 : -0.1}em) rotateZ(${lean}deg)`,
          }}
        >
          <span className="absolute inset-x-0 bottom-0 block h-[52%] bg-[linear-gradient(90deg,#5c5c5c,#f2f2f2_35%,#8a8a8a_60%,#333)]" />
          <span className="absolute inset-x-[0.012em] top-0 block h-[49%] bg-[linear-gradient(90deg,#5c5c5c,#f2f2f2_35%,#8a8a8a_60%,#333)]" />
          <span className="absolute top-[-0.1em] left-[-0.04em] block size-[0.14em] rounded-full bg-[radial-gradient(circle_at_35%_30%,#fff,#a8a8a8_45%,#3c3c3c)]" />
        </span>
      ))}
    </span>
  );
}

function Feet() {
  const tall = 0.24;
  const long = depth * 0.72;
  return [0.62, width - 1.02].map((left) => (
    <span
      key={left}
      className="absolute top-full block w-[0.4em] transform-3d"
      style={{ left: `${left}em`, height: `${tall}em`, transform: `translateZ(${-depth * 0.13}em)` }}
    >
      <span className="absolute inset-0 block rounded-b-[0.05em] bg-[linear-gradient(#090909,#2c2c2c)]" />
      <span
        className="absolute inset-y-0 left-full block origin-left bg-[linear-gradient(#060606,#1f1f1f)]"
        style={{ width: `${long}em`, transform: "rotateY(90deg)" }}
      />
      <span
        className="absolute inset-y-0 right-full block origin-right bg-[linear-gradient(#050505,#141414)]"
        style={{ width: `${long}em`, transform: "rotateY(-90deg)" }}
      />
    </span>
  ));
}

function Vents() {
  return (
    <span
      className="absolute top-1/2 left-full block size-0 transform-3d"
      style={{ transform: `translateZ(${-depth * 0.56}em) rotateY(90deg)` }}
    >
      {Array.from({ length: 7 }, (_, slot) => (
        <span
          key={slot}
          className="absolute left-[-0.5em] block h-[0.09em] w-[1em] rounded-full bg-[linear-gradient(#000,#1b1b1b)] shadow-[0_0.014em_0_rgb(255_255_255/0.28)]"
          style={{ top: `${-0.75 + slot * 0.23}em`, transform: "translateZ(0.008em)" }}
        />
      ))}
    </span>
  );
}

export type PixelTvProps = {
  channels?: PixelChannel[];
  channel?: number;
  defaultChannel?: number;
  onChannelChange?: (channel: number) => void;
  resolution?: PixelResolution;
  defaultResolution?: PixelResolution;
  onResolutionChange?: (resolution: PixelResolution) => void;
  shape?: "round" | "square";
  interactive?: boolean;
  sound?: boolean;
  className?: string;
};

export function PixelTv({
  channels = pixelChannels,
  channel,
  defaultChannel = 0,
  onChannelChange,
  resolution,
  defaultResolution = 64,
  onResolutionChange,
  shape = "round",
  interactive = true,
  sound = false,
  className,
}: PixelTvProps) {
  const [innerChannel, setInnerChannel] = useState(defaultChannel);
  const [innerResolution, setInnerResolution] = useState<PixelResolution>(defaultResolution);
  const current = Math.min(Math.max(0, channel ?? innerChannel), Math.max(0, channels.length - 1));
  const lights = resolution ?? innerResolution;
  const canvas = useRef<HTMLCanvasElement>(null);
  const { stage, body } = useTilt(interactive);
  const playing = channels[current];
  useScreen(canvas, body, playing?.draw, lights, shape);

  if (!playing) return null;

  return (
    <div data-slot="pixel-tv" className={cn("@container w-full [--shell:#e8481a]", className)}>
      <div
        ref={stage}
        className={cn(
          "grid place-items-center pt-[2em] pb-[0.8em] perspective-[26em] select-none",
          interactive && "cursor-grab touch-pan-y active:cursor-grabbing",
        )}
        style={{ fontSize: "round(down, calc(100cqi / 6.9), 1px)" }}
      >
        <div
          ref={body}
          className="relative transform-3d"
          style={
            {
              "--glow": "#17324a",
              width: `${width}em`,
              height: `${height}em`,
              transformOrigin: `50% 50% ${-depth / 2}em`,
              transform: `rotateX(${restingTilt.x}deg) rotateY(${restingTilt.y}deg)`,
            } as CSSProperties
          }
        >
          <span
            className="absolute inset-x-[-0.5em] bottom-[-2.05em] block h-[3.6em] bg-[radial-gradient(closest-side,rgb(0_0_0/0.65),rgb(0_0_0/0.3)_55%,transparent)]"
            style={{ transform: `translateZ(${-depth / 2}em) rotateX(90deg)` }}
          />
          <span
            className="absolute bottom-[-1.25em] left-[-0.2em] block h-[2em] w-[4.4em] bg-[radial-gradient(closest-side,var(--glow),transparent)] opacity-25"
            style={{ transform: "translateZ(0.5em) rotateX(90deg)" }}
          />
          <Feet />
          <Shell />
          <Well />
          <Vents />
          <Antenna />
          <div className="absolute bg-black" style={{ ...opening, transform: `translateZ(${-wellDepth}em)` }}>
            <canvas
              ref={canvas}
              width={screenSize}
              height={screenSize}
              role="img"
              aria-label={`${playing.name} on a ${lights} by ${lights} pixel screen`}
              className="absolute inset-[0.05em] block size-[calc(100%-0.1em)] rounded-[0.08em]"
            />
          </div>
          <span
            className="pointer-events-none absolute block bg-[radial-gradient(closest-corner,transparent_62%,rgb(0_0_0/0.4)),linear-gradient(112deg,transparent_22%,rgb(255_255_255/0.1)_30%,rgb(255_255_255/0.025)_46%,transparent_47%,transparent_54%,rgb(255_255_255/0.07)_55%,transparent_64%)] bg-size-[100%_100%,180%_100%]"
            style={{
              ...opening,
              transform: "translateZ(-0.05em)",
              backgroundPositionX: "0, calc(50% + var(--glare, -40%))",
            }}
          />
          <Knob
            name="Channel"
            values={channels.map(({ name }) => name)}
            index={current}
            radius={0.38}
            step={channels.length > 1 ? Math.min(50, 280 / (channels.length - 1)) : 0}
            marks={channels.map((_, position) => String(position + 1))}
            style={{ left: `${width - pad.right / 2}em`, top: "0.98em" }}
            onTurn={(next) => {
              if (sound) click();
              setInnerChannel(next);
              onChannelChange?.(next);
            }}
          />
          <Knob
            name="Resolution"
            values={resolutions.map((value) => `${value} by ${value}`)}
            index={resolutions.indexOf(lights)}
            radius={0.25}
            step={62}
            marks={resolutions.map(String)}
            style={{ left: `${width - pad.right / 2}em`, top: "2.12em" }}
            onTurn={(next) => {
              if (sound) click();
              setInnerResolution(resolutions[next]);
              onResolutionChange?.(resolutions[next]);
            }}
          />
          <span
            className="absolute block"
            style={{
              left: `${width - pad.right + 0.3}em`,
              top: "2.68em",
              width: `${pad.right - 0.6}em`,
              height: "0.76em",
              transform: "translateZ(0.006em)",
              backgroundImage:
                "radial-gradient(circle at 50% 42%, #050505 52%, rgb(255 255 255 / 0.28) 60%, transparent 72%)",
              backgroundSize: "0.127em 0.127em",
            }}
          />
        </div>
      </div>
    </div>
  );
}

const bodies = [
  { name: "Cream", color: "#e6dcc3" },
  { name: "Black", color: "#2f2f2f" },
  { name: "Orange", color: "#e8481a" },
  { name: "Blue", color: "#3f6480" },
  { name: "Green", color: "#3f6b50" },
];

function Bodies({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  return (
    <div role="group" aria-label="Body color" className="flex gap-3 sm:flex-col">
      {bodies.map(({ name, color }) => (
        <button
          key={name}
          type="button"
          aria-label={name}
          aria-pressed={color === value}
          onClick={() => {
            click();
            onChange(color);
          }}
          style={{ backgroundColor: color }}
          className="size-5 rounded-full shadow-[inset_0_1px_1px_rgb(255_255_255/0.45),inset_0_-1px_2px_rgb(0_0_0/0.4)] outline-2 outline-offset-3 outline-transparent transition-transform duration-150 ease-out hover:scale-110 focus-visible:outline-foreground/60 aria-pressed:outline-foreground motion-reduce:transition-none"
        />
      ))}
    </div>
  );
}

const optionClass =
  "grid h-8 min-w-8 place-items-center rounded-full border border-foreground/20 px-2 text-xs font-medium text-foreground/70 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-foreground/60";

export function BitmapDevice() {
  const [body, setBody] = useState("#e8481a");
  const [shape, setShape] = useState<"round" | "square">("round");

  return (
    <div className="craft-fill flex min-h-[34rem] flex-col items-center justify-center gap-4 overflow-hidden px-4 py-8 sm:flex-row sm:gap-8">
      <div className="w-full max-w-[min(42rem,86svh)]" style={{ "--shell": body } as CSSProperties}>
        <PixelTv shape={shape} sound className="[--shell:inherit]" />
      </div>
      <div className="flex items-center gap-5 sm:flex-col">
        <Bodies value={body} onChange={setBody} />
        <button
          type="button"
          aria-label={shape === "round" ? "Use square pixels" : "Use round pixels"}
          onClick={() => {
            click();
            setShape(shape === "round" ? "square" : "round");
          }}
          className={optionClass}
        >
          <span className={cn("block size-3 bg-current", shape === "round" && "rounded-full")} />
        </button>
      </div>
    </div>
  );
}
