"use client";

import { useEffect, useRef, useState } from "react";
import { Tabs } from "@base-ui/react/tabs";

import { cn } from "@/lib/utils";

type Ctx = CanvasRenderingContext2D;
type Light = { t: number; hour: number; night: number; dusk: number; day: number };

export type TimezonePen = {
  art: Ctx;
  glow: Ctx;
  light: Light;
  image: (path: string) => string;
};

export type TimezoneCity = {
  zone: string;
  name: string;
  short?: string;
  skyline: {
    src: string;
    width?: number;
    x?: number;
    offset?: number;
    trees?: boolean;
    zoom?: number;
    lit?: number;
    unlit?: [number, number, number][];
  };
  ground?: string;
  behind?: (pen: TimezonePen) => void;
  front?: (pen: TimezonePen) => void;
  street?: (pen: TimezonePen) => void;
  air?: (pen: TimezonePen) => void;
};

export type TimezonePickerProps = {
  cities?: TimezoneCity[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (zone: string) => void;
  time?: Date;
  hour12?: boolean;
  speed?: number;
  animated?: boolean;
  controls?: boolean;
  label?: string;
  name?: string;
  assetPath?: string;
  className?: string;
};

const W = 360;
const H = 230;
const HORIZON = 218;
const SKY_MS = 1500;

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function rand(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function mix(a: string, b: string, t: number) {
  const channel = (color: string, i: number) => parseInt(color.slice(1 + i * 2, 3 + i * 2), 16);
  const parts = [0, 1, 2].map((i) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * t));
  return `#${parts.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
}

function rect(c: Ctx, color: string | CanvasGradient, x: number, y: number, w: number, h: number) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

function dot(c: Ctx, color: string, x: number, y: number, r: number) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

function polygon(c: Ctx, color: string | CanvasGradient, points: number[]) {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fill();
}

function halo(c: Ctx, x: number, y: number, r: number, rgb: string, alpha: number) {
  if (alpha <= 0.01) return;
  const gradient = c.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, `rgba(${rgb}, ${alpha})`);
  gradient.addColorStop(1, `rgba(${rgb}, 0)`);
  rect(c, gradient, x - r, y - r, r * 2, r * 2);
}

function both(pen: TimezonePen, draw: (c: Ctx) => void) {
  draw(pen.art);
  draw(pen.glow);
}

function cutOut(c: Ctx, draw: () => void) {
  c.save();
  c.globalCompositeOperation = "destination-out";
  draw();
  c.restore();
}

type Picture = {
  image: HTMLImageElement;
  ready: boolean;
  ratio: number;
  lights: HTMLCanvasElement | null;
};

const pictures = new Map<string, Picture>();
const redraws = new Set<() => void>();

function picture(src: string, lit = 0, unlit: [number, number, number][] = []) {
  const known = pictures.get(src);
  if (known) return known;
  const image = new Image();
  const entry: Picture = { image, ready: false, ratio: 0.5, lights: null };
  pictures.set(src, entry);
  image.decoding = "async";
  image.onload = () => {
    entry.ratio = image.naturalHeight / image.naturalWidth;
    try {
      if (lit) entry.lights = findWindows(image, lit, unlit);
    } catch {
      entry.lights = null;
    }
    entry.ready = true;
    redraws.forEach((redraw) => redraw());
  };
  image.src = src;
  return entry;
}

function findWindows(image: HTMLImageElement, lit: number, unlit: [number, number, number][]) {
  const width = Math.min(900, image.naturalWidth);
  const height = Math.round((width * image.naturalHeight) / image.naturalWidth);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  const luma = new Float32Array(width * height);
  for (let i = 0; i < luma.length; i++) {
    luma[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
  }

  const stride = width + 1;
  const sum = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += luma[y * width + x];
      sum[(y + 1) * stride + x + 1] = sum[y * stride + x + 1] + row;
    }
  }

  const r = 4;
  const area = (2 * r + 1) ** 2;
  const mask = new Uint8Array(width * height);
  for (let y = r; y < height - r; y++) {
    for (let x = r; x < width - r; x++) {
      const i = y * width + x;
      if (data[i * 4 + 3] < 250 || data[i * 4 + 2] > data[i * 4] + 12 || luma[i] >= 140) continue;
      const top = (y - r) * stride;
      const bottom = (y + r + 1) * stride;
      const total = sum[bottom + x + r + 1] - sum[top + x + r + 1] - sum[bottom + x - r] + sum[top + x - r];
      if (total / area - luma[i] > 22) mask[i] = 1;
    }
  }

  const out = ctx.createImageData(width, height);
  const stack: number[] = [];
  for (let first = 0; first < mask.length; first++) {
    if (mask[first] !== 1) continue;
    const blob: number[] = [];
    let x0 = width;
    let y0 = height;
    let x1 = 0;
    let y1 = 0;
    stack.push(first);
    mask[first] = 2;
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % width;
      const y = Math.floor(i / width);
      blob.push(i);
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      for (const next of [i - 1, i + 1, i - width, i + width]) {
        if (mask[next] !== 1) continue;
        mask[next] = 2;
        stack.push(next);
      }
    }
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    if (unlit.some(([left, right, top]) => x0 / width >= left && x1 / width <= right && y0 / height >= top)) continue;
    if (w < 2 || h < 3 || w > 9 || h > 14 || blob.length < w * h * 0.5) continue;
    const floor = Math.floor(y0 / 9);
    const block = Math.floor(x0 / 28);
    if (rand(floor * 7.31 + block * 13.7) > lit) continue;
    const warm = rand(block * 3.3 + floor * 0.7);
    for (const pixel of blob) {
      out.data.set([255, 196 + Math.round(warm * 46), 110 + Math.round(warm * 90), 205], pixel * 4);
    }
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

function paint(pen: TimezonePen, entry: Picture, x: number, bottom: number, w: number) {
  if (!entry.ready) return 0;
  const h = w * entry.ratio;
  const { art, glow, light } = pen;
  art.drawImage(entry.image, x, bottom - h, w, h);
  if (light.night <= 0.02) return h;
  cutOut(glow, () => glow.drawImage(entry.image, x, bottom - h, w, h));
  if (entry.lights) {
    glow.save();
    glow.globalAlpha = light.night;
    glow.drawImage(entry.lights, x, bottom - h, w, h);
    glow.restore();
  }
  return h;
}

function tree(c: Ctx, x: number, s: number) {
  const leaf = "#658050";
  rect(c, "#4f3d2e", x - 0.7 * s, -9 * s, 1.4 * s, 9 * s);
  for (let i = 0; i < 9; i++) {
    const angle = rand(x + i) * Math.PI * 2;
    const distance = rand(x + i + 20) * 4.5 * s;
    const color = i < 4 ? mix(leaf, "#000000", 0.2) : i < 7 ? leaf : mix(leaf, "#ffffff", 0.18);
    dot(c, color, x + Math.cos(angle) * distance, -12 * s + Math.sin(angle) * distance * 0.7, (3 + rand(x + i + 40) * 2.6) * s);
  }
}

const TREES = [[-3, 0.45], [4, 0.8], [13, 0.6], [23, 0.95], [32, 0.7]];

function drawSkyline(pen: TimezonePen, city: TimezoneCity) {
  const { src, width = 190, offset = 0, trees, lit = 0.3, unlit } = city.skyline;
  const entry = picture(pen.image(src), lit, unlit);
  if (!trees) {
    paint(pen, entry, -offset, 0, width);
    return;
  }
  both(pen, (c) => {
    c.save();
    c.beginPath();
    c.rect(0, -12, 12, 12);
    c.rect(12, -22, 10, 22);
    c.rect(22, -34, 14, 34);
    c.rect(36, -160, W, 160);
    c.clip();
  });
  paint(pen, entry, -offset, 0, width);
  both(pen, (c) => c.restore());
  for (const [x, size] of TREES) {
    tree(pen.art, x, size);
    cutOut(pen.glow, () => tree(pen.glow, x, size));
  }
}

function lane(t: number, speed: number, start: number, span = 70) {
  return ((t * speed + start) % (W + span)) - span / 2;
}

function headlights({ glow, light }: TimezonePen, x: number, y: number) {
  if (light.night < 0.05) return;
  const beam = glow.createLinearGradient(x, 0, x + 30, 0);
  beam.addColorStop(0, `rgba(255, 238, 190, ${0.45 * light.night})`);
  beam.addColorStop(1, "rgba(255, 238, 190, 0)");
  polygon(glow, beam, [x, y - 0.6, x + 30, y - 5, x + 30, y + 3.5]);
  dot(glow, `rgba(255, 245, 215, ${light.night})`, x, y, 0.8);
}

function birds({ art, light }: TimezonePen, y0: number, seed: number) {
  if (light.day < 0.15) return;
  art.save();
  art.strokeStyle = "#657280";
  art.lineWidth = 0.8;
  art.lineCap = "round";
  art.globalAlpha *= clamp(light.day * 1.4);
  const lead = ((light.t * 0.012 + seed * 97) % (W + 180)) - 90;
  for (let i = 0; i < 3; i++) {
    const x = lead - Math.ceil(i / 2) * 6;
    const y = y0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 3.5 + Math.sin(light.t * 0.002 + i) * 1.5;
    const flap = Math.sin(light.t * 0.014 + i * 1.7) * 1.8;
    art.beginPath();
    art.moveTo(x - 3, y - flap);
    art.quadraticCurveTo(x - 1.2, y - 1, x, y);
    art.quadraticCurveTo(x + 1.2, y - 1, x + 3, y - flap);
    art.stroke();
  }
  art.restore();
}

function torch({ glow, light }: TimezonePen) {
  const x = 20.4;
  const y = -73.2;
  const flicker = Math.sin(light.t * 0.009) + 0.45 * Math.sin(light.t * 0.017);
  halo(glow, x, y - 1, 8 + flicker, "255, 164, 52", 0.24 + 0.6 * light.night);
  glow.fillStyle = "#ffad32";
  glow.beginPath();
  glow.moveTo(x, y);
  glow.bezierCurveTo(x - 2.5, y, x - 1, y - 2.7, x + 0.8, y - 4 - flicker * 0.5);
  glow.bezierCurveTo(x + 0.3, y - 2, x + 2.8, y - 0.4, x, y);
  glow.fill();
  dot(glow, "#fff3bb", x, y - 0.9, 0.8);
}

function taxi(pen: TimezonePen) {
  const x = lane(pen.light.t, 0.019, 145);
  const h = paint(pen, picture(pen.image("new-york/taxi.webp")), x, 8, 24);
  if (!h) return;
  headlights(pen, x + 23, 8 - h * 0.45);
  halo(pen.glow, x + 1, 8 - h * 0.53, 4, "255, 50, 40", pen.light.night * 0.7);
}

function londonEye({ art, glow, light }: TimezonePen) {
  const x = -5;
  const y = -43;
  const r = 36;
  art.save();
  art.strokeStyle = "#8596a6";
  art.lineWidth = 0.9;
  art.beginPath();
  art.arc(x, y, r, 0, Math.PI * 2);
  art.stroke();
  art.lineWidth = 0.35;
  art.beginPath();
  art.arc(x, y, r - 2, 0, Math.PI * 2);
  for (let i = 0; i < 32; i++) {
    const angle = light.t * 0.000065 + (i * Math.PI) / 16;
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    art.moveTo(x, y);
    art.lineTo(px, py);
    rect(art, "#667989", px - 1.45, py - 0.9, 2.9, 1.8);
    dot(glow, `rgba(255, 213, 153, ${light.night})`, px, py, 1);
  }
  art.stroke();
  art.lineWidth = 2;
  art.beginPath();
  art.moveTo(x - 15, 0);
  art.lineTo(x, y);
  art.lineTo(x + 8, 0);
  art.stroke();
  dot(art, "#617486", x, y, 2.5);
  art.restore();
}

function bigBen({ glow, light }: TimezonePen) {
  const x = 121;
  const y = -82.5;
  halo(glow, x, y, 13, "255, 207, 121", light.night * 0.6);
  dot(glow, "#72502b", x, y, 6.1);
  dot(glow, "#fff1c9", x, y, 5.2);
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    dot(glow, "#755830", x + Math.sin(angle) * 4.5, y - Math.cos(angle) * 4.5, 0.35);
  }
  glow.strokeStyle = "#27221e";
  glow.lineCap = "round";
  for (const [turns, length, weight] of [[light.hour / 12, 2.7, 1.1], [light.hour, 4, 0.75]]) {
    const angle = turns * 2 * Math.PI;
    glow.lineWidth = weight;
    glow.beginPath();
    glow.moveTo(x, y);
    glow.lineTo(x + Math.sin(angle) * length, y - Math.cos(angle) * length);
    glow.stroke();
  }
}

function bus(pen: TimezonePen) {
  const { glow, light } = pen;
  const x = W - lane(light.t, 0.016, 260, 90);
  const entry = picture(pen.image("london/bus.webp"));
  const h = paint(pen, entry, x, 9, 37);
  if (!h || !light.night) return;
  glow.save();
  glow.globalAlpha = light.night * 0.36;
  glow.drawImage(entry.image, x, 9 - h, 37, h);
  glow.restore();
  for (const y of [0.18, 0.55]) {
    for (const left of [0.21, 0.38, 0.52, 0.67]) {
      rect(glow, `rgba(255, 218, 155, ${light.night * 0.72})`, x + left * 37, 9 - h + y * h, 4.3, 1.8);
    }
  }
  dot(glow, `rgba(255, 237, 189, ${light.night})`, x + 0.6, 5, 0.65);
  halo(glow, x, 5, 4, "255, 223, 164", light.night * 0.65);
}

function river({ art, glow, light }: TimezonePen) {
  const depth = H - HORIZON;
  const gradient = art.createLinearGradient(0, 0, 0, depth);
  gradient.addColorStop(0, "#8faeaf");
  gradient.addColorStop(1, "#719097");
  rect(art, gradient, 0, 0, W, depth);
  for (let i = 0; i < 30; i++) {
    const y = 2 + rand(17 + i) * (depth - 3);
    const x = (rand(17 + i * 3) * W + light.t * 0.004 * (1 + rand(i))) % W;
    rect(art, "rgba(255, 255, 255, 0.22)", x, y, 3 + rand(i + 9) * 7, 0.5);
    const shimmer = 0.5 + 0.5 * Math.sin(light.t * 0.003 + i * 2);
    rect(glow, `rgba(255, 205, 130, ${light.night * 0.4 * shimmer})`, (x * 1.7) % W, y, 2 + rand(i) * 5, 0.7);
  }
  const x = W - lane(light.t, 0.007, 260, 90) - 32;
  polygon(art, "#f3f1ea", [x, 5, x + 32, 5, x + 29, 9, x + 3, 9]);
  rect(art, "#33424f", x + 6, 1, 21, 4);
  rect(art, "#f4f5f6", x + 5, 0, 23, 1.2);
  rect(art, "#9e9d98", x, 7.6, 32, 0.8);
  rect(glow, `rgba(255, 220, 150, ${light.night * 0.85})`, x + 6, 1, 21, 4);
  halo(glow, x + 16, 12, 18, "255, 200, 120", light.night * 0.25);
}

function car(pen: TimezonePen) {
  const { art, light } = pen;
  const x = lane(light.t, 0.016, 120);
  polygon(art, "#f2f2f2", [x, 7, x, 4, x + 4, 3.4, x + 7, 0.4, x + 13, 0.4, x + 15.6, 3.4, x + 18, 4, x + 18, 7]);
  polygon(art, "#34404c", [x + 7.6, 3.2, x + 8.2, 1.1, x + 12.6, 1.1, x + 14.4, 3.2]);
  rect(art, "#2b2b2b", x, 6.6, 18, 1);
  for (const wheel of [4, 14]) {
    dot(art, "#18191b", x + wheel, 8, 1.7);
    dot(art, "#8a8d92", x + wheel, 8, 0.7);
  }
  headlights(pen, x + 18, 5);
  halo(pen.glow, x + 0.3, 5, 4, "255, 50, 40", light.night * 0.7);
}

function balloon({ art, light }: TimezonePen) {
  art.save();
  art.globalAlpha *= light.day;
  art.translate(((light.t * 0.003 + 105) % (W + 40)) - 20, 90 + Math.sin(light.t * 0.0008) * 4);
  art.scale(0.75, 0.75);
  art.save();
  art.beginPath();
  art.moveTo(0, 6);
  art.bezierCurveTo(-7, 0, -8, -8, -5, -11);
  art.arc(0, -8, 6.4, Math.PI * 1.15, Math.PI * 1.85);
  art.bezierCurveTo(8, -8, 7, 0, 0, 6);
  art.closePath();
  art.clip();
  for (let i = 0; i < 6; i++) rect(art, i % 3 === 1 ? "#fff1cc" : "#d86a47", -8 + i * 2.7, -16, 2.7, 24);
  rect(art, "rgba(0, 0, 0, 0.18)", 2.5, -16, 6, 24);
  art.restore();
  art.strokeStyle = "#5a4630";
  art.lineWidth = 0.35;
  art.beginPath();
  art.moveTo(-1.6, 5);
  art.lineTo(-1.2, 8.5);
  art.moveTo(1.6, 5);
  art.lineTo(1.2, 8.5);
  art.stroke();
  rect(art, "#7a5532", -1.4, 8.5, 2.8, 2.2);
  art.restore();
}

function litMarble(pen: TimezonePen) {
  const { glow, light } = pen;
  const entry = picture(pen.image("india/skyline.webp"));
  if (!entry.ready || light.night < 0.05) return;
  const h = 202 * entry.ratio;
  glow.save();
  glow.globalAlpha = light.night * 0.45;
  glow.beginPath();
  glow.rect(202 * 0.43, -h, 202 * 0.57, h);
  glow.clip();
  glow.drawImage(entry.image, 0, -h, 202, h);
  glow.restore();
  halo(glow, 202 * 0.205, -h * 0.36, 12, "255, 170, 90", light.night * 0.45);
}

function ambassador(pen: TimezonePen) {
  const { glow, light } = pen;
  const x = lane(light.t, 0.017, 130, 80);
  const h = paint(pen, picture(pen.image("india/ambassador.webp")), x, 9, 32);
  if (!h) return;
  const y = 9 - h / 2;
  dot(glow, `rgba(255, 236, 183, ${light.night})`, x + 31, y, 0.9);
  halo(glow, x + 32, y, 5, "255, 221, 153", light.night * 0.65);
  dot(glow, `rgba(255, 67, 45, ${light.night})`, x + 1, y, 0.7);
}

function bulletTrain(pen: TimezonePen) {
  const { art, glow, light } = pen;
  rect(art, "#818995", 0, 2, W, 1);
  both(pen, (c) => {
    c.save();
    c.translate(((light.t * 0.11 + 215) % 1040) - 340, 3);
  });
  const body = new Path2D(
    "M0-2C4-5 19-5 27-11Q32-14 39-14L256-14C273-14 274-8 287-6Q306-3 306-1L301 0L4 0Z",
  );
  cutOut(glow, () => glow.fill(body));
  const shell = art.createLinearGradient(0, -14, 0, 0);
  shell.addColorStop(0, "#a8b8c8");
  shell.addColorStop(0.22, "#ffffff");
  shell.addColorStop(0.72, "#edf2f8");
  shell.addColorStop(1, "#8997a8");
  art.fillStyle = shell;
  art.fill(body);
  art.clip(body);
  rect(art, "#154692", 0, -5, 306, 1.7);
  rect(art, "#154692", 0, -2.7, 306, 0.55);
  polygon(art, "#243750", [260, -13, 272, -12, 281, -8, 267, -8]);
  polygon(art, "#243750", [19, -8, 31, -13, 38, -13, 32, -8]);
  for (let coach = 0; coach < 3; coach++) {
    const start = 41 + coach * 72;
    if (coach) rect(art, "#56677c", start - 2, -14, 1.4, 14);
    for (const door of [start, start + 65]) {
      rect(art, "#aab7c2", door, -12, 4, 10);
      rect(art, "#344759", door + 1, -10, 2, 3);
    }
    for (let i = 0; i < 11; i++) {
      const left = start + 7 + i * 5.2;
      rect(art, "#263c55", left, -10.5, 3, 3.4);
      rect(glow, `rgba(255, 225, 171, ${light.night * 0.82})`, left, -10.5, 3, 3.4);
    }
  }
  headlights(pen, 303, -2);
  both(pen, (c) => c.restore());
}

function petals({ art, light }: TimezonePen) {
  for (let i = 0; i < 8; i++) {
    const speed = 0.5 + rand(i + 4);
    const x = (rand(i) * W + light.t * 0.011 * speed + Math.sin(light.t * 0.0015 + i) * 6 + W) % W;
    const y = (rand(i + 8) * H + light.t * 0.016 * speed) % H;
    art.fillStyle = i % 3 ? "#f7bfd0" : "#fbd9e4";
    art.beginPath();
    art.ellipse(x, y, 1.4, 0.8, light.t * 0.002 * speed + i, 0, Math.PI * 2);
    art.fill();
  }
}

export const timezoneCities: TimezoneCity[] = [
  {
    zone: "America/New_York",
    name: "New York",
    short: "NYC",
    skyline: { src: "new-york/skyline.webp", width: 182, unlit: [[0, 0.21, 0]] },
    front: torch,
    street: taxi,
    air: (pen) => birds(pen, 92, 1),
  },
  {
    zone: "Europe/London",
    name: "London",
    skyline: { src: "london/skyline.webp", width: 392, x: 210, trees: true, zoom: 1.18 },
    behind: londonEye,
    front: bigBen,
    street: bus,
  },
  {
    zone: "Europe/Paris",
    name: "Paris",
    skyline: { src: "paris/skyline.webp", width: 300, x: 210, offset: 28, trees: true },
    street: river,
    air: (pen) => birds(pen, 90, 3),
  },
  {
    zone: "Asia/Dubai",
    name: "Dubai",
    skyline: { src: "dubai/skyline.webp", width: 324, x: 210, offset: 64, trees: true },
    ground: "#a9a49c",
    street: car,
    air: balloon,
  },
  {
    zone: "Asia/Kolkata",
    name: "India",
    skyline: { src: "india/skyline.webp", width: 202, lit: 0.5, unlit: [[0.43, 1, 0]] },
    ground: "#948c81",
    front: litMarble,
    street: ambassador,
  },
  {
    zone: "Asia/Tokyo",
    name: "Tokyo",
    skyline: { src: "tokyo/skyline.webp", width: 306, x: 210, trees: true },
    ground: "#abb2bc",
    street: bulletTrain,
    air: petals,
  },
];

const skyStops: [number, string, string][] = [
  [0, "#070b1d", "#16203f"],
  [4.5, "#0a1027", "#1d2650"],
  [5.8, "#1c2a5c", "#d0786a"],
  [6.8, "#4a7cc4", "#f6c39a"],
  [9, "#4a8fe0", "#bfe0f7"],
  [15, "#4589dc", "#c6e2f6"],
  [17.3, "#4170bf", "#f3c293"],
  [18.4, "#26336f", "#ec7c58"],
  [19.4, "#121a42", "#46396d"],
  [21, "#080c20", "#182143"],
  [24, "#070b1d", "#16203f"],
];

const stars = Array.from({ length: 32 }, (_, i) => ({
  x: rand(i) * W,
  y: rand(i + 99) * HORIZON * 0.7,
  size: 0.5 + rand(i + 7) * 0.9,
  phase: rand(i + 3) * 6,
}));

function skyColors(hour: number) {
  const next = skyStops.findIndex(([at], i) => i > 0 && at >= hour);
  const [h0, top0, bottom0] = skyStops[next - 1];
  const [h1, top1, bottom1] = skyStops[next];
  const t = (hour - h0) / (h1 - h0);
  return { top: mix(top0, top1, t), bottom: mix(bottom0, bottom1, t) };
}

function darkness(hour: number) {
  if (hour < 12) return 1 - clamp((hour - 4.5) / 2.5);
  return clamp((hour - 17) / 2.6);
}

function partOfDay(hour: number) {
  if (hour < 5) return "Night";
  if (hour < 7) return "Dawn";
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  if (hour < 19.5) return "Sunset";
  if (hour < 22) return "Evening";
  return "Night";
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function clock(zone: string, now: number, hour12 = false) {
  let format = formatters.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      timeZoneName: "shortOffset",
    });
    formatters.set(zone, format);
  }
  const parts = format.formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  const h = Number(get("hour"));
  const hour = h + Number(get("minute")) / 60 + Number(get("second")) / 3600;
  const text = `${hour12 ? h % 12 || 12 : get("hour")}:${get("minute")}`;
  const suffix = hour12 ? (h < 12 ? "AM" : "PM") : "";
  return {
    hour,
    text,
    suffix,
    offset: get("timeZoneName"),
    spoken: `${[text, suffix].filter(Boolean).join(" ")}, ${partOfDay(hour).toLowerCase()}`,
  };
}

type Scene = { city: TimezoneCity; previous: TimezoneCity | null; start: number; from: number; hour: number };
type Layers = { main: Ctx; art: Ctx; glow: Ctx };

function render(
  { main, art, glow }: Layers,
  scene: Scene,
  now: number,
  date: number,
  { speed, still, image }: { speed: number; still: boolean; image: TimezonePen["image"] },
) {
  const { width, height } = main.canvas;
  const scale = width / W;
  const elapsed = still ? Infinity : (now - scene.start) * speed;
  const target = clock(scene.city.zone, date).hour;
  let hour = target;
  if (elapsed < SKY_MS) {
    const p = elapsed / SKY_MS;
    const eased = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
    const shortest = ((target - scene.from + 36) % 24) - 12;
    hour = (scene.from + shortest * eased + 24) % 24;
  }
  scene.hour = hour;

  const colors = skyColors(hour);
  const night = darkness(hour);
  const day = 1 - night;
  const dusk = Math.max(0, 1 - Math.abs(hour - 6.2) / 1.4, 1 - Math.abs(hour - 18.3) / 1.4);
  const pen: TimezonePen = { art, glow, image, light: { t: still ? 0 : now, hour, night, dusk, day } };

  main.setTransform(scale, 0, 0, scale, 0, 0);
  const gradient = main.createLinearGradient(0, 0, 0, HORIZON);
  gradient.addColorStop(0, mix(colors.top, "#f6faff", 0.45 * day));
  gradient.addColorStop(1, mix(colors.bottom, "#ffffff", 0.7 * day));
  rect(main, gradient, 0, 0, W, H);

  if (night > 0.05) {
    for (const { x, y, size, phase } of stars) {
      main.globalAlpha = night * (0.45 + 0.55 * Math.sin(pen.light.t * 0.0016 + phase) ** 2);
      rect(main, "#ffffff", x, y, size, size);
    }
    main.globalAlpha = 1;
  }

  const sunUp = hour >= 6 && hour <= 18;
  const arc = sunUp ? (hour - 6) / 12 : ((hour + 6) % 24) / 12;
  const x = 24 + arc * (W - 48);
  const y = HORIZON - Math.sin(Math.PI * arc) * 170 + 8;
  halo(main, 24 + clamp((hour - 6) / 12) * (W - 48), HORIZON, 240, "255, 150, 95", dusk * 0.55);
  if (sunUp) {
    halo(main, x, y, 70, "255, 236, 190", 0.55);
    dot(main, mix("#fff7da", "#ffad66", 1 - Math.sin(Math.PI * arc)), x, y, 9);
  } else {
    halo(main, x, y, 40, "220, 230, 255", 0.28);
    dot(main, "#f3f0e4", x, y, 8.5);
    dot(main, mix(colors.top, colors.bottom, clamp(y / HORIZON)), x + 4, y - 2.5, 7.6);
  }

  both(pen, (c) => {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, width, height);
    c.setTransform(scale, 0, 0, scale, 0, 0);
  });

  const shown: [TimezoneCity, boolean][] = [[scene.city, true]];
  if (elapsed < 900 && scene.previous) shown.unshift([scene.previous, false]);

  for (const [city, arriving] of shown) {
    const { skyline } = city;
    const left = skyline.x ?? W - (skyline.width ?? 190);
    const drop = (at: number, tall: number) => {
      if (elapsed === Infinity) return 0;
      const delay = (at / W) * (arriving ? 460 : 220);
      if (!arriving) return clamp((elapsed - delay) / 480) ** 3 * (tall + 30);
      return (1 - clamp((elapsed - 300 - delay) / 800)) ** 3 * (tall + 30);
    };
    const layer = (top: number, zoom: number, dx: number, dy: number, draw: () => void) => {
      both(pen, (c) => {
        c.save();
        c.beginPath();
        c.rect(0, top, W, top ? H - top : HORIZON);
        c.clip();
        c.translate(W, HORIZON);
        c.scale(zoom, zoom);
        c.translate(dx - W, dy);
      });
      draw();
      both(pen, (c) => c.restore());
    };

    const zoom = skyline.zoom ?? 1.3;
    const tall = (skyline.width ?? 190) * picture(image(skyline.src), skyline.lit ?? 0.3, skyline.unlit).ratio;
    if (city.behind) layer(0, zoom, left, drop(left - 5, tall), () => city.behind?.(pen));
    layer(0, zoom, left, drop(left, tall), () => {
      drawSkyline(pen, city);
      if (picture(image(skyline.src)).ready) city.front?.(pen);
    });
    layer(HORIZON - 16, 1, 0, drop(W / 2, H - HORIZON), () => {
      rect(art, city.ground ?? "#85898c", 0, 0, W, H - HORIZON);
      city.street?.(pen);
    });
    if (arriving && city.air) {
      art.globalAlpha = elapsed === Infinity ? 1 : clamp((elapsed - 900) / 600);
      city.air(pen);
      art.globalAlpha = 1;
    }
  }

  art.setTransform(1, 0, 0, 1, 0, 0);
  art.globalCompositeOperation = "source-atop";
  if (night > 0.01) {
    rect(art, `rgba(20, 40, 110, ${0.22 * night})`, 0, 0, width, height);
    rect(art, `rgba(0, 0, 0, ${0.62 * night})`, 0, 0, width, height);
  }
  if (dusk > 0.01) rect(art, `rgba(255, 128, 80, ${0.22 * dusk * (1 - 0.5 * night)})`, 0, 0, width, height);
  art.globalCompositeOperation = "source-over";

  main.setTransform(1, 0, 0, 1, 0, 0);
  main.drawImage(art.canvas, 0, 0);
  main.drawImage(glow.canvas, 0, 0);
}

const css = `
.timezone-picker__in { animation: timezone-picker-in 520ms cubic-bezier(0.22, 1, 0.36, 1) both; }
@keyframes timezone-picker-in { from { opacity: 0; transform: translateY(0.35em); filter: blur(6px); } }
@media (prefers-reduced-motion: reduce) { .timezone-picker__in { animation: none; } }
`;

export function TimezonePicker({
  cities = timezoneCities,
  value,
  defaultValue,
  onValueChange,
  time,
  hour12 = false,
  speed = 1,
  animated = true,
  controls = true,
  label = "Time zone",
  name,
  assetPath = "/assets/timezone-sky",
  className,
}: TimezonePickerProps) {
  const [picked, setPicked] = useState(defaultValue);
  const [now, setNow] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const redrawRef = useRef(() => {});
  const sceneRef = useRef<Scene | null>(null);

  const zone = value ?? picked;
  const city = cities.find((item) => item.zone === zone) ?? cities[0];
  const fixed = time?.getTime();
  const moment = fixed ?? now;
  const shown = moment === null ? null : clock(city.zone, moment, hour12);
  const latest = useRef({ fixed, speed, animated, assetPath });

  useEffect(() => {
    latest.current = { fixed, speed, animated, assetPath };
    const scene = sceneRef.current;
    if (!scene) {
      sceneRef.current = { city, previous: null, start: -Infinity, from: 0, hour: 0 };
    } else if (scene.city.zone !== city.zone) {
      sceneRef.current = { city, previous: scene.city, start: performance.now(), from: scene.hour, hour: scene.hour };
    } else {
      scene.city = city;
    }
    redrawRef.current();
  }, [city, fixed, speed, animated, assetPath]);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const main = canvas?.getContext("2d");
    const art = document.createElement("canvas").getContext("2d");
    const glow = document.createElement("canvas").getContext("2d");
    if (!canvas || !main || !art || !glow) return;
    const layers = { main, art, glow };
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let visible = false;

    const loop = (at: number) => {
      const { fixed, speed, animated, assetPath } = latest.current;
      const still = !animated || motion.matches;
      if (canvas.width > 0 && sceneRef.current) {
        render(layers, sceneRef.current, at, fixed ?? Date.now(), {
          speed: Math.max(0.1, speed),
          still,
          image: (path) => (/^(\/|\.|[a-z]+:)/i.test(path) ? path : `${assetPath}/${path}`),
        });
      }
      if (!still) frame = requestAnimationFrame(loop);
    };
    const redraw = () => {
      cancelAnimationFrame(frame);
      if (visible) frame = requestAnimationFrame(loop);
    };

    const sizes = new ResizeObserver(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const target of [canvas, art.canvas, glow.canvas]) {
        target.width = Math.round(canvas.clientWidth * dpr);
        target.height = Math.round(canvas.clientHeight * dpr);
      }
      redraw();
    });
    const view = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      redraw();
    });
    const refresh = window.setInterval(() => {
      if (!latest.current.animated || motion.matches) redraw();
    }, 10000);

    redrawRef.current = redraw;
    redraws.add(redraw);
    sizes.observe(canvas);
    view.observe(canvas);
    motion.addEventListener("change", redraw);
    return () => {
      cancelAnimationFrame(frame);
      window.clearInterval(refresh);
      redraws.delete(redraw);
      sizes.disconnect();
      view.disconnect();
      motion.removeEventListener("change", redraw);
    };
  }, []);

  function choose(next: string) {
    const chosen = cities.find((item) => item.zone === next);
    if (!chosen || next === city.zone) return;
    if (value === undefined) setPicked(next);
    onValueChange?.(next);
    setAnnouncement(`${chosen.name}, ${clock(next, fixed ?? Date.now(), hour12).spoken}`);
  }

  return (
    <div className={cn("flex w-full max-w-[34rem] min-w-0 flex-col items-center gap-6", className)}>
      <style href="timezone-picker" precedence="default">
        {css}
      </style>
      <div className="w-full overflow-hidden rounded-3xl bg-card text-card-foreground shadow-xl ring-1 ring-foreground/10">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={shown ? `${city.name} skyline at ${shown.spoken}` : `${city.name} skyline`}
          className="block aspect-[360/230] w-full"
        />
        <div className="flex items-end justify-between gap-4 px-5 pt-4 pb-5">
          <div className="min-w-0">
            <div key={city.zone} className="timezone-picker__in truncate text-[15px] font-medium">
              {city.name}
            </div>
            <div className="mt-0.5 text-[13px] text-muted-foreground">
              {shown ? `${partOfDay(shown.hour)} · ${shown.offset}` : "\u00a0"}
            </div>
          </div>
          <div
            aria-hidden="true"
            className="shrink-0 text-[2.5rem] leading-none font-semibold tracking-[-0.03em] tabular-nums"
          >
            {(shown?.text ?? "--:--").split("").map((char, index) => (
              <span key={`${index}-${char}`} className="timezone-picker__in inline-block">
                {char}
              </span>
            ))}
            {shown?.suffix ? (
              <span className="ml-1.5 text-base font-medium tracking-normal text-muted-foreground">{shown.suffix}</span>
            ) : null}
          </div>
        </div>
      </div>

      {controls && cities.length > 1 ? (
        <Tabs.Root value={city.zone} onValueChange={(next) => choose(String(next))} className="max-w-full">
          <Tabs.List
            aria-label={label}
            className="relative z-0 flex w-fit max-w-full items-center overflow-x-auto rounded-full bg-muted p-1 [scrollbar-width:none]"
          >
            {cities.map((item) => (
              <Tabs.Tab
                key={item.zone}
                value={item.zone}
                className="h-8 shrink-0 rounded-full px-3.5 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none select-none transition-[color,scale] duration-200 ease-out hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:scale-[0.97] data-[active]:text-foreground motion-reduce:active:scale-100"
              >
                {item.short ?? item.name}
              </Tabs.Tab>
            ))}
            <Tabs.Indicator className="absolute top-(--active-tab-top) left-0 -z-10 h-(--active-tab-height) w-(--active-tab-width) translate-x-(--active-tab-left) rounded-full bg-background shadow-sm ring-1 ring-foreground/10 transition-[translate,width] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none dark:bg-foreground/15" />
          </Tabs.List>
        </Tabs.Root>
      ) : null}
      {name ? <input type="hidden" name={name} value={city.zone} /> : null}
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
