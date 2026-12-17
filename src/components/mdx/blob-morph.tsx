"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

type Slide = { src: string; alt: string; hue?: number; hueWidth?: number; swatch: string };
type Base = { data: Uint8ClampedArray; w: number; h: number };
type Prepared = { w: number; h: number; sdf: Float32Array; centroid: [number, number]; area: number; color: [number, number, number] };
type Move = { from: number; to: number; t: number; last: number };
type Rect = [number, number, number, number];
type Settings = typeof DEFAULTS;

const SLIDES: Slide[] = [
  { src: "/assets/blob-morph/green-hat.jpg", alt: "A person in a lime green bucket hat, seen from behind, in front of a tower block", hue: 80, hueWidth: 30, swatch: "#8cc43c" },
  { src: "/assets/blob-morph/red-apple.jpg", alt: "A shiny red apple floating on a white background", hue: 0, hueWidth: 24, swatch: "#c8312c" },
  { src: "/assets/blob-morph/lemon.jpg", alt: "A yellow lemon hanging from a leafy branch against a pink wall", hue: 52, hueWidth: 14, swatch: "#f2c81e" },
  { src: "/assets/blob-morph/blue-sneaker.jpg", alt: "A foot in a light blue running shoe and white sock on a grey background", hue: 200, hueWidth: 30, swatch: "#6fb3dc" },
  { src: "/assets/blob-morph/orange.jpg", alt: "A single orange on a white background", hue: 30, hueWidth: 16, swatch: "#f08a1c" },
];

const DEFAULTS = {
  speed: 1,
  hue: 100,
  hueWidth: 46,
  saturation: 0.25,
  smoothing: 4,
  colorMode: 0,
  green: "#2fa84f",
  paper: "#f1eee6",
  exit: 420,
  morph: 760,
  color: 160,
  enter: 460,
  squeeze: 1,
  dot: 1,
  hop: 0.12,
  swirl: 0.5,
  jelly: 0.18,
  splash: 1.4,
  wobble: 0.5,
  wobbleScale: 1.6,
  frame: 0.82,
  corner: 0,
};

const MAX_SIDE = 600;
const CONTROLS = 76;

const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uImageA;
uniform sampler2D uImageB;
uniform sampler2D uSdfA;
uniform sampler2D uSdfB;
uniform vec4 uRectA;
uniform vec4 uRectB;
uniform vec2 uScale;
uniform vec2 uCenterA;
uniform vec2 uCenterB;
uniform vec2 uCenter;
uniform vec2 uSquash;
uniform int uStage;
uniform float uExit;
uniform float uFlatA;
uniform float uBlend;
uniform float uSqueeze;
uniform float uDot;
uniform float uAngle;
uniform float uFlatB;
uniform float uEnter;
uniform float uRadius;
uniform float uWobble;
uniform float uWobbleScale;
uniform float uTime;
uniform float uDpr;
uniform vec2 uView;
uniform vec3 uGreen;
uniform vec3 uPaper;
out vec4 outColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v / 0.9375 - 0.5;
}

float sdfAt(sampler2D sdf, vec4 rect, float scale, vec2 p) {
  vec2 uv = (p - rect.xy) / rect.zw;
  vec2 c = clamp(uv, 0.0, 1.0);
  vec2 h = rect.zw * 0.5;
  vec2 q = abs(p - rect.xy - h) - h;
  float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  return max(texture(sdf, c).r * scale + length((uv - c) * rect.zw), box);
}

float roundRect(vec2 p, vec4 r, float radius) {
  vec2 h = r.zw * 0.5;
  vec2 q = abs(p - r.xy - h) - (h - radius);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

vec4 grow(vec4 frame, vec2 center, float t) {
  vec2 size = frame.zw * t;
  vec2 origin = mix(center, frame.xy + frame.zw * 0.5, t) - size * 0.5;
  return vec4(origin, size);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uView.y * uDpr - gl_FragCoord.y) / uDpr;
  float wobble = fbm(p * uWobbleScale * 0.01 + vec2(uTime * 0.25, -uTime * 0.2)) * uWobble * 40.0;
  vec3 ink = uGreen;
  float d = 1e5;
  if (uStage == 0) {
    vec4 r = grow(uRectA, uCenterA, 1.0 - uExit);
    float radius = mix(uRadius, min(r.z, r.w) * 0.5, smoothstep(0.0, 0.6, uExit));
    float rr = roundRect(p, r, radius) + wobble * smoothstep(0.0, 0.3, uExit);
    float g = sdfAt(uSdfA, uRectA, uScale.x, p);
    d = min(rr, g);
    vec3 image = texture(uImageA, clamp((p - uRectA.xy) / uRectA.zw, 0.0, 1.0)).rgb;
    ink = mix(image, uGreen, uFlatA * clamp(0.5 - g * uDpr, 0.0, 1.0));
  } else if (uStage == 1) {
    vec2 q = p - uCenter;
    float c = cos(uAngle);
    float s = sin(uAngle);
    q = vec2(c * q.x + s * q.y, -s * q.x + c * q.y) / uSquash;
    float shape = mix(sdfAt(uSdfA, uRectA, uScale.x, uCenterA + q), sdfAt(uSdfB, uRectB, uScale.y, uCenterB + q), uBlend) + uSqueeze;
    float blob = length(q) - uDot;
    d = (uDot > 0.0 ? smin(shape, blob, max(uDot, 1.0)) : shape) * min(uSquash.x, uSquash.y);
  } else {
    vec4 r = grow(uRectB, uCenterB, uEnter);
    float radius = mix(min(r.z, r.w) * 0.5, uRadius, smoothstep(0.4, 1.0, uEnter));
    float rr = roundRect(p, r, radius) + wobble * (1.0 - smoothstep(0.7, 1.0, uEnter));
    float g = sdfAt(uSdfB, uRectB, uScale.y, p);
    d = uEnter > 0.0 ? min(rr, g) : g;
    vec3 image = texture(uImageB, clamp((p - uRectB.xy) / uRectB.zw, 0.0, 1.0)).rgb;
    ink = mix(image, uGreen, uFlatB * clamp(0.5 - g * uDpr, 0.0, 1.0));
  }
  float alpha = clamp(0.5 - d * uDpr, 0.0, 1.0);
  outColor = vec4(mix(uPaper, ink, alpha), 1.0);
}`;

const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const springOut = (p: number, pull: number) => 1 + (pull + 1) * (p - 1) ** 3 + pull * (p - 1) ** 2;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const x = clamp01((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const mod = (n: number, m: number) => ((n % m) + m) % m;
const rgb = (hex: string) => {
  const n = parseInt(hex.replace("#", "").slice(0, 6), 16) || 0;
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] as const;
};

function timeline(s: Settings) {
  const morphAt = s.exit;
  const colorAt = morphAt + s.morph;
  const enterAt = colorAt + s.color * 0.6;
  return { morphAt, colorAt, enterAt, total: enterAt + s.enter };
}

function compile(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "program");
  return program;
}

function blur(source: Float32Array, w: number, h: number, radius: number) {
  if (radius < 1) return source;
  const pass = (from: Float32Array, dx: number, dy: number) => {
    const to = new Float32Array(from.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        let count = 0;
        for (let k = -radius; k <= radius; k++) {
          const sx = x + k * dx;
          const sy = y + k * dy;
          if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
          sum += from[sy * w + sx];
          count++;
        }
        to[y * w + x] = sum / count;
      }
    }
    return to;
  };
  return pass(pass(source, 1, 0), 0, 1);
}

function distance(grid: Float64Array, w: number, h: number) {
  const size = Math.max(w, h);
  const f = new Float64Array(size);
  const d = new Float64Array(size);
  const v = new Int32Array(size);
  const z = new Float64Array(size + 1);
  const line = (n: number) => {
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < n; q++) {
      let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) ** 2 + f[v[k]];
    }
  };
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    line(h);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x];
    line(w);
    for (let x = 0; x < w; x++) grid[y * w + x] = d[x];
  }
  return grid;
}

async function load(src: string): Promise<Base> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const scale = MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight);
  const w = Math.round(image.naturalWidth * scale);
  const h = Math.round(image.naturalHeight * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, w, h);
  return { data: ctx.getImageData(0, 0, w, h).data, w, h };
}

function analyze({ data, w, h }: Base, s: Settings, slide: Slide): Prepared {
  const target = slide.hue ?? s.hue;
  const width = slide.hueWidth ?? s.hueWidth;
  const raw = new Float32Array(w * h);
  for (let i = 0; i < raw.length; i++) {
    const r = data[i * 4] / 255;
    const g = data[i * 4 + 1] / 255;
    const b = data[i * 4 + 2] / 255;
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (d === 0) continue;
    const sector = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    const hue = (sector * 60 + 360) % 360;
    const gap = Math.abs(((hue - target + 540) % 360) - 180);
    raw[i] = (1 - smooth(width - Math.min(14, width * 0.5), width + Math.min(14, width * 0.5), gap))
      * smooth(s.saturation - 0.09, s.saturation + 0.09, d / max)
      * smooth(0.1, 0.24, max);
  }
  const mask = blur(raw, w, h, Math.round(s.smoothing));
  const outside = new Float64Array(w * h);
  const inside = new Float64Array(w * h);
  let total = 0;
  let cx = 0;
  let cy = 0;
  const sum = [0, 0, 0];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const on = mask[i] > 0.5;
      outside[i] = on ? 0 : 1e12;
      inside[i] = on ? 1e12 : 0;
      if (on) {
        sum[0] += data[i * 4];
        sum[1] += data[i * 4 + 1];
        sum[2] += data[i * 4 + 2];
        total++;
        cx += x + 0.5;
        cy += y + 0.5;
      }
    }
  }
  distance(outside, w, h);
  distance(inside, w, h);
  const sdf = new Float32Array(w * h);
  for (let i = 0; i < sdf.length; i++) {
    sdf[i] = total ? Math.min(Math.sqrt(outside[i]), 4000) - Math.min(Math.sqrt(inside[i]), 4000) : 4000;
  }
  const centroid: [number, number] = total ? [cx / total / w, cy / total / h] : [0.5, 0.5];
  const mean = total ? sum.map((v) => v / total / 255) : [0.18, 0.66, 0.31];
  const grey = (mean[0] + mean[1] + mean[2]) / 3;
  const color = mean.map((v) => clamp01(grey + (v - grey) * 1.35)) as [number, number, number];
  return { w, h, sdf, centroid, area: total / (w * h), color };
}

function createCarousel(host: HTMLElement, s: Settings, reserve: number, motion: number, onIndex: (index: number) => void, onFail: () => void) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", display: "block", opacity: "0", transition: "opacity 0.4s" });
  host.prepend(canvas);
  const context = canvas.getContext("webgl2", { antialias: false });
  if (!context) {
    canvas.remove();
    queueMicrotask(onFail);
    return { go() {}, resize() {}, refresh() {}, rebuild() {}, dispose() {} };
  }
  const gl = context;
  const linearFloat = gl.getExtension("OES_texture_float_linear") !== null;
  const program = compile(gl);
  const u = (name: string) => gl.getUniformLocation(program, name);
  const empty = gl.createVertexArray();
  const images = SLIDES.map(() => gl.createTexture()!);
  const fields = SLIDES.map(() => gl.createTexture()!);

  let bases: Base[] = [];
  let data: Prepared[] = [];
  let view = { w: 0, h: 0, dpr: 1 };
  let pos = 0;
  let move: Move | null = null;
  let queued = 0;
  let raf = 0;
  let alive = true;
  const born = performance.now();

  const schedule = () => {
    if (!raf && alive) raf = requestAnimationFrame(render);
  };

  const frameOf = (index: number): Rect => {
    const item = data[index];
    const boxW = view.w * s.frame;
    const boxH = (view.h - reserve) * s.frame;
    const scale = Math.min(boxW / item.w, boxH / item.h);
    const w = item.w * scale;
    const h = item.h * scale;
    return [(view.w - w) / 2, (view.h - reserve - h) / 2, w, h];
  };

  function texture(target: WebGLTexture, unit: number, upload: () => void, linear: boolean) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, target);
    upload();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linear ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  function uploadFields() {
    data.forEach((item, index) => {
      texture(fields[index], 0, () => {
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, item.w, item.h, 0, gl.RED, gl.FLOAT, item.sdf);
      }, linearFloat);
    });
  }

  function render(now: number) {
    raf = 0;
    if (!alive || !data.length || !view.w) return;
    if (move) {
      move.t += (now - move.last) * s.speed;
      move.last = now;
      if (move.t >= timeline(s).total) {
        pos = move.to;
        move = null;
        if (queued) {
          const next = queued;
          queued = 0;
          go(next);
        }
      }
    }
    const current = move;
    const t = current ? current.t : 0;
    const line = timeline(s);
    const a = current ? mod(current.from, SLIDES.length) : mod(pos, SLIDES.length);
    const b = current ? mod(current.to, SLIDES.length) : a;
    const ra = frameOf(a);
    const rb = frameOf(b);
    const ca: [number, number] = [ra[0] + data[a].centroid[0] * ra[2], ra[1] + data[a].centroid[1] * ra[3]];
    const cb: [number, number] = [rb[0] + data[b].centroid[0] * rb[2], rb[1] + data[b].centroid[1] * rb[3]];

    let stage = 2;
    let exit = 0;
    let flatA = 0;
    let blend = 0;
    let squeeze = 0;
    let dot = 0;
    let angle = 0;
    let squash: [number, number] = [1, 1];
    let center = ca;
    let flatB = 0;
    let enter = 1;
    if (current && t < line.morphAt) {
      stage = 0;
      const p = clamp01(t / s.exit);
      exit = p * p * (3 - 2 * p);
      flatA = clamp01((t - s.exit * 0.55) / (s.exit * 0.45));
    } else if (current && t < line.colorAt) {
      stage = 1;
      const m = clamp01((t - line.morphAt) / s.morph);
      const bump = Math.sin(m * Math.PI);
      const pinch = smooth(0, 0.38, m) * (1 - smooth(0.62, 1, m));
      const travel = ease(clamp01((m - 0.28) / 0.44));
      const size = Math.max(Math.sqrt(data[a].area * ra[2] * ra[3]), Math.sqrt(data[b].area * rb[2] * rb[3]));
      blend = smooth(0.44, 0.56, m);
      squeeze = s.squeeze * pinch * size * 0.6;
      dot = s.dot * Math.min(view.w, view.h) * 0.018 * smooth(0, 0.2, m) * (1 - smooth(0.8, 1, m));
      angle = s.swirl * bump * Math.sign(current.to - current.from);
      const jiggle = s.jelly * Math.sin(m * Math.PI * 3) * bump;
      squash = [1 + jiggle, 1 / (1 + jiggle)];
      center = [ca[0] + (cb[0] - ca[0]) * travel, ca[1] + (cb[1] - ca[1]) * travel - Math.sin(travel * Math.PI) * s.hop * view.h];
    } else if (current) {
      flatB = 1 - clamp01((t - line.colorAt) / s.color);
      const p = clamp01((t - line.enterAt) / s.enter);
      enter = p > 0 ? springOut(p, s.splash) : 0;
    }

    const flat = rgb(s.green);
    const tint = stage === 0 ? 0 : stage === 2 ? 1 : smooth(0.3, 0.7, current ? clamp01((t - line.morphAt) / s.morph) : 1);
    const [gr, gg, gb] = s.colorMode === 1 ? flat : data[a].color.map((v, k) => v + (data[b].color[k] - v) * tint);
    const [pr, pg, pb] = rgb(s.paper);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    gl.bindVertexArray(empty);
    const units: [string, WebGLTexture][] = [["uImageA", images[a]], ["uImageB", images[b]], ["uSdfA", fields[a]], ["uSdfB", fields[b]]];
    units.forEach(([name, tex], unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(u(name), unit);
    });
    gl.uniform4f(u("uRectA"), ...ra);
    gl.uniform4f(u("uRectB"), ...rb);
    gl.uniform2f(u("uScale"), ra[2] / data[a].w, rb[2] / data[b].w);
    gl.uniform2f(u("uCenterA"), ...ca);
    gl.uniform2f(u("uCenterB"), ...cb);
    gl.uniform2f(u("uCenter"), ...center);
    gl.uniform2f(u("uSquash"), ...squash);
    gl.uniform1i(u("uStage"), stage);
    gl.uniform1f(u("uExit"), exit);
    gl.uniform1f(u("uFlatA"), flatA);
    gl.uniform1f(u("uBlend"), blend);
    gl.uniform1f(u("uSqueeze"), squeeze);
    gl.uniform1f(u("uDot"), dot);
    gl.uniform1f(u("uAngle"), angle);
    gl.uniform1f(u("uFlatB"), flatB);
    gl.uniform1f(u("uEnter"), enter);
    gl.uniform1f(u("uRadius"), Math.min(rb[2], rb[3]) * s.corner);
    gl.uniform1f(u("uWobble"), s.wobble);
    gl.uniform1f(u("uWobbleScale"), s.wobbleScale);
    gl.uniform1f(u("uTime"), (now - born) / 1000);
    gl.uniform1f(u("uDpr"), view.dpr);
    gl.uniform2f(u("uView"), view.w, view.h);
    gl.uniform3f(u("uGreen"), gr, gg, gb);
    gl.uniform3f(u("uPaper"), pr, pg, pb);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (current) schedule();
  }

  function go(dir: number) {
    if (!data.length) return;
    if (move) {
      queued = dir;
      return;
    }
    if (!motion) {
      pos += dir;
      onIndex(mod(pos, SLIDES.length));
      schedule();
      return;
    }
    move = { from: pos, to: pos + dir, t: 0, last: performance.now() };
    onIndex(mod(move.to, SLIDES.length));
    schedule();
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    view = { w: box.width, h: box.height, dpr };
    canvas.width = Math.max(1, Math.round(box.width * dpr));
    canvas.height = Math.max(1, Math.round(box.height * dpr));
    if (!raf) render(performance.now());
  }

  function rebuild() {
    if (!bases.length) return;
    data = bases.map((base, index) => analyze(base, s, SLIDES[index]));
    uploadFields();
    schedule();
  }

  Promise.all(SLIDES.map((slide) => load(slide.src))).then((list) => {
    if (!alive) return;
    bases = list;
    list.forEach((base, index) => {
      texture(images[index], 0, () => {
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, base.w, base.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, base.data);
      }, true);
    });
    data = list.map((base, index) => analyze(base, s, SLIDES[index]));
    uploadFields();
    canvas.style.opacity = "1";
    schedule();
  }).catch(onFail);

  return {
    go,
    resize,
    rebuild,
    refresh: schedule,
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}

export function BlobMorph({ thumbnail = false }: { thumbnail?: boolean }) {
  const stage = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  const engine = useRef<ReturnType<typeof createCarousel> | null>(null);
  const settings = useRef<Settings>({ ...DEFAULTS });
  const press = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState(0);
  const [plain, setPlain] = useState(false);

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1;
    let carousel: ReturnType<typeof createCarousel>;
    try {
      carousel = createCarousel(stage.current!, settings.current, thumbnail ? 0 : CONTROLS, motion, setIndex, () => setPlain(true));
    } catch {
      queueMicrotask(() => setPlain(true));
      return;
    }
    engine.current = carousel;
    const observer = new ResizeObserver(() => carousel.resize());
    observer.observe(stage.current!);
    const timer = thumbnail && motion ? window.setInterval(() => carousel.go(1), 3200) : 0;
    return () => {
      observer.disconnect();
      window.clearInterval(timer);
      carousel.dispose();
      engine.current = null;
    };
  }, [thumbnail]);

  useEffect(() => {
    if (thumbnail) return;
    let dispose = () => {};
    let cancelled = false;
    import("tweakpane").then(({ Pane }) => {
      if (cancelled || !paneRef.current) return;
      const s = settings.current;
      const pane = new Pane({ container: paneRef.current, title: "Blob morph", expanded: window.innerWidth >= 640 });
      let rebuildTimer = 0;
      const rebuild = () => {
        window.clearTimeout(rebuildTimer);
        rebuildTimer = window.setTimeout(() => engine.current?.rebuild(), 160);
      };

      const play = pane.addFolder({ title: "Playback" });
      play.addBinding(s, "speed", { label: "Speed", min: 0.05, max: 3, step: 0.05 });
      play.addButton({ title: "← Previous" }).on("click", () => engine.current?.go(-1));
      play.addButton({ title: "Next →" }).on("click", () => engine.current?.go(1));

      const shape = pane.addFolder({ title: "Green shape", expanded: false });
      shape.addBinding(s, "saturation", { label: "Min saturation", min: 0.05, max: 0.8, step: 0.01 }).on("change", rebuild);
      shape.addBinding(s, "smoothing", { label: "Smoothing", min: 0, max: 12, step: 1 }).on("change", rebuild);
      shape.addBinding(s, "colorMode", { label: "Shape colour", options: { "Per photo": 0, "Single colour": 1 } });
      shape.addBinding(s, "green", { label: "Single colour" });
      shape.addBinding(s, "paper", { label: "Paper" });

      const timing = pane.addFolder({ title: "Timing", expanded: false });
      timing.addBinding(s, "exit", { label: "Collapse", min: 100, max: 1500, step: 10 });
      timing.addBinding(s, "morph", { label: "Morph", min: 200, max: 2500, step: 10 });
      timing.addBinding(s, "color", { label: "Colour in", min: 0, max: 800, step: 10 });
      timing.addBinding(s, "enter", { label: "Expand", min: 100, max: 1500, step: 10 });

      const playful = pane.addFolder({ title: "Playful" });
      playful.addBinding(s, "squeeze", { label: "Squeeze", min: 0, max: 2, step: 0.05 });
      playful.addBinding(s, "dot", { label: "Dot size", min: 0, max: 4, step: 0.05 });
      playful.addBinding(s, "hop", { label: "Hop", min: 0, max: 0.5, step: 0.01 });
      playful.addBinding(s, "swirl", { label: "Swirl", min: -3, max: 3, step: 0.05 });
      playful.addBinding(s, "jelly", { label: "Jelly", min: 0, max: 0.6, step: 0.01 });
      playful.addBinding(s, "splash", { label: "Overshoot", min: 0, max: 4, step: 0.1 });
      playful.addBinding(s, "wobble", { label: "Ragged edge", min: 0, max: 2, step: 0.05 });
      playful.addBinding(s, "wobbleScale", { label: "Edge detail", min: 0.2, max: 6, step: 0.1 });

      const frame = pane.addFolder({ title: "Frame", expanded: false });
      frame.addBinding(s, "frame", { label: "Size", min: 0.3, max: 1, step: 0.01 });
      frame.addBinding(s, "corner", { label: "Corner", min: 0, max: 0.5, step: 0.005 });

      pane.addButton({ title: "Copy settings" }).on("click", () => navigator.clipboard?.writeText(JSON.stringify(s, null, 2)));
      pane.addButton({ title: "Reset" }).on("click", () => {
        Object.assign(s, DEFAULTS);
        pane.refresh();
        engine.current?.rebuild();
      });
      pane.on("change", () => engine.current?.refresh());

      dispose = () => {
        window.clearTimeout(rebuildTimer);
        pane.dispose();
      };
    });
    return () => {
      cancelled = true;
      dispose();
    };
  }, [thumbnail]);

  function step(dir: number) {
    engine.current?.go(dir);
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    press.current = { x: e.clientX, y: e.clientY };
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const start = press.current;
    press.current = null;
    if (!start || thumbnail) return;
    const dx = e.clientX - start.x;
    if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(e.clientY - start.y)) {
      step(dx < 0 ? 1 : -1);
      return;
    }
    const box = e.currentTarget.getBoundingClientRect();
    step(e.clientX - box.left < box.width / 2 ? -1 : 1);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
    else return;
    e.preventDefault();
  }


  return (
    <div
      className={thumbnail ? undefined : "craft-fill"}
      style={{ position: "relative", width: "100%", background: DEFAULTS.paper, color: "#1c1b18", ...(thumbnail ? { aspectRatio: "4 / 3" } : { minHeight: 560 }) }}
    >
      <style>{`
        .blob-morph:focus-visible { outline: 2px solid currentColor; outline-offset: -6px; }
        .blob-morph-bar { position: absolute; left: 50%; bottom: 22px; transform: translateX(-50%); display: flex; align-items: center; gap: 4px; padding: 5px; border-radius: 999px; background: #1c1b18; box-shadow: 0 1px 0 rgb(255 255 255 / 0.08) inset, 0 12px 32px -10px rgb(28 27 24 / 0.5), 0 2px 6px rgb(28 27 24 / 0.18); }
        .blob-morph-arrow { display: grid; place-items: center; width: 42px; height: 42px; border: 0; border-radius: 999px; background: rgb(255 255 255 / 0.08); color: #f1eee6; cursor: pointer; transition: background 160ms ease, transform 160ms cubic-bezier(0.3, 1.6, 0.5, 1); }
        .blob-morph-arrow:hover { background: rgb(255 255 255 / 0.16); }
        .blob-morph-arrow:active { transform: scale(0.88); }
        .blob-morph-arrow:focus-visible, .blob-morph-dot:focus-visible { outline: 2px solid #f1eee6; outline-offset: 2px; }
        .blob-morph-dots { display: flex; align-items: center; gap: 6px; padding: 0 12px; }
        .blob-morph-dot { width: 8px; height: 8px; padding: 0; border: 0; border-radius: 999px; cursor: pointer; opacity: 0.4; transition: width 420ms cubic-bezier(0.3, 1.5, 0.5, 1), opacity 200ms ease; }
        .blob-morph-dot:hover { opacity: 0.75; }
        .blob-morph-dot[aria-current="true"] { width: 26px; opacity: 1; }
        @media (prefers-reduced-motion: reduce) { .blob-morph-arrow, .blob-morph-dot { transition: none; } }
      `}</style>
      <div
        ref={stage}
        className="blob-morph"
        role="region"
        aria-roledescription="carousel"
        aria-label="Colourful photos"
        tabIndex={thumbnail ? -1 : 0}
        onKeyDown={thumbnail ? undefined : onKeyDown}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (press.current = null)}
        style={{ position: "absolute", inset: 0, touchAction: "pan-y", userSelect: "none", cursor: thumbnail ? "default" : "pointer" }}
      >
        {plain && (
          <img
            src={SLIDES[index].src}
            alt=""
            draggable={false}
            style={{
              position: "absolute", left: "50%", top: thumbnail ? "50%" : `calc(50% - ${CONTROLS / 2}px)`, transform: "translate(-50%, -50%)",
              maxWidth: "82%", maxHeight: `calc(82% - ${thumbnail ? 0 : CONTROLS}px)`,
            }}
          />
        )}
      </div>
      <p className="sr-only" aria-live="polite">{`Photo ${index + 1} of ${SLIDES.length}: ${SLIDES[index].alt}`}</p>
      {!thumbnail && (
        <>
          <div
            ref={paneRef}
            data-og-hide
            className="absolute top-3 right-3 z-10 w-64"
            style={{ maxHeight: "calc(100% - 24px)", overflowY: "auto" }}
          />
          <div className="blob-morph-bar">
            <button type="button" className="blob-morph-arrow" aria-label="Previous photo" onClick={() => step(-1)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
            </button>
            <div className="blob-morph-dots">
              {SLIDES.map((slide, n) => (
                <button
                  key={slide.src}
                  type="button"
                  className="blob-morph-dot"
                  aria-label={`Photo ${n + 1}`}
                  aria-current={n === index}
                  onClick={() => n !== index && step(n - index)}
                  style={{ background: slide.swatch }}
                />
              ))}
            </div>
            <button type="button" className="blob-morph-arrow" aria-label="Next photo" onClick={() => step(1)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
