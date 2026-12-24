export type Ctx = CanvasRenderingContext2D;
export type Light = { t: number; hour: number; night: number; dusk: number; day: number };
export type Pen = { c: Ctx; g: Ctx; l: Light };
export type Piece = { x: number; h: number; draw: (p: Pen) => void };
export type City = {
  name: string;
  short: string;
  zone: string;
  pieces: Piece[];
  ground: (p: Pen) => void;
  air: (p: Pen) => void;
};

export const W = 360;
export const H = 230;
export const B = 218;
export const SKY_MS = 1500;

export function rand(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function hex(color: string) {
  const n = parseInt(color.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mix(a: string, b: string, t: number) {
  const x = hex(a);
  const y = hex(b);
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * t));
  return `#${((1 << 24) | (c[0] << 16) | (c[1] << 8) | c[2]).toString(16).slice(1)}`;
}

export const dark = (color: string, amount: number) => mix(color, "#000000", amount);
export const light = (color: string, amount: number) => mix(color, "#ffffff", amount);

export function clamp(v: number, lo = 0, hi = 1) {
  return Math.min(hi, Math.max(lo, v));
}

export function P(c: Ctx, color: string | CanvasGradient, points: number[]) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fill();
}

export function R(c: Ctx, color: string | CanvasGradient, x: number, y: number, w: number, h: number) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

export function dot(c: Ctx, color: string, x: number, y: number, r: number) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

export function glow(g: Ctx, x: number, y: number, r: number, rgb: string, a: number) {
  if (a <= 0.01) return;
  const gradient = g.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, `rgba(${rgb}, ${a})`);
  gradient.addColorStop(1, `rgba(${rgb}, 0)`);
  g.fillStyle = gradient;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

export function at(p: Pen, x: number, y: number, fn: () => void, flip = 1) {
  p.c.save();
  p.g.save();
  p.c.translate(x, y);
  p.g.translate(x, y);
  if (flip < 0) {
    p.c.scale(-1, 1);
    p.g.scale(-1, 1);
  }
  fn();
  p.c.restore();
  p.g.restore();
}

export function windows(
  p: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  o: { cw: number; ch: number; gx: number; gy: number; glass: string; seed: number; density?: number; dim?: number },
) {
  const { c, g, l } = p;
  const cols = Math.floor((w + o.gx) / (o.cw + o.gx));
  const rows = Math.floor((h + o.gy) / (o.ch + o.gy));
  if (cols < 1 || rows < 1) return;
  const ox = x + (w - (cols * (o.cw + o.gx) - o.gx)) / 2;
  const oy = y + (h - (rows * (o.ch + o.gy) - o.gy)) / 2;
  c.fillStyle = o.glass;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) c.fillRect(ox + k * (o.cw + o.gx), oy + r * (o.ch + o.gy), o.cw, o.ch);
  }
  if (l.night < 0.02) return;
  const density = o.density ?? 0.45;
  const dim = o.dim ?? 1;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const n = o.seed * 977 + r * 31 + k * 7;
      const v = rand(n);
      if (v > density) continue;
      if (v < 0.03 && Math.sin(l.t * 0.0005 + n) < 0) continue;
      g.fillStyle = `rgba(255, ${196 + Math.round(v * 80)}, ${118 + Math.round(v * 120)}, ${l.night * (0.6 + v) * dim})`;
      g.fillRect(ox + k * (o.cw + o.gx), oy + r * (o.ch + o.gy), o.cw, o.ch);
    }
  }
}

export function beacon(p: Pen, x: number, y: number) {
  const { g, l } = p;
  if (l.night < 0.05) return;
  const on = Math.sin(l.t * 0.004 + x * 0.7) > 0.5;
  glow(g, x, y, on ? 5 : 2.5, "255, 60, 50", l.night * (on ? 0.9 : 0.25));
  dot(g, `rgba(255, 90, 80, ${l.night * (on ? 1 : 0.3)})`, x, y, 0.9);
}

export function slab(c: Ctx, x: number, w: number, h: number, color: string) {
  const side = Math.max(1.6, w * 0.2);
  R(c, color, x, -h, w, h);
  R(c, dark(color, 0.18), x + w - side, -h, side, h);
  R(c, light(color, 0.2), x, -h, 0.8, h);
  R(c, dark(color, 0.3), x - 0.4, -h - 1, w + 0.8, 1.2);
  return side;
}

export function building(
  x: number,
  w: number,
  h: number,
  color: string,
  glass: string,
  seed: number,
  roof?: "water" | "antenna" | "spire" | "ac",
  cell: [number, number, number, number] = [1.8, 2.6, 1.5, 2.4],
): Piece {
  return {
    x,
    h,
    draw(p) {
      const { c } = p;
      const side = slab(c, 0, w, h, color);
      windows(p, 1.6, -h + 3.5, w - side - 2.6, h - 7, { cw: cell[0], ch: cell[1], gx: cell[2], gy: cell[3], glass, seed });
      if (roof === "water") {
        const wx = w * 0.28;
        R(c, "#3b3330", wx, -h - 4, 0.7, 4);
        R(c, "#3b3330", wx + 5.3, -h - 4, 0.7, 4);
        R(c, "#7b5a40", wx - 0.3, -h - 10.5, 6.6, 6.5);
        R(c, "#5e4430", wx - 0.3, -h - 8.5, 6.6, 0.6);
        R(c, "#5e4430", wx - 0.3, -h - 6.2, 6.6, 0.6);
        P(c, "#4f3a2a", [wx - 1, -h - 10.5, wx + 7.3, -h - 10.5, wx + 3.15, -h - 14]);
      }
      if (roof === "antenna") {
        R(c, "#55585e", w / 2 - 0.4, -h - 14, 0.8, 14);
        beacon(p, w / 2, -h - 14);
      }
      if (roof === "spire") {
        P(c, dark(color, 0.1), [w / 2 - 2.4, -h, w / 2, -h - 18, w / 2 + 2.4, -h]);
        beacon(p, w / 2, -h - 18);
      }
      if (roof === "ac") {
        R(c, "#8c9097", 2, -h - 3, 4, 3);
        R(c, "#8c9097", w - 9, -h - 2.5, 5, 2.5);
      }
    },
  };
}

export function glassTower(x: number, w: number, h: number, color: string, seed: number, roof?: "antenna" | "spire" | "slant"): Piece {
  return {
    x,
    h,
    draw(p) {
      const { c, g, l } = p;
      const face = c.createLinearGradient(0, -h, 0, 0);
      face.addColorStop(0, light(color, 0.28));
      face.addColorStop(1, dark(color, 0.12));
      const side = Math.max(1.6, w * 0.24);
      if (roof === "slant") P(c, face, [0, 0, 0, -h + 10, w, -h, w, 0]);
      else R(c, face, 0, -h, w, h);
      R(c, dark(color, 0.22), w - side, roof === "slant" ? -h + 1 : -h, side, h);
      c.fillStyle = "rgba(255, 255, 255, 0.16)";
      for (let y = -h + 12; y < 0; y += 3.4) c.fillRect(0, y, w - side, 0.5);
      c.fillStyle = dark(color, 0.3);
      for (let x0 = 2.8; x0 < w - side; x0 += 2.8) c.fillRect(x0, -h + (roof === "slant" ? 10 : 0), 0.35, h);
      if (l.night > 0.02) {
        for (let y = -h + 12, r = 0; y < -2; y += 3.4, r++) {
          const v = rand(seed * 71 + r);
          if (v > 0.42) continue;
          const start = rand(seed + r * 3) * (w - side) * 0.5;
          g.fillStyle = `rgba(255, ${214 + Math.round(v * 60)}, ${160 + Math.round(v * 140)}, ${l.night * (0.45 + v)})`;
          g.fillRect(start, y + 0.6, (w - side - start) * (0.5 + v), 2);
        }
      }
      if (roof === "antenna") {
        R(c, "#5a5e66", w / 2 - 0.4, -h - 16, 0.8, 16);
        beacon(p, w / 2, -h - 16);
      }
      if (roof === "spire") {
        P(c, light(color, 0.1), [w / 2 - 2, -h, w / 2, -h - 22, w / 2 + 2, -h]);
        beacon(p, w / 2, -h - 22);
      }
    },
  };
}

export function haze(seed: number, color: string, lo: number, hi: number): Piece {
  return {
    x: W / 2,
    h: hi,
    draw(p) {
      let x = -4;
      let i = 0;
      while (x < W) {
        const w = 10 + rand(seed + i) * 18;
        const h = lo + rand(seed + i + 40) * (hi - lo);
        R(p.c, color, x, -h, w, h);
        windows(p, x + 1.5, -h + 3, w - 3, h - 5, { cw: 1.3, ch: 1.8, gx: 1.8, gy: 2.4, glass: color, seed: seed + i, density: 0.32, dim: 0.55 });
        x += w - 1;
        i++;
      }
    },
  };
}

export function lattice(c: Ctx, color: string, path: () => void, spacing = 2.6) {
  c.save();
  path();
  c.clip();
  c.globalAlpha = 0.3;
  R(c, color, -300, -300, 700, 400);
  c.globalAlpha = 1;
  c.strokeStyle = color;
  c.lineWidth = 0.5;
  c.beginPath();
  for (let k = -260; k < 320; k += spacing) {
    c.moveTo(k, 0);
    c.lineTo(k + 220, -220);
    c.moveTo(k, 0);
    c.lineTo(k - 220, -220);
  }
  c.stroke();
  c.restore();
  path();
  c.strokeStyle = color;
  c.lineWidth = 1;
  c.stroke();
}

export function birds(p: Pen, color: string, y0: number, count = 6, speed = 0.016, seed = 0) {
  const { c, l } = p;
  if (l.day < 0.15) return;
  c.strokeStyle = color;
  c.lineWidth = 0.8;
  c.lineCap = "round";
  const before = c.globalAlpha;
  c.globalAlpha = before * clamp(l.day * 1.4);
  const lead = ((l.t * speed + seed * 97) % (W + 180)) - 90;
  for (let i = 0; i < count; i++) {
    const x = lead - Math.ceil(i / 2) * 6;
    const y = y0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 3.5 + Math.sin(l.t * 0.002 + i) * 1.5;
    const flap = Math.sin(l.t * 0.014 + i * 1.7) * 1.8;
    c.beginPath();
    c.moveTo(x - 3, y - flap);
    c.quadraticCurveTo(x - 1.2, y - 1, x, y);
    c.quadraticCurveTo(x + 1.2, y - 1, x + 3, y - flap);
    c.stroke();
  }
  c.globalAlpha = before;
}

export function lamps(p: Pen, xs: number[], y: number, height: number) {
  const { c, g, l } = p;
  for (const x of xs) {
    R(c, "#2a2c30", x, y - height, 0.9, height);
    R(c, "#2a2c30", x - 2, y - height, 3, 1.2);
    if (l.night > 0.05) {
      glow(g, x - 0.5, y - height + 1.5, 12, "255, 200, 120", l.night * 0.55);
      dot(g, `rgba(255, 232, 180, ${l.night})`, x - 0.5, y - height + 1.4, 0.9);
    }
  }
}

export function lanes(t: number, speed: number, offset: number, span = 70) {
  return ((t * speed + offset) % (W + span)) - span / 2;
}

export function headlights(p: Pen, x: number, y: number) {
  const { g, l } = p;
  if (l.night < 0.05) return;
  const beam = g.createLinearGradient(x, 0, x + 30, 0);
  beam.addColorStop(0, `rgba(255, 238, 190, ${0.45 * l.night})`);
  beam.addColorStop(1, "rgba(255, 238, 190, 0)");
  P(g, beam, [x, y - 0.6, x + 30, y - 5, x + 30, y + 3.5]);
  dot(g, `rgba(255, 245, 215, ${l.night})`, x, y, 0.8);
}

export function taillight(p: Pen, x: number, y: number) {
  if (p.l.night < 0.05) return;
  glow(p.g, x, y, 4, "255, 50, 40", p.l.night * 0.7);
}

export function wheels(c: Ctx, xs: number[], r = 1.9) {
  for (const x of xs) {
    dot(c, "#18191b", x, 0, r);
    dot(c, "#8a8d92", x, 0, r * 0.4);
  }
}

export function taxi(p: Pen, x: number, y: number, dir: number, color = "#f6c419") {
  at(p, x, y, () => {
    const { c } = p;
    P(c, color, [0, -1, 0, -4.2, 3, -5, 6.2, -8.6, 15, -8.6, 18.4, -5, 22, -4.3, 22, -1]);
    P(c, "#34404c", [7, -5.3, 7.6, -7.9, 10.6, -7.9, 10.6, -5.3]);
    P(c, "#34404c", [11.4, -5.3, 11.4, -7.9, 14.5, -7.9, 16.8, -5.3]);
    R(c, dark(color, 0.25), 0, -2.6, 22, 0.6);
    R(c, "#f4efd8", 9.2, -10, 3.4, 1.4);
    R(c, "#2b2b2b", 0, -1.4, 22, 1);
    wheels(c, [5, 17]);
    headlights(p, 22, -3.4);
    taillight(p, 0.3, -3.4);
    if (p.l.night > 0.05) R(p.g, `rgba(255, 240, 170, ${p.l.night})`, 9.2, -10, 3.4, 1.4);
  }, dir);
}

export function car(p: Pen, x: number, y: number, dir: number, color: string) {
  at(p, x, y, () => {
    const { c } = p;
    P(c, color, [0, -1, 0, -4, 4, -4.6, 7, -7.6, 13, -7.6, 15.6, -4.6, 18, -4, 18, -1]);
    P(c, "#34404c", [7.6, -4.8, 8.2, -6.9, 12.6, -6.9, 14.4, -4.8]);
    R(c, "#2b2b2b", 0, -1.4, 18, 1);
    wheels(c, [4, 14], 1.7);
    headlights(p, 18, -3);
    taillight(p, 0.3, -3);
  }, dir);
}

export function boat(p: Pen, x: number, y: number, dir: number, hull: string, length = 32) {
  at(p, x, y, () => {
    const { c, g, l } = p;
    P(c, hull, [0, -3, length, -3, length - 3, 1, 3, 1]);
    R(c, "#33424f", 5, -7, length - 11, 4);
    R(c, "#f4f5f6", 4, -8, length - 9, 1.2);
    R(c, dark(hull, 0.35), 0, -0.4, length, 0.8);
    if (l.night > 0.05) {
      R(g, `rgba(255, 220, 150, ${l.night * 0.85})`, 5, -7, length - 11, 4);
      glow(g, length / 2, 4, 18, "255, 200, 120", l.night * 0.25);
    }
  }, dir);
}

export function water(p: Pen, y: number, top: string, bottom: string, seed: number) {
  const { c, g, l } = p;
  const gradient = c.createLinearGradient(0, y, 0, H - B);
  gradient.addColorStop(0, top);
  gradient.addColorStop(1, bottom);
  R(c, gradient, 0, y, W, H - B - y);
  for (let i = 0; i < 30; i++) {
    const yy = y + 2 + rand(seed + i) * (H - B - y - 3);
    const xx = (rand(seed + i * 3) * W + l.t * 0.004 * (1 + rand(i))) % W;
    R(c, "rgba(255, 255, 255, 0.22)", xx, yy, 3 + rand(i + 9) * 7, 0.5);
    if (l.night > 0.05) {
      const shimmer = 0.5 + 0.5 * Math.sin(l.t * 0.003 + i * 2);
      R(g, `rgba(255, 205, 130, ${l.night * 0.4 * shimmer})`, (xx * 1.7) % W, yy, 2 + rand(i) * 5, 0.7);
    }
  }
}

export function road(p: Pen, y: number, h: number, dash = "#d8b43c") {
  const { c } = p;
  R(c, "#36383d", 0, y, W, h);
  R(c, "#26282c", 0, y, W, 0.8);
  for (let x = 0; x < W; x += 14) R(c, dash, x, y + h / 2 - 0.3, 6.5, 0.7);
}

export function tree(c: Ctx, x: number, s: number, leaf: string, seed: number) {
  R(c, "#4f3d2e", x - 0.7 * s, -9 * s, 1.4 * s, 9 * s);
  for (let i = 0; i < 9; i++) {
    const a = rand(seed + i) * Math.PI * 2;
    const d = rand(seed + i + 20) * 4.5 * s;
    const r = (3 + rand(seed + i + 40) * 2.6) * s;
    dot(c, i < 4 ? dark(leaf, 0.2) : i < 7 ? leaf : light(leaf, 0.18), x + Math.cos(a) * d, -12 * s + Math.sin(a) * d * 0.7, r);
  }
}

export function palm(c: Ctx, x: number, s: number, seed: number) {
  const lean = (rand(seed) - 0.5) * 10 * s;
  c.strokeStyle = "#7d5d3e";
  c.lineWidth = 1.8 * s;
  c.beginPath();
  c.moveTo(x, 0);
  c.quadraticCurveTo(x + lean * 0.2, -16 * s, x + lean, -32 * s);
  c.stroke();
  const tx = x + lean;
  const ty = -32 * s;
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + (i - 3.5) * 0.42 + (rand(seed + i) - 0.5) * 0.2;
    const len = (11 + rand(seed + i + 9) * 4) * s;
    const ex = tx + Math.cos(a) * len;
    const ey = ty + Math.sin(a) * len * 0.55 + len * 0.45;
    c.strokeStyle = i % 2 ? "#3f7d3c" : "#5a9a48";
    c.lineWidth = 2 * s;
    c.beginPath();
    c.moveTo(tx, ty);
    c.quadraticCurveTo(tx + Math.cos(a) * len * 0.6, ty + Math.sin(a) * len * 0.6 - 3 * s, ex, ey);
    c.stroke();
  }
  dot(c, "#5c4326", tx - 1 * s, ty + 1.5 * s, 1.1 * s);
  dot(c, "#5c4326", tx + 1.2 * s, ty + 1.8 * s, 1.1 * s);
}

export function front(draw: (c: Ctx) => void): Piece {
  return { x: W / 2, h: 40, draw: (p) => draw(p.c) };
}

export type Sprite = {
  src: string;
  lit: number;
  img: HTMLImageElement | null;
  state: "idle" | "loading" | "ready";
  ratio: number;
  lights: HTMLCanvasElement | null;
  skip: [number, number, number][];
};

export function sprite(src: string, lit = 0, skip: [number, number, number][] = []): Sprite {
  return { src, lit, img: null, state: "idle", ratio: 1, lights: null, skip };
}

function lightMap(img: HTMLImageElement, lit: number, skip: [number, number, number][]) {
  const width = Math.min(900, img.naturalWidth);
  const height = Math.round((width * img.naturalHeight) / img.naturalWidth);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, width, height);
  const source = ctx.getImageData(0, 0, width, height);
  const { data } = source;
  const lum = new Float32Array(width * height);
  for (let i = 0; i < lum.length; i++) lum[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
  const sum = new Float32Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += lum[y * width + x];
      sum[(y + 1) * (width + 1) + x + 1] = sum[y * (width + 1) + x + 1] + row;
    }
  }
  const r = 4;
  const area = (2 * r + 1) ** 2;
  const mask = new Uint8Array(width * height);
  for (let y = r; y < height - r; y++) {
    for (let x = r; x < width - r; x++) {
      const i = y * width + x;
      if (data[i * 4 + 3] < 250) continue;
      if (data[i * 4 + 2] > data[i * 4] + 12) continue;
      const box = sum[(y + r + 1) * (width + 1) + x + r + 1] - sum[(y - r) * (width + 1) + x + r + 1] - sum[(y + r + 1) * (width + 1) + x - r] + sum[(y - r) * (width + 1) + x - r];
      if (box / area - lum[i] > 22 && lum[i] < 140) mask[i] = 1;
    }
  }
  const out = ctx.createImageData(width, height);
  const stack: number[] = [];
  const blob: number[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (mask[start] !== 1) continue;
    blob.length = 0;
    stack.push(start);
    mask[start] = 2;
    let x0 = width, y0 = height, x1 = 0, y1 = 0;
    while (stack.length) {
      const i = stack.pop()!;
      blob.push(i);
      const x = i % width, y = (i / width) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const n of [i - 1, i + 1, i - width, i + width]) {
        if (mask[n] === 1) {
          mask[n] = 2;
          stack.push(n);
        }
      }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (skip.some(([u0, u1, v0]) => x0 / width >= u0 && x1 / width <= u1 && y0 / height >= v0)) continue;
    if (bw < 2 || bh < 3 || bw > 9 || bh > 14 || blob.length < bw * bh * 0.5) continue;
    const floor = Math.floor(y0 / 9);
    const block = Math.floor(x0 / 28);
    if (rand(floor * 7.31 + block * 13.7) > lit) continue;
    const warm = rand(block * 3.3 + floor * 0.7);
    // Keep only the dark pixels of each window, never its bounding box.
    for (const pixel of blob) {
      const i = pixel * 4;
      out.data[i] = 255;
      out.data[i + 1] = 196 + Math.round(warm * 46);
      out.data[i + 2] = 110 + Math.round(warm * 90);
      out.data[i + 3] = 205;
    }
  }
  ctx.clearRect(0, 0, width, height);
  ctx.putImageData(out, 0, 0);
  return canvas;
}

function load(s: Sprite) {
  if (s.state !== "idle" || typeof window === "undefined") return;
  s.state = "loading";
  const img = new Image();
  img.decoding = "async";
  img.onload = () => {
    s.img = img;
    s.ratio = img.naturalHeight / img.naturalWidth;
    if (s.lit) s.lights = lightMap(img, s.lit, s.skip);
    s.state = "ready";
  };
  img.src = s.src;
}

export function paint(p: Pen, s: Sprite, x: number, bottom: number, w: number, dir = 1) {
  load(s);
  if (s.state !== "ready" || !s.img) return 0;
  const h = w * s.ratio;
  const { c, g, l } = p;
  const draw = (ctx: Ctx, image: CanvasImageSource) => {
    if (dir < 0) {
      ctx.save();
      ctx.translate(x + w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(image, 0, bottom - h, w, h);
      ctx.restore();
    } else ctx.drawImage(image, x, bottom - h, w, h);
  };
  draw(c, s.img);
  // Opaque foreground details hide light from objects behind them.
  if (l.night > 0.02) {
    g.save();
    g.globalCompositeOperation = "destination-out";
    draw(g, s.img);
    g.restore();
  }
  if (l.night > 0.02 && s.lights) {
    g.save();
    g.globalAlpha = l.night * 0.16;
    g.filter = "blur(1px)";
    draw(g, s.lights);
    g.filter = "none";
    g.globalAlpha = l.night;
    draw(g, s.lights);
    g.restore();
  }
  return h;
}

// Reveal only the landmark end of each panorama. A stepped roofline and
// trees lead into the taller buildings without slicing through a facade.
export function skyline(city: string, width: number, offset = 0): Piece {
  const image = sprite(`/assets/timezone-sky/${city}/skyline.webp`, 0.3);
  return {
    x: 210,
    h: Math.ceil(width / 3) + 4,
    draw(p) {
      for (const ctx of [p.c, p.g]) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, -12, 12, 12);
        ctx.rect(12, -22, 10, 22);
        ctx.rect(22, -34, 14, 34);
        ctx.rect(36, -160, W, 160);
        ctx.clip();
      }
      paint(p, image, -offset, 0, width);
      p.c.restore();
      p.g.restore();
      for (const [x, size] of [[-3, 0.45], [4, 0.8], [13, 0.6], [23, 0.95], [32, 0.7]]) {
        tree(p.c, x, size, "#658050", x);
        p.g.save();
        p.g.globalCompositeOperation = "destination-out";
        tree(p.g, x, size, "#658050", x);
        p.g.restore();
      }
    },
  };
}
