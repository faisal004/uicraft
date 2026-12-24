"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

type Slide = { src: string; alt: string; swatch: string };
type Base = Uint8ClampedArray;
type Prepared = { pixels: Uint8Array; centroid: [number, number]; area: number; samples: Float32Array };
type Move = { from: number; to: number; t: number; last: number };
type Rect = { x: number; y: number; w: number; h: number };
type Geometry = { w: number; h: number; gap: number; cy: number; radius: number };
type Settings = typeof DEFAULTS;

const SLIDES: Slide[] = [
  { src: "/assets/green-carousel/balloons.jpg", alt: "Green heart-shaped balloons floating on a white background", swatch: "#4f9a3e" },
  { src: "/assets/green-carousel/matcha.jpg", alt: "A heap of bright green matcha powder on white", swatch: "#9cc43a" },
  { src: "/assets/green-carousel/lime.jpg", alt: "A single lime against an orange background", swatch: "#6dbb2f" },
  { src: "/assets/green-carousel/pea-soup.jpg", alt: "A bowl of green pea soup with scattered peas and leaves", swatch: "#3f7f2a" },
];

const DEFAULTS = {
  speed: 1,
  hue: 100,
  hueWidth: 46,
  saturation: 0.25,
  gather: 440,
  spread: 220,
  travel: 640,
  land: 440,
  reveal: 600,
  count: 3000,
  blobSize: 0.1,
  kernel: 1.8,
  threshold: 1.3,
  minRadius: 5,
  shine: 0.4,
  wobble: 0.08,
  stretch: 0.7,
  swirl: 1.6,
  hop: 0.22,
  crouch: 0.3,
  jelly: 0.32,
  splash: 1.9,
  cardBounce: 0.07,
  revealStyle: 1,
  noiseScale: 6,
  noiseAmount: 0.45,
  edge: 0.02,
  rim: 0.6,
  dotSize: 10,
  dotJitter: 0.5,
  cardWidth: 0.58,
  gap: 0.07,
  corner: 0.045,
  dim: 0.14,
};

const TEX_W = 480;
const TEX_H = 600;
const CELL = 4;
const MAX_COUNT = 8000;
const STRIDE = 7;
const CONTROLS = 76;
const DRAIN_AT = 160;
const JITTER = 80;
const FADE = 90;
const SETTLE = 160;

const QUAD_VS = `#version 300 es
uniform vec4 uRect;
uniform vec2 uView;
out vec2 vUv;
void main() {
  vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vUv = q;
  vec2 p = uRect.xy + q * uRect.zw;
  gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
}`;

const SLIDE_FS = `#version 300 es
precision highp float;
uniform sampler2D uImage;
uniform vec4 uRect;
uniform vec4 uGreen;
uniform vec3 uTiming;
uniform float uReveal;
uniform float uRadius;
uniform float uDim;
uniform int uStyle;
uniform vec4 uNoise;
uniform vec2 uDots;
uniform float uTime;
in vec2 vUv;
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
  return v / 0.9375;
}

float nearAt(vec2 uv, float mask) {
  return clamp(max(mask, max(textureLod(uImage, uv, 3.0).a * 1.6, textureLod(uImage, uv, 5.0).a * 2.4)), 0.0, 1.0);
}

void main() {
  vec4 tex = texture(uImage, vUv);
  float mask = tex.a;
  float tone = dot(tex.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 dim = mix(vec3(0.07), vec3(tone), uDim);
  float reach = min(1.0, length((vUv - uGreen.xy) * vec2(1.0, 1.25)) / 1.1);
  float green = clamp((uGreen.z - reach * uTiming.x - uTiming.y) / uTiming.z, 0.0, 1.0);
  green = mix(green, 1.0 - green, uGreen.w);
  float near = nearAt(vUv, mask);
  float rest = 0.0;
  float rim = 0.0;
  if (uStyle == 0) {
    rest = clamp((uReveal * 1.7 - (1.0 - near)) / 0.7, 0.0, 1.0);
  } else if (uStyle == 1) {
    float n = fbm(vUv * vec2(1.0, 1.25) * uNoise.x + vec2(uTime * 0.15, -uTime * 0.1));
    float v = (1.0 - near) * (1.0 - uNoise.y) + n * uNoise.y;
    float s = max(uNoise.z, fwidth(v));
    float x = uReveal * (1.0 + 2.0 * s + 0.08) - s;
    rest = smoothstep(v - s, v + s, x);
    rim = (1.0 - smoothstep(0.0, 0.05, abs(x - v - 0.04))) * (1.0 - rest) * step(0.001, uReveal) * step(uReveal, 0.999);
  } else {
    vec2 px = vUv * uRect.zw;
    vec2 cell = floor(px / uDots.x);
    vec2 local = fract(px / uDots.x) - 0.5;
    vec2 center = (cell + 0.5) * uDots.x / uRect.zw;
    float v = (1.0 - nearAt(center, textureLod(uImage, center, 0.0).a)) * (1.0 - uDots.y) + hash(cell) * uDots.y;
    float c = clamp((uReveal * 1.3 - v) / 0.3, 0.0, 1.0);
    float aa = 1.5 / uDots.x;
    float r = c * (0.73 + aa);
    rest = c > 0.0 ? 1.0 - smoothstep(r - aa, r + aa, length(local)) : 0.0;
  }
  vec3 color = mix(dim, tex.rgb, max(mask * green, rest));
  color = mix(color, tex.rgb * 1.15 + 0.08, rim * uNoise.w);
  vec2 half_ = uRect.zw * 0.5;
  vec2 d = abs(vUv * uRect.zw - half_) - (half_ - uRadius);
  float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - uRadius;
  float alpha = clamp(0.5 - sd, 0.0, 1.0);
  outColor = vec4(color * alpha, alpha);
}`;

const POINT_VS = `#version 300 es
in vec2 aPos;
in float aRadius;
in vec3 aColor;
in float aWeight;
uniform vec2 uView;
uniform float uScale;
out vec3 vColor;
out float vWeight;
void main() {
  gl_Position = vec4(aPos.x / uView.x * 2.0 - 1.0, 1.0 - aPos.y / uView.y * 2.0, 0.0, 1.0);
  gl_PointSize = aRadius * 2.0 * uScale;
  vColor = aColor;
  vWeight = aWeight;
}`;

const POINT_FS = `#version 300 es
precision highp float;
uniform float uGain;
in vec3 vColor;
in float vWeight;
out vec4 outColor;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float d2 = dot(c, c);
  if (d2 > 1.0) discard;
  float w = exp(-3.0 * d2) * vWeight * uGain;
  outColor = vec4(vColor * w, w);
}`;

const FULL_VS = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const BLOB_FS = `#version 300 es
precision highp float;
uniform sampler2D uField;
uniform vec2 uSize;
uniform float uThreshold;
uniform float uShine;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec4 f = textureLod(uField, uv, 0.0);
  float w = f.a;
  float e = max(fwidth(w), 1e-4);
  float alpha = smoothstep(uThreshold - e, uThreshold + e, w);
  vec3 color = f.rgb / max(w, 1e-4);
  vec2 px = 3.0 / uSize;
  float wx = textureLod(uField, uv + vec2(px.x, 0.0), 0.0).a - textureLod(uField, uv - vec2(px.x, 0.0), 0.0).a;
  float wy = textureLod(uField, uv + vec2(0.0, px.y), 0.0).a - textureLod(uField, uv - vec2(0.0, px.y), 0.0).a;
  vec3 n = normalize(vec3(-wx, -wy, uThreshold * 0.6));
  float light = max(dot(n, normalize(vec3(-0.35, 0.45, 0.82))), 0.0);
  color = color * (0.78 + 0.22 * n.z) + pow(light, 28.0) * uShine;
  outColor = vec4(color * alpha, alpha);
}`;

const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const springOut = (p: number, pull: number) => 1 + (pull + 1) * (p - 1) ** 3 + pull * (p - 1) ** 2;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const x = clamp01((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const mod = (n: number, m: number) => ((n % m) + m) % m;
const reach = (u: number, v: number, o: [number, number]) => Math.min(1, Math.hypot(u - o[0], (v - o[1]) * 1.25) / 1.1);

function timeline(s: Settings) {
  const travelAt = DRAIN_AT + s.gather * 0.6;
  const splitAt = Math.max(travelAt + s.travel + 40, DRAIN_AT + s.spread + JITTER + s.gather * 0.9);
  const revealAt = splitAt + s.spread + JITTER / 2 + s.land * 0.7;
  return {
    travelAt,
    cameraAt: travelAt + 40,
    camera: Math.max(120, s.travel - 20),
    splitAt,
    revealAt,
    total: revealAt + s.reveal,
  };
}

function compile(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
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

function blur(source: Float32Array, radius: number) {
  const pass = (from: Float32Array, dx: number, dy: number) => {
    const to = new Float32Array(from.length);
    for (let y = 0; y < TEX_H; y++) {
      for (let x = 0; x < TEX_W; x++) {
        let sum = 0;
        let count = 0;
        for (let k = -radius; k <= radius; k++) {
          const sx = x + k * dx;
          const sy = y + k * dy;
          if (sx < 0 || sy < 0 || sx >= TEX_W || sy >= TEX_H) continue;
          sum += from[sy * TEX_W + sx];
          count++;
        }
        to[y * TEX_W + x] = sum / count;
      }
    }
    return to;
  };
  return pass(pass(source, 1, 0), 0, 1);
}

async function load(src: string): Promise<Base> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const scale = Math.max(TEX_W / image.naturalWidth, TEX_H / image.naturalHeight);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  ctx.drawImage(image, (TEX_W - w) / 2, (TEX_H - h) / 2, w, h);
  return ctx.getImageData(0, 0, TEX_W, TEX_H).data;
}

function analyze(base: Base, s: Settings): Prepared {
  const pixels = new Uint8Array(base);
  const raw = new Float32Array(TEX_W * TEX_H);
  for (let i = 0; i < raw.length; i++) {
    const r = pixels[i * 4] / 255;
    const g = pixels[i * 4 + 1] / 255;
    const b = pixels[i * 4 + 2] / 255;
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (d === 0) continue;
    const sector = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    const hue = (sector * 60 + 360) % 360;
    const gap = Math.abs(((hue - s.hue + 540) % 360) - 180);
    raw[i] = (1 - smooth(s.hueWidth - 14, s.hueWidth + 14, gap))
      * smooth(s.saturation - 0.09, s.saturation + 0.09, d / max)
      * smooth(0.1, 0.24, max);
  }
  const mask = blur(raw, 2);

  let total = 0;
  let cx = 0;
  let cy = 0;
  const cols = TEX_W / CELL;
  const rows = TEX_H / CELL;
  const cells = new Float64Array(cols * rows);
  for (let y = 0; y < TEX_H; y++) {
    for (let x = 0; x < TEX_W; x++) {
      const m = mask[y * TEX_W + x];
      pixels[(y * TEX_W + x) * 4 + 3] = Math.round(m * 255);
      total += m;
      cx += m * (x + 0.5) / TEX_W;
      cy += m * (y + 0.5) / TEX_H;
      cells[Math.floor(y / CELL) * cols + Math.floor(x / CELL)] += m;
    }
  }
  for (let c = 1; c < cells.length; c++) cells[c] += cells[c - 1];
  const run = cells[cells.length - 1] || 1;

  const samples = new Float32Array(MAX_COUNT * 5);
  for (let i = 0; i < MAX_COUNT; i++) {
    const target = ((i + Math.random()) / MAX_COUNT) * run;
    let lo = 0;
    let hi = cells.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cells[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const u = ((lo % cols) + Math.random()) * CELL / TEX_W;
    const v = (Math.floor(lo / cols) + Math.random()) * CELL / TEX_H;
    const at = (Math.min(TEX_H - 1, Math.floor(v * TEX_H)) * TEX_W + Math.min(TEX_W - 1, Math.floor(u * TEX_W))) * 4;
    samples.set([u, v, pixels[at] / 255, pixels[at + 1] / 255, pixels[at + 2] / 255], i * 5);
  }
  for (let i = MAX_COUNT - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    for (let k = 0; k < 5; k++) {
      const swap = samples[i * 5 + k];
      samples[i * 5 + k] = samples[j * 5 + k];
      samples[j * 5 + k] = swap;
    }
  }

  const centroid: [number, number] = total > 0 ? [cx / total, cy / total] : [0.5, 0.5];
  return { pixels, centroid, area: Math.max(total / (TEX_W * TEX_H), 0.002), samples };
}

function createCarousel(host: HTMLElement, s: Settings, reserve: number, motion: number, onIndex: (index: number) => void, onFail: () => void) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", display: "block", opacity: "0", transition: "opacity 0.4s" });
  host.prepend(canvas);
  const context = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: true });
  if (!context) {
    canvas.remove();
    queueMicrotask(onFail);
    return { go() {}, resize() {}, refresh() {}, rebuild() {}, side() { return 0; }, dispose() {} };
  }
  const gl = context;
  const floatField = gl.getExtension("EXT_color_buffer_float") !== null;
  const gain = floatField ? 1 : 0.22;
  const slideProgram = compile(gl, QUAD_VS, SLIDE_FS);
  const pointProgram = compile(gl, POINT_VS, POINT_FS);
  const blobProgram = compile(gl, FULL_VS, BLOB_FS);
  const su = (name: string) => gl.getUniformLocation(slideProgram, name);
  const pu = (name: string) => gl.getUniformLocation(pointProgram, name);
  const bu = (name: string) => gl.getUniformLocation(blobProgram, name);

  const empty = gl.createVertexArray();
  const points = gl.createVertexArray();
  const buffer = gl.createBuffer();
  const vertices = new Float32Array(MAX_COUNT * STRIDE);
  gl.bindVertexArray(points);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW);
  for (const [name, size, offset] of [["aPos", 2, 0], ["aRadius", 1, 2], ["aColor", 3, 3], ["aWeight", 1, 6]] as const) {
    const at = gl.getAttribLocation(pointProgram, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
  }
  gl.bindVertexArray(null);

  const field = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  const disc = new Float32Array(MAX_COUNT * 4);
  for (let i = 0; i < MAX_COUNT; i++) {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random());
    disc.set([Math.cos(angle) * r, Math.sin(angle) * r, Math.random(), Math.random()], i * 4);
  }

  let bases: Base[] = [];
  let data: Prepared[] = [];
  const textures: WebGLTexture[] = SLIDES.map(() => gl.createTexture()!);
  let view = { w: 0, h: 0 };
  let fieldW = 1;
  let fieldH = 1;
  let pos = 0;
  let move: Move | null = null;
  let queued = 0;
  let raf = 0;
  let alive = true;
  const born = performance.now();

  const geometry = (): Geometry => {
    const w = Math.max(80, Math.min(view.w * s.cardWidth, (view.h - reserve - 32) * 0.8));
    return { w, h: w * 1.25, gap: w * s.gap, cy: (view.h - reserve) / 2, radius: w * s.corner };
  };
  const bounce = (k: number, t: number) => {
    if (!move) return 1;
    const line = timeline(s);
    const since = k === move.to ? t - line.travelAt - s.travel : k === move.from ? t - line.travelAt : -1;
    if (since <= 0) return 1;
    const size = k === move.to ? -s.cardBounce : s.cardBounce * 0.6;
    return 1 + size * Math.exp(-since / 240) * Math.sin(since * 0.024);
  };
  const rect = (g: Geometry, k: number, camera: number, t = 0): Rect => {
    const scale = bounce(k, t);
    const w = g.w * scale;
    const h = g.h * scale;
    return { x: view.w / 2 + (k - camera) * (g.w + g.gap) - w / 2, y: g.cy - h / 2, w, h };
  };
  const schedule = () => {
    if (!raf && alive) raf = requestAnimationFrame(render);
  };

  function upload() {
    data.forEach((item, index) => {
      gl.bindTexture(gl.TEXTURE_2D, textures[index]);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, TEX_W, TEX_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, item.pixels);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.generateMipmap(gl.TEXTURE_2D);
    });
  }

  function drawBlob(t: number, camera: number, g: Geometry, current: Move) {
    const line = timeline(s);
    const count = Math.min(MAX_COUNT, Math.max(100, Math.round(s.count)));
    const a = data[mod(current.from, SLIDES.length)];
    const b = data[mod(current.to, SLIDES.length)];
    const ra = rect(g, current.from, camera, t);
    const rb = rect(g, current.to, camera, t);
    const ax = ra.x + a.centroid[0] * ra.w;
    const ay = ra.y + a.centroid[1] * ra.h;
    const bx = rb.x + b.centroid[0] * rb.w;
    const by = rb.y + b.centroid[1] * rb.h;
    const blobAt = (time: number) => {
      const u = ease(clamp01((time - line.travelAt) / s.travel));
      return [ax + (bx - ax) * u, ay + (by - ay) * u - Math.sin(u * Math.PI) * g.h * s.hop];
    };
    const [hx, hy] = blobAt(t);
    const [nx, ny] = blobAt(t + 16);
    let vx = nx - hx;
    let vy = ny - hy;
    const speed = Math.hypot(vx, vy);
    const stretch = 1 + Math.min(speed * 0.04, s.stretch);
    if (speed > 0) {
      vx /= speed;
      vy /= speed;
    } else {
      vx = 1;
      vy = 0;
    }
    const blobRadius = g.w * s.blobSize;
    const crouch = Math.exp(-(((t - line.travelAt + 40) / 90) ** 2));
    const landed = t - line.travelAt - s.travel;
    const jelly = landed > 0 ? s.jelly * Math.exp(-landed / 180) * Math.cos(landed * 0.028) : 0;
    const squashX = (1 + s.crouch * 0.93 * crouch) * (1 + jelly);
    const squashY = (1 - s.crouch * crouch) * (1 - jelly);
    const sink = crouch * blobRadius * s.crouch;
    const spin = Math.sign(current.to - current.from) * s.swirl;
    const sa = Math.sqrt((a.area * ra.w * ra.h) / count);
    const sb = Math.sqrt((b.area * rb.w * rb.h) / count);
    const sBlob = Math.sqrt((Math.PI * blobRadius * blobRadius) / count);

    for (let i = 0; i < count; i++) {
      const o = i * 5;
      const d = i * 4;
      const fu = a.samples[o];
      const fv = a.samples[o + 1];
      const tu = b.samples[o];
      const tv = b.samples[o + 1];
      const depart = DRAIN_AT + reach(fu, fv, a.centroid) * s.spread + disc[d + 2] * JITTER;
      const leave = line.splitAt + reach(tu, tv, b.centroid) * s.spread + disc[d + 3] * JITTER;
      const p = ease(clamp01((t - depart) / s.gather));
      const landing = clamp01((t - leave) / s.land);
      const q = springOut(landing, s.splash);
      const qs = ease(landing);
      const ox = disc[d];
      const oy = disc[d + 1];
      const wobble = blobRadius * (1 + s.wobble * Math.sin(Math.atan2(oy, ox) * 3 + t * 0.006));
      const along = (ox * vx + oy * vy) * stretch;
      const across = (oy * vx - ox * vy) / Math.sqrt(stretch);
      const cx = hx + (along * vx - across * vy) * wobble * squashX;
      const cy = hy + sink + (along * vy + across * vx) * wobble * squashY;
      const rx = ra.x + fu * ra.w - cx;
      const ry = ra.y + fv * ra.h - cy;
      const turn = p * spin;
      const gx = cx + (rx * Math.cos(turn) - ry * Math.sin(turn)) * (1 - p);
      const gy = cy + (rx * Math.sin(turn) + ry * Math.cos(turn)) * (1 - p);
      const lift = sa + (sBlob - sa) * p;
      const spacing = lift + (sb - lift) * qs;
      const radius = Math.max(s.kernel * spacing, s.minRadius);
      const weight = ((s.kernel * spacing) / radius) ** 2
        * clamp01((t - depart) / FADE)
        * (1 - clamp01((t - leave - s.land) / SETTLE));
      const at = i * STRIDE;
      vertices[at] = gx + (rb.x + tu * rb.w - gx) * q;
      vertices[at + 1] = gy + (rb.y + tv * rb.h - gy) * q;
      vertices[at + 2] = radius;
      vertices[at + 3] = a.samples[o + 2] + (b.samples[o + 2] - a.samples[o + 2]) * qs;
      vertices[at + 4] = a.samples[o + 3] + (b.samples[o + 3] - a.samples[o + 3]) * qs;
      vertices[at + 5] = a.samples[o + 4] + (b.samples[o + 4] - a.samples[o + 4]) * qs;
      vertices[at + 6] = weight;
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices, 0, count * STRIDE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, fieldW, fieldH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(pointProgram);
    gl.uniform2f(pu("uView"), view.w, view.h);
    gl.uniform1f(pu("uScale"), fieldW / view.w);
    gl.uniform1f(pu("uGain"), gain);
    gl.bindVertexArray(points);
    gl.drawArrays(gl.POINTS, 0, count);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(blobProgram);
    gl.bindVertexArray(empty);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, field);
    gl.uniform1i(bu("uField"), 0);
    gl.uniform2f(bu("uSize"), canvas.width, canvas.height);
    gl.uniform1f(bu("uThreshold"), s.threshold * gain);
    gl.uniform1f(bu("uShine"), s.shine);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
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
    const camera = current ? current.from + (current.to - current.from) * ease(clamp01((t - line.cameraAt) / line.camera)) : pos;
    const g = geometry();

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(slideProgram);
    gl.bindVertexArray(empty);
    gl.uniform2f(su("uView"), view.w, view.h);
    gl.uniform1f(su("uRadius"), g.radius);
    gl.uniform1i(su("uImage"), 0);
    gl.uniform1f(su("uDim"), s.dim);
    gl.uniform1i(su("uStyle"), Math.round(s.revealStyle));
    gl.uniform4f(su("uNoise"), s.noiseScale, s.noiseAmount, s.edge, s.rim);
    gl.uniform2f(su("uDots"), s.dotSize, s.dotJitter);
    gl.uniform1f(su("uTime"), (now - born) / 1000);
    gl.activeTexture(gl.TEXTURE0);

    for (let k = Math.floor(camera) - 2; k <= Math.ceil(camera) + 2; k++) {
      const r = rect(g, k, camera, t);
      if (r.x > view.w || r.x + r.w < 0) continue;
      const slide = mod(k, SLIDES.length);
      const [ox, oy] = data[slide].centroid;
      let green = [ox, oy, -1e6, 0];
      let timing = [s.spread, JITTER / 2, FADE];
      let reveal = 0;
      if (!current && k === pos) {
        green = [ox, oy, 1e6, 0];
        reveal = 1;
      } else if (current && k === current.from) {
        green = [ox, oy, t - DRAIN_AT, 1];
        reveal = 1 - smooth(0, s.reveal * 0.5, t);
      } else if (current && k === current.to) {
        green = [ox, oy, t - line.splitAt, 0];
        timing = [s.spread, JITTER / 2 + s.land * 0.85, 140];
        reveal = ease(clamp01((t - line.revealAt) / s.reveal));
      }
      gl.bindTexture(gl.TEXTURE_2D, textures[slide]);
      gl.uniform4f(su("uRect"), r.x, r.y, r.w, r.h);
      gl.uniform4f(su("uGreen"), green[0], green[1], green[2], green[3]);
      gl.uniform3f(su("uTiming"), timing[0], timing[1], timing[2]);
      gl.uniform1f(su("uReveal"), reveal);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    if (current) {
      drawBlob(t, camera, g, current);
      schedule();
    }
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
    const now = performance.now();
    move = { from: pos, to: pos + dir, t: 0, last: now };
    onIndex(mod(move.to, SLIDES.length));
    schedule();
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    view = { w: box.width, h: box.height };
    canvas.width = Math.max(1, Math.round(box.width * dpr));
    canvas.height = Math.max(1, Math.round(box.height * dpr));
    fieldW = Math.max(1, Math.round(canvas.width / 2));
    fieldH = Math.max(1, Math.round(canvas.height / 2));
    gl.bindTexture(gl.TEXTURE_2D, field);
    if (floatField) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, fieldW, fieldH, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fieldW, fieldH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, field, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!raf) render(performance.now());
  }

  function side(x: number) {
    const half = geometry().w / 2;
    if (x < view.w / 2 - half) return -1;
    if (x > view.w / 2 + half) return 1;
    return 0;
  }

  function rebuild() {
    if (!bases.length) return;
    data = bases.map((base) => analyze(base, s));
    upload();
    schedule();
  }

  Promise.all(SLIDES.map((slide) => load(slide.src))).then((list) => {
    if (!alive) return;
    bases = list;
    data = list.map((base) => analyze(base, s));
    upload();
    canvas.style.opacity = "1";
    schedule();
  }).catch(onFail);

  return {
    go,
    resize,
    side,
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

export function BlobCarousel({ thumbnail = false }: { thumbnail?: boolean }) {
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
    const timer = thumbnail && motion ? window.setInterval(() => carousel.go(1), 3600) : 0;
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
      const pane = new Pane({ container: paneRef.current, title: "Blob carousel", expanded: window.innerWidth >= 640 });
      let rebuildTimer = 0;
      const rebuild = () => {
        window.clearTimeout(rebuildTimer);
        rebuildTimer = window.setTimeout(() => engine.current?.rebuild(), 160);
      };

      const play = pane.addFolder({ title: "Playback" });
      play.addBinding(s, "speed", { label: "Speed", min: 0.05, max: 3, step: 0.05 });
      play.addButton({ title: "← Previous" }).on("click", () => engine.current?.go(-1));
      play.addButton({ title: "Next →" }).on("click", () => engine.current?.go(1));

      const theme = pane.addFolder({ title: "Colour", expanded: false });
      theme.addBinding(s, "hue", { label: "Hue", min: 0, max: 360, step: 1 }).on("change", rebuild);
      theme.addBinding(s, "hueWidth", { label: "Hue range", min: 10, max: 120, step: 1 }).on("change", rebuild);
      theme.addBinding(s, "saturation", { label: "Min saturation", min: 0.05, max: 0.8, step: 0.01 }).on("change", rebuild);

      const timing = pane.addFolder({ title: "Timing", expanded: false });
      timing.addBinding(s, "gather", { label: "Gather", min: 120, max: 1500, step: 10 });
      timing.addBinding(s, "spread", { label: "Stagger", min: 0, max: 800, step: 10 });
      timing.addBinding(s, "travel", { label: "Travel", min: 200, max: 2000, step: 10 });
      timing.addBinding(s, "land", { label: "Land", min: 120, max: 1500, step: 10 });
      timing.addBinding(s, "reveal", { label: "Reveal", min: 150, max: 2000, step: 10 });

      const blob = pane.addFolder({ title: "Blob", expanded: false });
      blob.addBinding(s, "count", { label: "Particles", min: 300, max: MAX_COUNT, step: 100 });
      blob.addBinding(s, "blobSize", { label: "Size", min: 0.04, max: 0.3, step: 0.005 });
      blob.addBinding(s, "kernel", { label: "Gooeyness", min: 1, max: 4, step: 0.05 });
      blob.addBinding(s, "threshold", { label: "Threshold", min: 0.3, max: 4, step: 0.05 });
      blob.addBinding(s, "minRadius", { label: "Min radius", min: 1, max: 16, step: 0.5 });
      blob.addBinding(s, "shine", { label: "Shine", min: 0, max: 1, step: 0.01 });
      blob.addBinding(s, "wobble", { label: "Wobble", min: 0, max: 0.4, step: 0.01 });
      blob.addBinding(s, "stretch", { label: "Stretch", min: 0, max: 2, step: 0.05 });

      const playful = pane.addFolder({ title: "Playful" });
      playful.addBinding(s, "swirl", { label: "Swirl", min: -6, max: 6, step: 0.1 });
      playful.addBinding(s, "hop", { label: "Hop height", min: 0, max: 0.6, step: 0.01 });
      playful.addBinding(s, "crouch", { label: "Crouch", min: 0, max: 0.6, step: 0.01 });
      playful.addBinding(s, "jelly", { label: "Jelly", min: 0, max: 0.6, step: 0.01 });
      playful.addBinding(s, "splash", { label: "Splash", min: 0, max: 5, step: 0.1 });
      playful.addBinding(s, "cardBounce", { label: "Card bounce", min: 0, max: 0.2, step: 0.005 });

      const reveal = pane.addFolder({ title: "Reveal" });
      reveal.addBinding(s, "revealStyle", { label: "Style", options: { Fade: 0, Blob: 1, Particles: 2 } });
      reveal.addBinding(s, "noiseScale", { label: "Blob scale", min: 1, max: 20, step: 0.5 });
      reveal.addBinding(s, "noiseAmount", { label: "Blob noise", min: 0, max: 1, step: 0.01 });
      reveal.addBinding(s, "edge", { label: "Blob edge", min: 0.002, max: 0.2, step: 0.002 });
      reveal.addBinding(s, "rim", { label: "Blob rim", min: 0, max: 1.5, step: 0.05 });
      reveal.addBinding(s, "dotSize", { label: "Dot size", min: 4, max: 40, step: 1 });
      reveal.addBinding(s, "dotJitter", { label: "Dot scatter", min: 0, max: 1, step: 0.01 });

      const cards = pane.addFolder({ title: "Cards", expanded: false });
      cards.addBinding(s, "cardWidth", { label: "Width", min: 0.3, max: 0.9, step: 0.01 });
      cards.addBinding(s, "gap", { label: "Gap", min: 0, max: 0.4, step: 0.01 });
      cards.addBinding(s, "corner", { label: "Corner", min: 0, max: 0.2, step: 0.005 });
      cards.addBinding(s, "dim", { label: "Inactive tone", min: 0, max: 1, step: 0.01 });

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
    const dir = engine.current?.side(e.clientX - box.left) ?? 0;
    if (dir) step(dir);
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
      style={{ position: "relative", width: "100%", ...(thumbnail ? { aspectRatio: "4 / 3" } : { minHeight: 560 }) }}
    >
      <style>{`
        .blob-carousel:focus-visible { outline: 2px solid currentColor; outline-offset: -6px; border-radius: 12px; }
        .blob-carousel-bar { position: absolute; left: 50%; bottom: 22px; transform: translateX(-50%); display: flex; align-items: center; gap: 4px; padding: 5px; border-radius: 999px; background: #f1eee6; box-shadow: 0 1px 0 rgb(255 255 255 / 0.6) inset, 0 14px 36px -10px rgb(0 0 0 / 0.7), 0 2px 6px rgb(0 0 0 / 0.3); }
        .blob-carousel-arrow { display: grid; place-items: center; width: 42px; height: 42px; border: 0; border-radius: 999px; background: rgb(28 27 24 / 0.07); color: #1c1b18; cursor: pointer; transition: background 160ms ease, transform 160ms cubic-bezier(0.3, 1.6, 0.5, 1); }
        .blob-carousel-arrow:hover { background: rgb(28 27 24 / 0.14); }
        .blob-carousel-arrow:active { transform: scale(0.88); }
        .blob-carousel-arrow:focus-visible, .blob-carousel-dot:focus-visible { outline: 2px solid #1c1b18; outline-offset: 2px; }
        .blob-carousel-dots { display: flex; align-items: center; gap: 6px; padding: 0 12px; }
        .blob-carousel-dot { width: 8px; height: 8px; padding: 0; border: 0; border-radius: 999px; cursor: pointer; opacity: 0.35; transition: width 420ms cubic-bezier(0.3, 1.5, 0.5, 1), opacity 200ms ease; }
        .blob-carousel-dot:hover { opacity: 0.7; }
        .blob-carousel-dot[aria-current="true"] { width: 26px; opacity: 1; }
        @media (prefers-reduced-motion: reduce) { .blob-carousel-arrow, .blob-carousel-dot { transition: none; } }
      `}</style>
      <div
        ref={stage}
        className="blob-carousel"
        role="region"
        aria-roledescription="carousel"
        aria-label="Green photos"
        tabIndex={thumbnail ? -1 : 0}
        onKeyDown={thumbnail ? undefined : onKeyDown}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (press.current = null)}
        style={{ position: "absolute", inset: 0, touchAction: "pan-y", userSelect: "none", cursor: thumbnail ? "default" : "grab" }}
      >
        {plain && (
          <img
            src={SLIDES[index].src}
            alt=""
            draggable={false}
            style={{
              position: "absolute", left: "50%", top: thumbnail ? "50%" : `calc(50% - ${CONTROLS / 2}px)`, transform: "translate(-50%, -50%)",
              width: "min(58%, 420px)", aspectRatio: "4 / 5", objectFit: "cover", borderRadius: 18,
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
          <div className="blob-carousel-bar">
            <button type="button" className="blob-carousel-arrow" aria-label="Previous photo" onClick={() => step(-1)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
            </button>
            <div className="blob-carousel-dots">
              {SLIDES.map((slide, n) => (
                <button
                  key={slide.src}
                  type="button"
                  className="blob-carousel-dot"
                  aria-label={`Photo ${n + 1}`}
                  aria-current={n === index}
                  onClick={() => n !== index && step(n - index)}
                  style={{ background: slide.swatch }}
                />
              ))}
            </div>
            <button type="button" className="blob-carousel-arrow" aria-label="Next photo" onClick={() => step(1)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
