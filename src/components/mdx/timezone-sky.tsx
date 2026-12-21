"use client";

import { useEffect, useRef, useState } from "react";

type Ctx = CanvasRenderingContext2D;
type Frame = { t: number; hour: number; night: number; ink: string };
type Item = {
  x: number;
  w: number;
  h: number;
  draw?: (c: Ctx, f: Frame) => void;
  roof?: "antenna" | "spire";
  windows?: [number, number, number, number][];
  beacon?: [number, number];
};
type City = { name: string; short: string; zone: string; seed: number; items: Item[] };

const W = 360;
const H = 230;
const HORIZON = 216;
const SKY_MS = 1500;

function rand(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function hex(color: string) {
  const n = parseInt(color.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a: string, b: string, t: number) {
  const x = hex(a);
  const y = hex(b);
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * t));
  return `#${((1 << 24) | (c[0] << 16) | (c[1] << 8) | c[2]).toString(16).slice(1)}`;
}

function clamp(v: number, lo = 0, hi = 1) {
  return Math.min(hi, Math.max(lo, v));
}

function poly(c: Ctx, points: number[]) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fill();
}

function block(x: number, w: number, h: number, extra: Partial<Item> = {}): Item {
  return { x, w, h, ...extra };
}

function haus(x: number, w: number, h: number): Item {
  return {
    x,
    w,
    h,
    windows: [[0, w, -(h - 8), 0]],
    draw(c) {
      c.fillRect(0, -(h - 8), w, h - 8);
      poly(c, [0, -(h - 8), 4, -h, w - 4, -h, w, -(h - 8)]);
      c.fillRect(7, -h - 4, 2.5, 4);
      c.fillRect(w - 10, -h - 4, 2.5, 4);
    },
  };
}

function tint(c: Ctx, f: Frame, color: string, amount: number) {
  c.fillStyle = mix(f.ink, color, clamp(amount));
}

const cities: City[] = [
  {
    name: "New York",
    short: "NYC",
    zone: "America/New_York",
    seed: 3,
    items: [
      block(4, 26, 58),
      block(26, 20, 84, { roof: "antenna" }),
      {
        x: 50,
        w: 40,
        h: 168,
        windows: [[0, 40, -60, 0], [4, 36, -95, -60], [9, 31, -120, -95]],
        beacon: [20, -168],
        draw(c, f) {
          poly(c, [0, 0, 0, -60, 4, -60, 4, -95, 9, -95, 9, -120, 14, -120, 14, -132, 17, -132, 17, -142, 19.3, -142, 19.3, -168, 20.7, -168, 20.7, -142, 23, -142, 23, -132, 26, -132, 26, -120, 31, -120, 31, -95, 36, -95, 36, -60, 40, -60, 40, 0]);
          c.globalAlpha = f.night * 0.75;
          c.fillStyle = "#9cc3ff";
          poly(c, [14, -120, 14, -132, 17, -132, 17, -142, 23, -142, 23, -132, 26, -132, 26, -120]);
          c.globalAlpha = 1;
        },
      },
      block(94, 24, 66),
      block(114, 18, 98),
      {
        x: 136,
        w: 26,
        h: 158,
        windows: [[0, 26, -95, 0]],
        beacon: [13, -158],
        draw(c, f) {
          c.fillRect(0, -95, 26, 95);
          c.fillRect(3, -105, 20, 10);
          c.beginPath();
          c.moveTo(5, -105);
          c.quadraticCurveTo(13, -150, 21, -105);
          c.fill();
          c.fillRect(12.4, -158, 1.2, 30);
          c.strokeStyle = `rgba(255, 226, 168, ${f.night * 0.9})`;
          c.lineWidth = 0.7;
          for (let k = 0; k < 4; k++) {
            c.beginPath();
            c.moveTo(6.5 + k * 1.6, -106 - k * 4);
            c.quadraticCurveTo(13, -132 - k * 1.5, 19.5 - k * 1.6, -106 - k * 4);
            c.stroke();
          }
        },
      },
      block(166, 34, 54),
      block(196, 24, 112),
      block(224, 28, 72),
      block(254, 14, 132, { roof: "antenna" }),
      block(270, 32, 60),
      block(300, 26, 92),
      block(326, 34, 50),
    ],
  },
  {
    name: "London",
    short: "London",
    zone: "Europe/London",
    seed: 11,
    items: [
      block(0, 26, 40),
      {
        x: 40,
        w: 70,
        h: 30,
        windows: [[0, 70, -26, 0]],
        draw(c) {
          c.fillRect(0, -26, 70, 26);
          for (let i = 0; i < 9; i++) poly(c, [i * 8 + 2.5, -26, i * 8 + 4, -35, i * 8 + 5.5, -26]);
          c.fillRect(58, -48, 12, 22);
          poly(c, [58, -48, 64, -56, 70, -48]);
        },
      },
      {
        x: 24,
        w: 16,
        h: 168,
        draw(c, f) {
          c.fillRect(1, -110, 14, 110);
          c.fillRect(0, -128, 16, 18);
          c.fillRect(1.5, -138, 13, 10);
          poly(c, [0, -138, 8, -163, 16, -138]);
          c.fillRect(7.6, -168, 0.8, 6);
          c.fillStyle = mix("#e8e2cf", "#ffe3a0", f.night);
          c.beginPath();
          c.arc(8, -119, 5.6, 0, Math.PI * 2);
          c.fill();
          const hour = ((f.hour % 12) / 12) * Math.PI * 2;
          const minute = (f.hour % 1) * Math.PI * 2;
          c.strokeStyle = f.ink;
          c.lineCap = "round";
          c.lineWidth = 1;
          c.beginPath();
          c.moveTo(8, -119);
          c.lineTo(8 + Math.sin(hour) * 3, -119 - Math.cos(hour) * 3);
          c.stroke();
          c.lineWidth = 0.6;
          c.beginPath();
          c.moveTo(8, -119);
          c.lineTo(8 + Math.sin(minute) * 4.6, -119 - Math.cos(minute) * 4.6);
          c.stroke();
        },
      },
      block(110, 22, 48),
      {
        x: 130,
        w: 64,
        h: 104,
        draw(c, f) {
          const cx = 32;
          const cy = -56;
          const r = 46;
          const spin = f.t * 0.00004;
          c.strokeStyle = mix(f.ink, "#7cc4ff", f.night * 0.85);
          c.lineWidth = 1.6;
          c.beginPath();
          c.arc(cx, cy, r, 0, Math.PI * 2);
          c.stroke();
          c.lineWidth = 0.5;
          c.beginPath();
          for (let i = 0; i < 16; i++) {
            const a = spin + (i / 16) * Math.PI * 2;
            c.moveTo(cx, cy);
            c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
          }
          c.stroke();
          c.fillStyle = c.strokeStyle;
          for (let i = 0; i < 32; i++) {
            const a = spin + (i / 32) * Math.PI * 2;
            c.fillRect(cx + Math.cos(a) * (r + 1.5) - 1.2, cy + Math.sin(a) * (r + 1.5) - 1, 2.4, 2);
          }
          c.strokeStyle = f.ink;
          c.lineWidth = 2.2;
          c.beginPath();
          c.moveTo(cx - 18, 0);
          c.lineTo(cx, cy);
          c.lineTo(cx + 18, 0);
          c.stroke();
        },
      },
      block(196, 26, 64),
      {
        x: 222,
        w: 30,
        h: 158,
        beacon: [14, -158],
        draw(c, f) {
          poly(c, [0, 0, 12, -150, 14, -158, 15.5, -146, 30, 0]);
          c.globalAlpha = f.night * 0.35;
          c.fillStyle = "#cfe4ff";
          poly(c, [15, 0, 14, -150, 15.5, -146, 30, 0]);
          c.globalAlpha = 1;
        },
      },
      block(254, 22, 80),
      block(276, 26, 56, { roof: "antenna" }),
      {
        x: 300,
        w: 22,
        h: 92,
        draw(c, f) {
          c.beginPath();
          c.moveTo(0, 0);
          c.bezierCurveTo(-3, -50, 4, -92, 11, -92);
          c.bezierCurveTo(18, -92, 25, -50, 22, 0);
          c.fill();
          c.strokeStyle = `rgba(140, 210, 255, ${f.night * 0.45})`;
          c.lineWidth = 0.6;
          for (let i = 1; i < 6; i++) {
            c.beginPath();
            c.moveTo(1 + i * 3.5, 0);
            c.quadraticCurveTo(i * 2.4, -50, 11, -90);
            c.stroke();
          }
        },
      },
      block(322, 38, 44),
    ],
  },
  {
    name: "Paris",
    short: "Paris",
    zone: "Europe/Paris",
    seed: 17,
    items: [
      haus(0, 34, 36),
      haus(32, 30, 30),
      haus(60, 36, 40),
      {
        x: 100,
        w: 56,
        h: 172,
        beacon: [28, -172],
        draw(c, f) {
          tint(c, f, "#e0a640", f.night * 0.7);
          c.beginPath();
          c.moveTo(0, 0);
          c.quadraticCurveTo(14, -40, 18, -58);
          c.lineTo(14, -58);
          c.lineTo(14, -63);
          c.lineTo(42, -63);
          c.lineTo(42, -58);
          c.lineTo(38, -58);
          c.quadraticCurveTo(42, -40, 56, 0);
          c.lineTo(46, 0);
          c.quadraticCurveTo(28, -44, 10, 0);
          c.closePath();
          c.fill();
          poly(c, [18, -63, 22.5, -104, 21, -104, 21, -108, 35, -108, 35, -104, 33.5, -104, 38, -63]);
          poly(c, [24, -108, 27, -158, 29, -158, 32, -108]);
          c.fillRect(27.6, -172, 0.8, 16);
          if (f.night > 0.4 && Math.floor(f.t / 1000) % 10 < 5) {
            c.fillStyle = "#fff6d8";
            for (let i = 0; i < 46; i++) {
              const y = -rand(i * 3.1) * 160;
              const span = 56 * Math.pow(1 + y / 172, 2.2);
              const x = 28 + (rand(i * 7.7) - 0.5) * span * 0.9;
              if (rand(i + Math.floor(f.t / 90)) > 0.55) c.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
            }
          }
        },
      },
      haus(160, 32, 34),
      haus(190, 30, 42),
      block(224, 26, 118),
      haus(252, 36, 32),
      {
        x: 288,
        w: 34,
        h: 72,
        windows: [[4, 30, -40, 0]],
        beacon: [17, -72],
        draw(c, f) {
          c.fillRect(4, -40, 26, 40);
          c.fillRect(8, -50, 18, 10);
          tint(c, f, "#d9b25a", 0.15 + f.night * 0.4);
          c.beginPath();
          c.arc(17, -50, 9, Math.PI, 0);
          c.fill();
          c.fillRect(16, -66, 2, 8);
        },
      },
      haus(324, 36, 36),
    ],
  },
  {
    name: "Dubai",
    short: "Dubai",
    zone: "Asia/Dubai",
    seed: 23,
    items: [
      block(0, 22, 70, { roof: "spire" }),
      {
        x: 22,
        w: 14,
        h: 104,
        windows: [[0, 14, -86, 0]],
        draw(c) {
          poly(c, [0, 0, 0, -88, 14, -104, 14, 0]);
        },
      },
      {
        x: 38,
        w: 12,
        h: 92,
        windows: [[0, 12, -76, 0]],
        draw(c) {
          poly(c, [0, 0, 0, -78, 12, -92, 12, 0]);
        },
      },
      block(54, 20, 120),
      {
        x: 78,
        w: 30,
        h: 194,
        windows: [[0, 30, -40, 0], [3, 27, -72, -40], [6, 24, -104, -72]],
        beacon: [15, -194],
        draw(c, f) {
          poly(c, [0, 0, 0, -40, 3, -40, 3, -72, 6, -72, 6, -104, 9, -104, 9, -130, 11, -130, 11, -152, 12.5, -152, 12.5, -170, 14.3, -170, 15, -194, 15.7, -170, 17.5, -170, 17.5, -152, 19, -152, 19, -130, 21, -130, 21, -104, 24, -104, 24, -72, 27, -72, 27, -40, 30, -40, 30, 0]);
          c.globalAlpha = f.night * 0.6;
          c.fillStyle = "#bfe0ff";
          c.fillRect(14.6, -186, 0.8, 16);
          c.globalAlpha = 1;
        },
      },
      block(112, 22, 96, { roof: "spire" }),
      block(136, 18, 130),
      block(156, 26, 80),
      {
        x: 188,
        w: 38,
        h: 104,
        draw(c, f) {
          tint(c, f, "#b98cff", f.night * 0.45);
          c.beginPath();
          c.moveTo(6, 0);
          c.lineTo(6, -92);
          c.quadraticCurveTo(34, -72, 38, 0);
          c.closePath();
          c.fill();
          c.strokeStyle = f.ink;
          c.lineWidth = 1.6;
          c.beginPath();
          c.moveTo(4, 0);
          c.quadraticCurveTo(2, -60, 4, -104);
          c.stroke();
        },
      },
      block(232, 24, 72),
      {
        x: 262,
        w: 30,
        h: 86,
        draw(c, f) {
          tint(c, f, "#e8b64c", 0.18 + f.night * 0.5);
          c.beginPath();
          c.rect(0, -86, 30, 86);
          c.rect(6, -78, 18, 70);
          c.fill("evenodd");
        },
      },
      block(298, 22, 108, { roof: "spire" }),
      block(322, 38, 60),
    ],
  },
  {
    name: "Tokyo",
    short: "Tokyo",
    zone: "Asia/Tokyo",
    seed: 31,
    items: [
      block(0, 24, 62),
      block(22, 20, 90, { roof: "antenna" }),
      {
        x: 44,
        w: 44,
        h: 122,
        beacon: [22, -122],
        draw(c, f) {
          tint(c, f, "#e4572e", 0.3 + f.night * 0.55);
          c.beginPath();
          c.moveTo(0, 0);
          c.quadraticCurveTo(12, -30, 15, -46);
          c.lineTo(11, -46);
          c.lineTo(11, -52);
          c.lineTo(33, -52);
          c.lineTo(33, -46);
          c.lineTo(29, -46);
          c.quadraticCurveTo(32, -30, 44, 0);
          c.lineTo(36, 0);
          c.quadraticCurveTo(22, -30, 8, 0);
          c.closePath();
          c.fill();
          poly(c, [15, -52, 19, -84, 17, -84, 17, -90, 27, -90, 27, -84, 25, -84, 29, -52]);
          poly(c, [19.5, -90, 21.4, -112, 22.6, -112, 24.5, -90]);
          c.fillRect(21.6, -122, 0.8, 12);
        },
      },
      block(92, 26, 70),
      block(116, 22, 100),
      block(140, 30, 58),
      {
        x: 176,
        w: 20,
        h: 196,
        beacon: [10, -196],
        draw(c, f) {
          tint(c, f, "#9fd8ff", f.night * 0.55);
          poly(c, [0, 0, 8, -120, 6.5, -120, 6.5, -126, 13.5, -126, 13.5, -120, 12, -120, 20, 0]);
          c.fillRect(8.7, -152, 2.6, 26);
          c.fillRect(7.8, -157, 4.4, 5);
          poly(c, [9.3, -157, 10, -196, 10.7, -157]);
        },
      },
      block(204, 24, 84),
      block(226, 18, 110, { roof: "antenna" }),
      block(248, 30, 66),
      block(280, 26, 96),
      block(306, 20, 74),
      block(326, 34, 54),
    ],
  },
];

const skyStops: [number, string, string][] = [
  [0, "#070b1d", "#16203f"],
  [4.5, "#0a1027", "#1d2650"],
  [5.8, "#1c2a5c", "#d0786a"],
  [6.8, "#3f6db8", "#f6c39a"],
  [9, "#3d84d9", "#a8d2f2"],
  [15, "#3a7fd6", "#b4d8f2"],
  [17.3, "#4170bf", "#f3c293"],
  [18.4, "#26336f", "#ec7c58"],
  [19.4, "#121a42", "#46396d"],
  [21, "#080c20", "#182143"],
  [24, "#070b1d", "#16203f"],
];

function sky(hour: number) {
  let i = 0;
  while (skyStops[i + 1][0] < hour) i++;
  const [h0, t0, b0] = skyStops[i];
  const [h1, t1, b1] = skyStops[i + 1];
  const t = (hour - h0) / (h1 - h0);
  return { top: mix(t0, t1, t), bottom: mix(b0, b1, t) };
}

function darkness(hour: number) {
  if (hour < 4.5 || hour > 19.6) return 1;
  if (hour < 7) return 1 - (hour - 4.5) / 2.5;
  if (hour <= 17) return 0;
  return (hour - 17) / 2.6;
}

function period(hour: number) {
  if (hour < 5) return "Night";
  if (hour < 7) return "Dawn";
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  if (hour < 19.5) return "Sunset";
  if (hour < 22) return "Evening";
  return "Night";
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function clock(zone: string, now: Date) {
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
  const m = Number(get("minute"));
  const s = Number(get("second"));
  return { hour: h + m / 60 + s / 3600, text: `${get("hour")}:${get("minute")}`, offset: get("timeZoneName") };
}

const windowCache = new WeakMap<Item, [number, number, number][]>();

function windowsOf(item: Item, seed: number) {
  let list = windowCache.get(item);
  if (list) return list;
  list = [];
  const rects = item.windows ?? (item.draw ? [] : [[0, item.w, -item.h, 0] as [number, number, number, number]]);
  rects.forEach(([x0, x1, top, bottom], r) => {
    for (let y = bottom - 7; y > top + 3; y -= 6) {
      for (let x = x0 + 2.5; x + 2 < x1 - 1.5; x += 5) {
        const n = seed * 1000 + item.x * 7 + r * 131 + Math.round(x * 13 + y * 3);
        if (rand(n) < 0.42) list.push([x, y, rand(n + 0.5)]);
      }
    }
  });
  windowCache.set(item, list);
  return list;
}

function backdrop(seed: number) {
  const list: Item[] = [];
  let x = -6;
  let i = 0;
  while (x < W) {
    const w = 14 + rand(seed + i) * 18;
    list.push(block(x, w, 26 + rand(seed + i + 50) * 56));
    x += w - 2;
    i++;
  }
  return list;
}

const backdrops = cities.map((city) => backdrop(city.seed));
const stars = Array.from({ length: 70 }, (_, i) => [rand(i) * W, rand(i + 99) * HORIZON * 0.75, 0.5 + rand(i + 7) * 0.9, rand(i + 3) * 6]);

function drawItem(c: Ctx, item: Item, f: Frame, seed: number, lift: number) {
  c.save();
  c.translate(item.x, HORIZON + lift);
  c.fillStyle = f.ink;
  if (item.draw) item.draw(c, f);
  else {
    c.fillRect(0, -item.h, item.w, item.h);
    if (item.roof === "antenna") c.fillRect(item.w / 2 - 0.5, -item.h - 12, 1, 12);
    if (item.roof === "spire") poly(c, [item.w / 2 - 2.5, -item.h, item.w / 2, -item.h - 18, item.w / 2 + 2.5, -item.h]);
  }
  if (f.night > 0.02) {
    for (const [x, y, phase] of windowsOf(item, seed)) {
      const on = phase > 0.08 || Math.sin(f.t * 0.0004 + phase * 90) > 0;
      if (!on) continue;
      c.fillStyle = `rgba(255, ${200 + Math.round(phase * 30)}, ${110 + Math.round(phase * 40)}, ${f.night * (0.55 + phase * 0.45)})`;
      c.fillRect(x, y, 2, 2.6);
    }
  }
  const beacon = item.beacon ?? (item.roof === "antenna" ? [item.w / 2, -item.h - 12] : item.roof === "spire" ? [item.w / 2, -item.h - 18] : null);
  if (beacon && f.night > 0.05) {
    const blink = Math.sin(f.t * 0.004 + item.x) > 0.55 ? 1 : 0.15;
    c.fillStyle = `rgba(255, 70, 60, ${f.night * blink})`;
    c.beginPath();
    c.arc(beacon[0], beacon[1], 1.3, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

type Scene = { city: number; prev: number; start: number; from: number; hour: number };

function render(c: Ctx, scene: Scene, now: number, date: Date, still: boolean) {
  const elapsed = still ? Infinity : now - scene.start;
  const target = clock(cities[scene.city].zone, date).hour;
  let hour = target;
  if (elapsed < SKY_MS) {
    const p = elapsed / SKY_MS;
    const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
    const diff = ((target - scene.from + 36) % 24) - 12;
    hour = (scene.from + diff * e + 24) % 24;
  }
  scene.hour = hour;

  const colors = sky(hour);
  const night = darkness(hour);
  const f: Frame = { t: still ? 0 : now, hour, night, ink: mix("#34405f", "#070a16", night) };

  const gradient = c.createLinearGradient(0, 0, 0, HORIZON);
  gradient.addColorStop(0, colors.top);
  gradient.addColorStop(1, colors.bottom);
  c.fillStyle = gradient;
  c.fillRect(0, 0, W, HORIZON);

  if (night > 0.05) {
    c.fillStyle = "#ffffff";
    for (const [x, y, size, phase] of stars) {
      c.globalAlpha = night * (0.45 + 0.55 * Math.sin(f.t * 0.0016 + phase) ** 2);
      c.fillRect(x, y, size, size);
    }
    c.globalAlpha = 1;
  }

  const day = hour >= 6 && hour <= 18;
  const arc = day ? (hour - 6) / 12 : ((hour - 18 + 24) % 24) / 12;
  const bodyX = 24 + arc * (W - 48);
  const bodyY = HORIZON - Math.sin(Math.PI * arc) * 150 + 6;
  const low = 1 - Math.sin(Math.PI * arc);
  const twilight = Math.max(0, 1 - Math.abs(hour - 6.2) / 1.4, 1 - Math.abs(hour - 18.3) / 1.4);

  if (twilight > 0) {
    const glowX = 24 + clamp((hour - 6) / 12) * (W - 48);
    const glow = c.createRadialGradient(glowX, HORIZON, 0, glowX, HORIZON, 230);
    glow.addColorStop(0, `rgba(255, 150, 95, ${twilight * 0.55})`);
    glow.addColorStop(1, "rgba(255, 150, 95, 0)");
    c.fillStyle = glow;
    c.fillRect(0, 0, W, HORIZON);
  }

  const body = day ? mix("#fff7da", "#ffad66", low) : "#f3f0e4";
  const halo = c.createRadialGradient(bodyX, bodyY, 0, bodyX, bodyY, day ? 64 : 40);
  halo.addColorStop(0, day ? `rgba(255, 236, 190, 0.55)` : "rgba(220, 230, 255, 0.28)");
  halo.addColorStop(1, "rgba(255, 236, 190, 0)");
  c.fillStyle = halo;
  c.fillRect(0, 0, W, HORIZON);
  c.fillStyle = body;
  c.beginPath();
  c.arc(bodyX, bodyY, day ? 11 : 8.5, 0, Math.PI * 2);
  c.fill();
  if (!day) {
    c.fillStyle = mix(colors.top, colors.bottom, bodyY / HORIZON);
    c.beginPath();
    c.arc(bodyX + 4, bodyY - 2.5, 7.6, 0, Math.PI * 2);
    c.fill();
  }

  if (night < 0.7 && !still) {
    c.strokeStyle = `rgba(30, 40, 66, ${0.55 * (1 - night)})`;
    c.lineWidth = 0.9;
    c.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const x = ((now * (0.012 + i * 0.003) + i * 140) % (W + 60)) - 30;
      const y = 50 + i * 17 + Math.sin(now * 0.001 + i) * 4;
      const flap = Math.sin(now * 0.012 + i * 2) * 2.2;
      c.beginPath();
      c.moveTo(x - 3.5, y - flap);
      c.lineTo(x, y);
      c.lineTo(x + 3.5, y - flap);
      c.stroke();
    }
  }

  c.save();
  c.beginPath();
  c.rect(0, 0, W, HORIZON);
  c.clip();
  const haze: Frame = { ...f, ink: mix(f.ink, colors.bottom, 0.45), night: f.night * 0.4 };
  const layers: [number, number][] = [];
  if (elapsed < 900 && scene.prev !== scene.city) layers.push([scene.prev, -1]);
  layers.push([scene.city, 1]);
  for (const [index, direction] of layers) {
    const city = cities[index];
    const lift = (item: Item, delay: number) => {
      if (elapsed === Infinity) return 0;
      if (direction < 0) {
        const p = clamp((elapsed - (item.x / W) * 220) / 480);
        return p * p * p * (item.h + 24);
      }
      const p = clamp((elapsed - 260 - delay - (item.x / W) * 420) / 760);
      return (1 - (1 - (1 - p) ** 3)) * (item.h + 24);
    };
    backdrops[index].forEach((item) => drawItem(c, item, haze, city.seed + 500, lift(item, 0)));
    city.items.forEach((item) => drawItem(c, item, f, city.seed, lift(item, 90)));
  }
  c.restore();

  c.fillStyle = f.ink;
  c.fillRect(0, HORIZON, W, H - HORIZON);
  if (night > 0.05) {
    for (let i = 0; i < 26; i++) {
      const x = rand(i * 5 + cities[scene.city].seed) * W;
      const y = HORIZON + 3 + rand(i * 9) * (H - HORIZON - 6);
      const shimmer = 0.5 + 0.5 * Math.sin(f.t * 0.003 + i);
      c.fillStyle = `rgba(255, 210, 130, ${night * 0.35 * shimmer})`;
      c.fillRect(x, y, 3 + rand(i) * 6, 0.8);
    }
  }
}

export function TimezoneSky({ thumbnail = false }: { thumbnail?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const redraw = useRef(() => {});
  const scene = useRef<Scene>({ city: 4, prev: 4, start: -Infinity, from: 0, hour: 0 });
  const [index, setIndex] = useState(4);
  const [now, setNow] = useState<Date | null>(null);
  const [announce, setAnnounce] = useState("");

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const context = element.getContext("2d");
    if (!context) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let visible = true;
    let scale = 1;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      element.width = Math.round(element.clientWidth * dpr);
      element.height = Math.round(element.clientHeight * dpr);
      scale = element.width / W;
    };

    const loop = (time: number) => {
      context.setTransform(scale, 0, 0, scale, 0, 0);
      render(context, scene.current, time, new Date(), thumbnail || motion.matches);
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
    const time = clock(cities[next].zone, new Date());
    setAnnounce(`${cities[next].name}, ${time.text}, ${period(time.hour).toLowerCase()}`);
  }

  const city = cities[index];
  const time = now ? clock(city.zone, now) : null;

  return (
    <div className="tz-demo flex flex-col items-center gap-6">
      <div className="w-[min(100%,24rem)] overflow-hidden rounded-[24px] bg-white text-zinc-950 shadow-[0_0_0_1px_rgb(0_0_0/0.06),0_2px_4px_rgb(0_0_0/0.04),0_16px_40px_-16px_rgb(0_0_0/0.25)] dark:bg-zinc-900 dark:text-white dark:shadow-[0_0_0_1px_rgb(255_255_255/0.08),0_16px_40px_-16px_rgb(0_0_0/0.7)]">
        <canvas
          ref={canvas}
          role="img"
          aria-label={time ? `Sky over ${city.name} at ${time.text}, ${period(time.hour).toLowerCase()}` : `Sky over ${city.name}`}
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
        <div
          role="group"
          aria-label="City"
          className="flex flex-wrap items-center justify-center gap-0.5 rounded-full bg-zinc-100 p-1 shadow-[inset_0_1px_2px_rgb(0_0_0/0.06)] dark:bg-zinc-900 dark:shadow-[inset_0_1px_2px_rgb(0_0_0/0.5)]"
        >
          {cities.map((item, i) => (
            <button
              key={item.zone}
              type="button"
              aria-pressed={i === index}
              onClick={(event) => choose(i, event.timeStamp)}
              className="h-8 rounded-full px-3 text-xs font-medium text-zinc-500 outline-none transition-[color,background-color,box-shadow,scale] duration-200 ease-out select-none hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400/60 active:scale-[0.96] aria-pressed:bg-white aria-pressed:text-zinc-950 aria-pressed:shadow-[0_0_0_1px_rgb(0_0_0/0.06),0_1px_2px_rgb(0_0_0/0.1)] motion-reduce:active:scale-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:aria-pressed:bg-zinc-700 dark:aria-pressed:text-white"
            >
              {item.short}
            </button>
          ))}
        </div>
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
