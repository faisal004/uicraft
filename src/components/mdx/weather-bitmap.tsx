"use client";

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";

import { cn } from "@/lib/utils";

export type WeatherCondition = "sunny" | "clear" | "cloudy" | "rainy" | "stormy" | "snowy";

export type WeatherReading = {
  label: string;
  temperature: number;
  condition: WeatherCondition;
};

type Color = [number, number, number];

const conditionColors: Record<WeatherCondition, Color> = {
  sunny: [255, 190, 50],
  clear: [150, 170, 255],
  cloudy: [190, 202, 220],
  rainy: [70, 165, 255],
  stormy: [165, 120, 255],
  snowy: [150, 230, 255],
};

const digits: Record<string, string[]> = {
  "0": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  "1": ["010", "110", "010", "010", "010", "010", "111"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  "-": ["000", "000", "000", "111", "000", "000", "000"],
};

const letters: Record<string, string> = {
  "0": "111101101101111", "1": "010110010010111", "2": "111001111100111", "3": "111001111001111",
  "4": "101101111001001", "5": "111100111001111", "6": "111100111101111", "7": "111001010010010",
  "8": "111101111101111", "9": "111101111001111", A: "010101111101101", B: "110101110101110",
  C: "011100100100011", D: "110101101101110", E: "111100110100111", F: "111100110100100",
  G: "011100101101011", H: "101101111101101", I: "111010010010111", J: "001001001101010",
  K: "101101110101101", L: "100100100100111", M: "101111111101101", N: "110101101101101",
  O: "010101101101010", P: "110101110100100", Q: "010101101111011", R: "110101110101101",
  S: "011100010001110", T: "111010010010010", U: "101101101101111", V: "101101101101010",
  W: "101101111111101", X: "101101010101101", Y: "101101010010010", Z: "111001010100111",
  "-": "000000111000000",
};

const grid = 41;
const middle = (grid - 1) / 2;
const span = 50;
const canvasSize = 900;
const cell = canvasSize / span;
const margin = (canvasSize - grid * cell) / 2;

const lamps = Array.from({ length: grid * grid }, (_, index) => ({
  index,
  x: index % grid,
  y: Math.floor(index / grid),
})).filter(({ x, y }) => Math.hypot(x - middle, y - middle) <= middle + 0.2);

function noise(seed: number) {
  const value = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
}

function toSegment(x: number, y: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const along = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - along * dx, y - ay - along * dy);
}

function drawText(reading: WeatherReading, unit: "C" | "F") {
  const ink = new Float32Array(grid * grid);
  const degrees = Math.round(unit === "C" ? reading.temperature : (reading.temperature * 9) / 5 + 32);
  const glyphs = Array.from(String(degrees), (character) => digits[character] ?? digits["-"]);
  const width = glyphs.reduce((total, glyph) => total + glyph[0].length * 2 + 1, 0) + 4;
  let left = Math.round((grid - width) / 2);
  const light = (x: number, y: number, level: number) => {
    if (x >= 0 && y >= 0 && x < grid && y < grid) ink[y * grid + x] = level;
  };

  for (const glyph of glyphs) {
    glyph.forEach((row, y) =>
      Array.from(row).forEach((bit, x) => {
        if (bit !== "1") return;
        for (let i = 0; i < 4; i++) light(left + x * 2 + (i % 2), 17 + y * 2 + (i >> 1), 1);
      }),
    );
    left += glyph[0].length * 2 + 1;
  }
  for (const [x, y] of [[1, 0], [2, 0], [0, 1], [3, 1], [0, 2], [3, 2], [1, 3], [2, 3]]) light(left + x, 17 + y, 1);

  const label = Array.from(reading.label.toUpperCase()).slice(0, 7);
  const advance = (character: string) => (character === ":" || character === " " ? 2 : 4);
  let start = Math.round((grid - label.reduce((total, character) => total + advance(character), -1)) / 2);
  for (const character of label) {
    if (character === ":") {
      light(start, 34, 0.62);
      light(start, 36, 0.62);
    } else {
      Array.from(letters[character] ?? "").forEach((bit, index) => {
        if (bit === "1") light(start + (index % 3), 33 + Math.floor(index / 3), 0.62);
      });
    }
    start += advance(character);
  }
  return ink;
}

function clearOf(ink: Float32Array) {
  const near = new Uint8Array(grid * grid);
  for (const { index, x, y } of lamps) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < grid && ny < grid && ink[ny * grid + nx]) near[index] = 1;
      }
    }
  }
  return near;
}

function cloudAt(x: number, y: number, shift: number, drop: number) {
  const px = x - shift;
  const py = y - drop;
  const inside =
    Math.hypot(px - 14.6, py - 9.6) < 3.4 ||
    Math.hypot(px - 19.4, py - 7.2) < 4.7 ||
    Math.hypot(px - 25, py - 9.2) < 3.8 ||
    (px >= 14.6 && px <= 25 && py >= 8 && py < 13);
  return inside && py < 13 ? 1 - Math.max(0, py - 4) * 0.055 : 0;
}

function skyAt(condition: WeatherCondition, x: number, y: number, time: number): [number, number] {
  const drift = Math.sin(time * 0.55) * 1.6;

  if (condition === "sunny") {
    const away = Math.hypot(x - middle, y - 8);
    if (away < 3.9) return [1, 0.12];
    for (let ray = 0; ray < 8; ray++) {
      const angle = (ray * Math.PI) / 4 + time * 0.22;
      const reach = 7.3 + Math.sin(time * 2 + ray * 2.4) * 0.5;
      const near = toSegment(
        x,
        y,
        middle + Math.cos(angle) * 5.5,
        8 + Math.sin(angle) * 5.5,
        middle + Math.cos(angle) * reach,
        8 + Math.sin(angle) * reach,
      );
      if (near < 0.62) return [0.85, 0];
    }
    return [Math.max(0, 0.16 - Math.abs(away - ((time * 7) % 34)) * 0.07), 0];
  }

  if (condition === "clear") {
    if (Math.hypot(x - 19.5, y - 8.5) < 5.6 && Math.hypot(x - 22.6, y - 6.8) > 4.9) return [1, 0.45];
    const star = noise(x * 7.3 + y * 131.7);
    return star > 0.965 ? [0.25 + 0.4 * (0.5 + 0.5 * Math.sin(time * 2.2 + star * 900)), 0.5] : [0, 0];
  }

  if (condition === "cloudy") {
    const front = cloudAt(x, y, drift, 1);
    if (front) return [front, 0.4];
    const back = cloudAt(x, y, 7 - drift * 1.4, -2.4);
    if (back) return [back * 0.3, 0];
    return [0, 0];
  }

  const cloud = cloudAt(x, y, drift * 0.5, condition === "stormy" ? -0.6 : 0);
  if (cloud) return [cloud * (condition === "stormy" ? 0.62 : 0.95), condition === "stormy" ? 0.1 : 0.55];

  if (condition === "snowy") {
    for (let lane = 0; lane < 22; lane++) {
      const fall = (noise(lane) * 40 + time * (3.2 + noise(lane + 50) * 2.4)) % 34;
      const sway = lane * 1.95 + Math.sin(time * 0.9 + lane * 1.7) * 1.5;
      if (Math.round(sway) === x && Math.round(fall + 11) === y) return [0.75, 0.7];
    }
    return [y > 37 ? 0.5 : 0, 0.5];
  }

  const heavy = condition === "stormy";
  const beat = time % 3.4;
  const flash = heavy && (beat < 0.09 || (beat > 0.2 && beat < 0.32));
  if (heavy && beat < 0.55) {
    const strike =
      toSegment(x, y, 33, 9, 30.5, 17) < 0.8 ||
      toSegment(x, y, 30.5, 17, 34.5, 18) < 0.7 ||
      toSegment(x, y, 34.5, 18, 32.5, 30) < 0.8;
    if (strike) return [1 - beat, 0.85];
  }
  const slant = heavy ? Math.floor(y / 5) : 0;
  const lane = x + slant;
  const speed = 20 + noise(lane) * 14;
  const head = (noise(lane + 9) * 60 + time * speed) % 44;
  const wet = noise(lane * 3.1) > (heavy ? 0.3 : 0.5) && y > 12 && Math.floor(head) === y;
  return wet ? [0.8, 0.1] : [flash ? 0.3 : 0, 0.3];
}

function useMatrix(
  canvas: RefObject<HTMLCanvasElement | null>,
  forecast: WeatherReading[],
  index: number,
  unit: "C" | "F",
) {
  const state = useRef<{ levels: Float32Array } | null>(null);
  const reading = forecast[index];

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context || !reading) return;
    state.current ??= { levels: new Float32Array(grid * grid * 3) };
    const { levels } = state.current;
    const ink = drawText(reading, unit);
    const near = clearOf(ink);
    const tint = conditionColors[reading.condition];
    const small = document.createElement("canvas");
    small.width = small.height = grid;
    const glow = small.getContext("2d");
    if (!glow) return;
    const pixels = glow.createImageData(grid, grid);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let request = 0;
    let last = 0;
    let visible = false;

    const paint = (now: number, elapsed: number) => {
      const time = now / 1000;
      context.fillStyle = "#050506";
      context.fillRect(0, 0, canvasSize, canvasSize);
      pixels.data.fill(0);

      for (const { index: lamp, x, y } of lamps) {
        const written = ink[lamp];
        const [sky, white] = written || near[lamp] ? [0, 0] : skyAt(reading.condition, x, y, time);
        let brightest = 0;
        for (let channel = 0; channel < 3; channel++) {
          const goal = written ? written * 250 : sky * (tint[channel] + (255 - tint[channel]) * white);
          const at = lamp * 3 + channel;
          const rate = goal > levels[at] ? 26 : 10;
          levels[at] += (goal - levels[at]) * (1 - Math.exp(-elapsed * rate));
          brightest = Math.max(brightest, levels[at]);
          pixels.data[lamp * 4 + channel] = levels[at];
        }
        pixels.data[lamp * 4 + 3] = 255;
        const red = Math.round(Math.max(24, levels[lamp * 3]));
        const green = Math.round(Math.max(24, levels[lamp * 3 + 1]));
        const blue = Math.round(Math.max(27, levels[lamp * 3 + 2]));
        context.fillStyle = `rgb(${red} ${green} ${blue})`;
        context.beginPath();
        context.arc(
          margin + (x + 0.5) * cell,
          margin + (y + 0.5) * cell,
          cell * (0.35 + Math.min(1, brightest / 255) * 0.07),
          0,
          Math.PI * 2,
        );
        context.fill();
      }

      glow.putImageData(pixels, 0, 0);
      context.globalCompositeOperation = "lighter";
      context.globalAlpha = 0.34;
      context.imageSmoothingQuality = "high";
      context.drawImage(small, margin, margin, grid * cell, grid * cell);
      context.globalAlpha = 1;
      context.globalCompositeOperation = "source-over";

      forecast.forEach(({ condition }, position) => {
        const angle = (position / forecast.length) * Math.PI * 2 - Math.PI / 2;
        const x = canvasSize / 2 + Math.cos(angle) * cell * 22.2;
        const y = canvasSize / 2 + Math.sin(angle) * cell * 22.2;
        const [red, green, blue] = conditionColors[condition];
        const on = position === index;
        if (on) {
          const halo = context.createRadialGradient(x, y, 0, x, y, cell * 2.4);
          halo.addColorStop(0, `rgb(${red} ${green} ${blue} / 0.75)`);
          halo.addColorStop(1, `rgb(${red} ${green} ${blue} / 0)`);
          context.fillStyle = halo;
          context.fillRect(x - cell * 2.4, y - cell * 2.4, cell * 4.8, cell * 4.8);
        }
        context.fillStyle = on ? "#fff" : `rgb(${red} ${green} ${blue} / 0.8)`;
        context.beginPath();
        context.arc(x, y, cell * (on ? 0.72 : 0.5), 0, Math.PI * 2);
        context.fill();
      });
    };
    const step = (now: number) => {
      request = requestAnimationFrame(step);
      if (now - last < 30) return;
      paint(now, Math.min(0.1, (now - last) / 1000));
      last = now;
    };
    const sync = () => {
      cancelAnimationFrame(request);
      if (still.matches) paint(1400, 10);
      else if (visible) request = requestAnimationFrame(step);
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
  }, [canvas, forecast, index, reading, unit]);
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

function useDial(count: number, index: number, onTurn: (index: number) => void) {
  const dial = useRef<HTMLDivElement>(null);
  const handler = useRef(onTurn);
  const turnTo = useRef<((index: number) => void) | null>(null);

  useEffect(() => {
    handler.current = onTurn;
  }, [onTurn]);

  useEffect(() => {
    const element = dial.current;
    if (!element || count < 1) return;
    const step = 360 / count;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let place = 0;
    let goal = 0;
    let angle = 0;
    let velocity = 0;
    let request = 0;
    let last = 0;
    let started = false;
    let drag: { id: number; from: number; moved: number; raw: number } | null = null;

    const paint = () => element.style.setProperty("--turn", `${angle.toFixed(2)}deg`);
    const frame = (now: number) => {
      const elapsed = Math.min(0.032, (now - last) / 1000 || 0.016);
      last = now;
      velocity += ((goal - angle) * 520 - velocity * 30) * elapsed;
      angle += velocity * elapsed;
      const settled = !drag && Math.abs(goal - angle) < 0.02 && Math.abs(velocity) < 0.1;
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
      if (next === place) return;
      place = next;
      handler.current(((next % count) + count) % count);
    };
    const pointerAngle = (event: PointerEvent) => {
      const box = element.querySelector("[data-face]")!.getBoundingClientRect();
      const x = event.clientX - box.left - box.width / 2;
      const y = event.clientY - box.top - box.height / 2;
      return (Math.atan2(y, x) * 180) / Math.PI;
    };
    const down = (event: PointerEvent) => {
      if (event.button !== 0 || !event.isPrimary) return;
      event.stopPropagation();
      element.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, from: pointerAngle(event), moved: 0, raw: place * step };
    };
    const move = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) return;
      event.stopPropagation();
      const now = pointerAngle(event);
      const change = ((now - drag.from + 540) % 360) - 180;
      drag.from = now;
      drag.moved += Math.abs(change);
      drag.raw += change;
      const notch = Math.round(drag.raw / step);
      const off = drag.raw / step - notch;
      goal = (notch + off * Math.abs(off) * 2) * step;
      choose(notch);
      run();
    };
    const up = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) return;
      if (event.type === "pointerup" && drag.moved < 1.5) choose(place + 1);
      drag = null;
      goal = place * step;
      run();
    };
    const key = (event: KeyboardEvent) => {
      const now = ((place % count) + count) % count;
      const steps: Record<string, number> = {
        ArrowRight: 1,
        ArrowUp: 1,
        ArrowLeft: -1,
        ArrowDown: -1,
        Home: -now,
        End: count - 1 - now,
      };
      if (!(event.key in steps)) return;
      event.preventDefault();
      choose(place + steps[event.key]);
      goal = place * step;
      run();
    };

    turnTo.current = (next) => {
      const now = ((place % count) + count) % count;
      if (now !== next) {
        let change = next - now;
        if (change > count / 2) change -= count;
        if (change < -count / 2) change += count;
        place += change;
        if (!drag) goal = place * step;
      }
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
  }, [count]);

  useEffect(() => {
    turnTo.current?.(index);
  }, [count, index]);

  return dial;
}

const restingTilt = { x: -12, y: -26 };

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

const ringRadius = 2;
const ringDepth = 0.5;
const ringBevel = 0.07;
const faceRadius = 1.56;
const faceDepth = 0.3;
const drumRadius = 1.84;
const drumDepth = 1.75;
const drumStrips = 56;
const ribs = 72;
const wallSteps = 11;
const bevelSteps = 5;
const cradle = { half: 1.28, bottom: 2.42, front: -0.64, depth: 0.98 };

function disc(radius: number, depth: number): CSSProperties {
  return {
    left: `${-radius}em`,
    top: `${-radius}em`,
    width: `${radius * 2}em`,
    height: `${radius * 2}em`,
    transform: `translateZ(${depth.toFixed(4)}em)`,
    pointerEvents: "none",
  };
}

function hole(inner: number, outer: number) {
  const edge = ((inner / outer) * 100).toFixed(2);
  return `radial-gradient(closest-side, transparent calc(${edge}% - 0.6px), #000 ${edge}%)`;
}

const ringArea = `polygon(evenodd, ${[1, faceRadius / ringRadius]
  .map((scale) =>
    Array.from({ length: 49 }, (_, point) => {
      const angle = (point / 48) * Math.PI * 2;
      return `${(50 + Math.cos(angle) * 50 * scale).toFixed(2)}% ${(50 + Math.sin(angle) * 50 * scale).toFixed(2)}%`;
    }).join(", "),
  )
  .join(", ")})`;

function Drum() {
  const turn = 360 / drumStrips;
  const width = 2 * drumRadius * Math.tan((turn * Math.PI) / 360);
  return Array.from({ length: drumStrips }, (_, strip) => {
    const facing = strip * turn;
    return (
      <span
        key={strip}
        className="absolute left-0 block origin-left backface-hidden"
        style={{
          width: `${drumDepth - ringDepth}em`,
          height: `calc(${width.toFixed(4)}em + 1.5px)`,
          top: `calc(${(-width / 2).toFixed(4)}em - 0.75px)`,
          transform: `rotateZ(${facing.toFixed(2)}deg) translate3d(${drumRadius}em, 0, ${-ringDepth}em) rotateY(90deg)`,
          ...grained(
            `linear-gradient(to right, rgb(0 0 0 / 0.5), transparent 14%, transparent 60%, rgb(0 0 0 / 0.3)), linear-gradient(${toneFacing(facing - turn / 2)}, ${toneFacing(facing + turn / 2)})`,
            strip * width,
          ),
          backgroundSize: "120px 120px, 100% 100%, 100% 100%",
          backgroundBlendMode: "soft-light, normal, normal",
        }}
      />
    );
  });
}

function Cradle({ label }: { label?: string }) {
  const { half, bottom, front, depth } = cradle;
  const shoulder = Math.sqrt(drumRadius ** 2 - half ** 2);
  const height = bottom - shoulder;

  return (
    <>
      <span
        className="absolute block"
        style={{
          left: `${-half}em`,
          top: `${shoulder}em`,
          width: `${half * 2}em`,
          height: `${height}em`,
          transform: `translateZ(${front}em)`,
          borderRadius: "0 0 0.1em 0.1em",
          boxShadow: `inset -0.02em 0 0.02em ${mixed("white", 45)}, inset 0.02em 0 0.02em ${mixed("white", 20)}`,
          mask: `radial-gradient(circle at 50% ${-shoulder}em, transparent ${drumRadius}em, #000 calc(${drumRadius}em + 0.6px))`,
          ...grained(`linear-gradient(${mixed("black", 34)}, ${mixed("black", 8)} 72%, ${mixed("black", 24)})`),
        }}
      />
      {[-1, 1].map((side) => (
        <span
          key={side}
          className={cn("absolute block backface-hidden", side > 0 ? "origin-left" : "origin-right")}
          style={{
            left: side > 0 ? `${half}em` : `${-half - depth}em`,
            top: `${shoulder}em`,
            width: `${depth}em`,
            height: `${height}em`,
            transform: `translateZ(${front}em) rotateY(${side * 90}deg)`,
            ...grained(`linear-gradient(${toneFacing(side > 0 ? 8 : 172)}, ${toneFacing(side > 0 ? 40 : 140)})`),
          }}
        />
      ))}
      {label ? (
        <span
          className="absolute block text-center font-medium whitespace-nowrap text-[oklch(from_var(--shell)_clamp(0.22,(0.62-l)*1000,0.94)_0.02_h)]"
          style={{
            fontSize: "0.19em",
            width: "13em",
            left: "-6.5em",
            top: `${(ringRadius + 0.13) / 0.19}em`,
            lineHeight: 1.2,
            transform: `translateZ(${(front + 0.01) / 0.19}em)`,
          }}
        >
          {label}
        </span>
      ) : null}
    </>
  );
}

function Face() {
  return (
    <>
      {Array.from({ length: wallSteps }, (_, step) => {
        const deep = step / (wallSteps - 1);
        return (
          <span
            key={step}
            className="absolute block rounded-full"
            style={{
              ...disc(faceRadius + 0.16, -0.012 - deep * (faceDepth - 0.012)),
              mask: hole(faceRadius, faceRadius + 0.16),
              backgroundImage: `linear-gradient(color-mix(in oklab, #060606, var(--glow) ${(5 + deep * 14).toFixed(1)}%), color-mix(in oklab, #2b2b2b, var(--glow) ${(10 + deep * 42).toFixed(1)}%))`,
            }}
          />
        );
      })}
    </>
  );
}

function Ring() {
  const turn = 360 / ribs;
  const width = 2 * ringRadius * Math.tan((turn * Math.PI) / 360);
  const spinning = { transform: "rotateZ(var(--turn, 0deg))" };

  return (
    <>
      <span className="absolute block size-0 transform-3d" style={spinning}>
        {Array.from({ length: ribs }, (_, rib) => (
          <span
            key={rib}
            className="absolute left-0 block origin-left bg-[linear-gradient(rgb(0_0_0/0.75),rgb(255_255_255/0.2)_30%,rgb(255_255_255/0.05)_62%,rgb(0_0_0/0.75))] backface-hidden"
            style={
              {
                "--facing": `${rib * turn}deg`,
                width: `${ringDepth - ringBevel}em`,
                height: `calc(${width.toFixed(4)}em + 1px)`,
                top: `calc(${(-width / 2).toFixed(4)}em - 0.5px)`,
                transform: `rotateZ(${rib * turn}deg) translate3d(${ringRadius}em, 0, ${-ringBevel}em) rotateY(90deg)`,
                backgroundColor:
                  "color-mix(in oklab, var(--dial), black calc(36% + 36% * sin(var(--facing) + var(--turn, 0deg))))",
              } as CSSProperties
            }
          />
        ))}
      </span>
      {Array.from({ length: bevelSteps }, (_, step) => {
        const round = ((step + 1) / bevelSteps) * (Math.PI / 2);
        const outer = ringRadius - ringBevel * (1 - Math.sin(round));
        return (
          <span
            key={step}
            className="absolute block rounded-full"
            style={{
              ...disc(outer, -ringBevel * (1 - Math.cos(round))),
              mask: hole(faceRadius + 0.05, outer),
              backgroundImage: `linear-gradient(165deg, color-mix(in oklab, var(--dial), white ${46 - step * 5}%), var(--dial) 45%, color-mix(in oklab, var(--dial), black ${30 + step * 8}%))`,
            }}
          />
        );
      })}
      <span
        className="absolute block rounded-full bg-[conic-gradient(from_-52deg,rgb(255_255_255/0.34),transparent_12%,rgb(0_0_0/0.2)_26%,transparent_40%,rgb(255_255_255/0.14)_52%,transparent_63%,rgb(0_0_0/0.25)_78%,transparent_90%,rgb(255_255_255/0.34)),linear-gradient(var(--dial)_0_0)]"
        style={{ ...disc(ringRadius - ringBevel, 0.002), mask: hole(faceRadius, ringRadius - ringBevel) }}
      />
      <span className="absolute block size-0 transform-3d" style={spinning}>
        <span
          className="absolute block rounded-full bg-[repeating-conic-gradient(from_-0.6deg,rgb(255_255_255/0.42)_0_1.2deg,transparent_1.2deg_15deg)]"
          style={{ ...disc(1.86, 0.006), mask: hole(1.76, 1.86) }}
        />
        <span
          className="absolute block rounded-full bg-[linear-gradient(#ff7a45,#ef3d12)] shadow-[0_0_0.08em_rgb(255_90_40/0.6)]"
          style={{ left: "-0.045em", top: "-1.88em", width: "0.09em", height: "0.25em", transform: "translateZ(0.012em)" }}
        />
      </span>
      <span
        className="absolute block rounded-full bg-[linear-gradient(#f4f4f4,#7d7d7d_40%,#3b3b3b_60%,#d2d2d2)]"
        style={{ ...disc(faceRadius + 0.045, 0.014), mask: hole(faceRadius, faceRadius + 0.045) }}
      />
    </>
  );
}

export type WeatherDialProps = {
  forecast: WeatherReading[];
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  unit?: "C" | "F";
  label?: string;
  interactive?: boolean;
  sound?: boolean;
  className?: string;
};

export function WeatherDial({
  forecast,
  index,
  defaultIndex = 0,
  onIndexChange,
  unit = "C",
  label,
  interactive = true,
  sound = false,
  className,
}: WeatherDialProps) {
  const [inner, setInner] = useState(defaultIndex);
  const current = Math.min(Math.max(0, index ?? inner), Math.max(0, forecast.length - 1));
  const canvas = useRef<HTMLCanvasElement>(null);
  const { stage, body } = useTilt(interactive);
  const dial = useDial(forecast.length, current, (next) => {
    if (sound) click();
    setInner(next);
    onIndexChange?.(next);
  });
  useMatrix(canvas, forecast, current, unit);

  const reading = forecast[current];
  if (!reading) return null;
  const degrees = Math.round(unit === "C" ? reading.temperature : (reading.temperature * 9) / 5 + 32);
  const glow = `rgb(${conditionColors[reading.condition].join(" ")})`;

  return (
    <div
      data-slot="weather-dial"
      className={cn("@container w-full [--dial:#343434] [--shell:#e6dcc3]", className)}
    >
      <div
        ref={stage}
        className={cn(
          "grid place-items-center py-[0.5em] perspective-[24em] select-none",
          interactive && "cursor-grab touch-pan-y active:cursor-grabbing",
        )}
        style={{ fontSize: "round(down, calc(100cqi / 5.4), 1px)" }}
      >
        <div
          ref={body}
          className="relative h-[4.5em] w-[4em] transform-3d"
          style={
            {
              "--glow": glow,
              transformOrigin: `50% 2em ${-drumDepth / 2}em`,
              transform: `rotateX(${restingTilt.x}deg) rotateY(${restingTilt.y}deg)`,
            } as CSSProperties
          }
        >
          <div className="absolute top-[2em] left-[2em] size-0 transform-3d">
            <span
              className="absolute left-[-2.4em] block h-[3em] w-[4.8em] bg-[radial-gradient(closest-side,rgb(0_0_0/0.65),rgb(0_0_0/0.3)_50%,transparent)]"
              style={{ top: `${cradle.bottom - 1.5}em`, transform: "translateZ(-1.1em) rotateX(90deg)" }}
            />
            <Drum />
            <Cradle label={label} />
            <canvas
              ref={canvas}
              width={canvasSize}
              height={canvasSize}
              aria-hidden="true"
              className="absolute block max-w-none rounded-full bg-[#050506]"
              style={disc(faceRadius + 0.04, -faceDepth)}
            />
            <Face />
            <span
              className="absolute block rounded-full bg-[linear-gradient(118deg,transparent_24%,rgb(255_255_255/0.13)_31%,rgb(255_255_255/0.04)_46%,transparent_47%,transparent_54%,rgb(255_255_255/0.06)_55%,transparent_63%)] bg-size-[180%_100%] shadow-[inset_0_0.05em_0.16em_rgb(255_255_255/0.12)]"
              style={{ ...disc(faceRadius, -0.006), backgroundPositionX: "calc(50% + var(--glare, -40%))" }}
            />
            <div
              ref={dial}
              role="slider"
              tabIndex={0}
              aria-label={label ? `${label} forecast` : "Forecast"}
              aria-valuemin={1}
              aria-valuemax={forecast.length}
              aria-valuenow={current + 1}
              aria-valuetext={`${reading.label}, ${degrees}°${unit}, ${reading.condition}`}
              className="group absolute size-0 cursor-pointer touch-none outline-none transform-3d"
            >
              <Ring />
              <span
                data-face
                className="absolute block"
                style={{ ...disc(ringRadius, 0.02), clipPath: ringArea, pointerEvents: "auto" }}
              />
              <span
                className="absolute block rounded-full border-[0.035em] border-(--glow) opacity-0 group-focus-visible:opacity-100"
                style={disc(ringRadius - 0.02, 0.024)}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const today: WeatherReading[] = [
  { label: "06:00", temperature: 14, condition: "clear" },
  { label: "08:00", temperature: 17, condition: "sunny" },
  { label: "10:00", temperature: 21, condition: "sunny" },
  { label: "12:00", temperature: 24, condition: "cloudy" },
  { label: "14:00", temperature: 22, condition: "rainy" },
  { label: "16:00", temperature: 18, condition: "stormy" },
  { label: "18:00", temperature: 17, condition: "rainy" },
  { label: "20:00", temperature: 16, condition: "cloudy" },
  { label: "22:00", temperature: 13, condition: "clear" },
  { label: "00:00", temperature: 4, condition: "cloudy" },
  { label: "02:00", temperature: -1, condition: "snowy" },
  { label: "04:00", temperature: -2, condition: "snowy" },
];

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

export function WeatherBitmap() {
  const [body, setBody] = useState(bodies[0].color);
  const [unit, setUnit] = useState<"C" | "F">("C");

  return (
    <div className="craft-fill flex min-h-[34rem] flex-col items-center justify-center gap-4 overflow-hidden px-4 py-8 sm:flex-row sm:gap-8">
      <div className="w-full max-w-[min(34rem,72svh)]" style={{ "--shell": body } as CSSProperties}>
        <WeatherDial forecast={today} defaultIndex={2} unit={unit} sound className="[--shell:inherit]" />
      </div>
      <div className="flex items-center gap-5 sm:flex-col">
        <Bodies value={body} onChange={setBody} />
        <button
          type="button"
          aria-label={unit === "C" ? "Show Fahrenheit" : "Show Celsius"}
          onClick={() => {
            click();
            setUnit(unit === "C" ? "F" : "C");
          }}
          className={optionClass}
        >
          °{unit}
        </button>
      </div>
    </div>
  );
}

export function WeatherBitmapPreview() {
  return <WeatherDial forecast={today} defaultIndex={2} interactive={false} />;
}
