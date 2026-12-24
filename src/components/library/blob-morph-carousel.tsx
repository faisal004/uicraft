"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";

type Slide = { src: string; alt: string; hue?: number; hueRange?: number; swatch?: string };
type Base = { data: Uint8ClampedArray; w: number; h: number };
type Prepared = { w: number; h: number; sdf: Float32Array; centroid: [number, number]; area: number; color: [number, number, number] };
type Move = { from: number; to: number; t: number; last: number };
type Rect = [number, number, number, number];
type Settings = typeof DEFAULTS;

const DEFAULTS = {
  speed: 1,
  hue: null as number | null,
  hueWidth: 30,
  saturation: 0.25,
  smoothing: 4,
  shapeColor: null as string | null,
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
uniform vec3 uShape;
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
  vec3 ink = uShape;
  float d = 1e5;
  if (uStage == 0) {
    vec4 r = grow(uRectA, uCenterA, 1.0 - uExit);
    float radius = mix(uRadius, min(r.z, r.w) * 0.5, smoothstep(0.0, 0.6, uExit));
    float rr = roundRect(p, r, radius) + wobble * smoothstep(0.0, 0.3, uExit);
    float g = sdfAt(uSdfA, uRectA, uScale.x, p);
    d = min(rr, g);
    vec3 image = texture(uImageA, clamp((p - uRectA.xy) / uRectA.zw, 0.0, 1.0)).rgb;
    ink = mix(image, uShape, uFlatA * clamp(0.5 - g * uDpr, 0.0, 1.0));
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
    ink = mix(image, uShape, uFlatB * clamp(0.5 - g * uDpr, 0.0, 1.0));
  }
  float alpha = clamp(0.5 - d * uDpr, 0.0, 1.0);
  outColor = vec4(ink * alpha, alpha);
}`;

const pause = () => new Promise((resolve) => setTimeout(resolve, 0));
const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const springOut = (p: number, pull: number) => 1 + (pull + 1) * (p - 1) ** 3 + pull * (p - 1) ** 2;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const x = clamp01((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const mod = (n: number, m: number) => ((n % m) + m) % m;
const rgb = (host: HTMLElement, color: string): [number, number, number] => {
  const probe = host.appendChild(document.createElement("span"));
  probe.style.color = color;
  const resolved = getComputedStyle(probe).color;
  probe.remove();
  const context = document.createElement("canvas").getContext("2d")!;
  context.fillStyle = resolved;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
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
  image.crossOrigin = "anonymous";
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

function hueOf(r: number, g: number, b: number, max: number, spread: number) {
  const sector =
    max === r ? ((g - b) / spread) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  return (sector * 60 + 360) % 360;
}

function mainHue(pixels: ArrayLike<number>) {
  const bins = new Float32Array(36);
  for (let i = 0; i < pixels.length; i += 16) {
    const r = pixels[i] / 255;
    const g = pixels[i + 1] / 255;
    const b = pixels[i + 2] / 255;
    const max = Math.max(r, g, b);
    const spread = max - Math.min(r, g, b);
    if (!spread || spread / max < 0.3 || max < 0.2) continue;
    bins[Math.floor(hueOf(r, g, b, max, spread) / 10) % 36] += (spread / max) * max;
  }
  let best = 0;
  let strongest = -1;
  bins.forEach((value, index) => {
    const total = value + (bins[(index + 1) % 36] + bins[(index + 35) % 36]) * 0.7;
    if (total > strongest) {
      strongest = total;
      best = index;
    }
  });
  return best * 10 + 5;
}

function analyze({ data, w, h }: Base, s: Settings, slide: Slide): Prepared {
  const target = slide.hue ?? s.hue ?? mainHue(data);
  const width = slide.hueRange ?? s.hueWidth;
  const raw = new Float32Array(w * h);
  for (let i = 0; i < raw.length; i++) {
    const r = data[i * 4] / 255;
    const g = data[i * 4 + 1] / 255;
    const b = data[i * 4 + 2] / 255;
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (d === 0) continue;
    const gap = Math.abs(((hueOf(r, g, b, max, d) - target + 540) % 360) - 180);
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

function createEngine(
  host: HTMLElement,
  slides: Slide[],
  s: Settings,
  start: number,
  reserve: number,
  onReady: () => void,
  onFail: () => void,
) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", display: "block", opacity: "0", transition: "opacity 0.4s" });
  host.prepend(canvas);
  const context = canvas.getContext("webgl2", { antialias: false });
  if (!context) {
    canvas.remove();
    throw new Error("WebGL 2 is not available");
  }
  const gl = context;
  const motion = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  canvas.addEventListener("webglcontextlost", () => {
    if (alive) onFail();
  });
  const linearFloat = gl.getExtension("OES_texture_float_linear") !== null;
  const program = compile(gl);
  const u = (name: string) => gl.getUniformLocation(program, name);
  const empty = gl.createVertexArray();
  const images = slides.map(() => gl.createTexture()!);
  const fields = slides.map(() => gl.createTexture()!);

  let bases: Base[] = [];
  let data: Prepared[] = [];
  let view = { w: 0, h: 0, dpr: 1 };
  let pos = start;
  let move: Move | null = null;
  let wanted = start;
  let raf = 0;
  let alive = true;
  let flat = s.shapeColor ? rgb(host, s.shapeColor) : null;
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
        advance();
      }
    }
    const current = move;
    const t = current ? current.t : 0;
    const line = timeline(s);
    const a = current ? mod(current.from, slides.length) : mod(pos, slides.length);
    const b = current ? mod(current.to, slides.length) : a;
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

    const tint = stage === 0 ? 0 : stage === 2 ? 1 : smooth(0.3, 0.7, current ? clamp01((t - line.morphAt) / s.morph) : 1);
    const [gr, gg, gb] = flat ?? data[a].color.map((v, k) => v + (data[b].color[k] - v) * tint);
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
    gl.uniform3f(u("uShape"), gr, gg, gb);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (current) schedule();
  }

  function advance() {
    if (!data.length || move) return;
    const ahead = mod(wanted - pos, slides.length);
    const step = ahead > slides.length / 2 ? ahead - slides.length : ahead;
    if (!step) return;
    flat = s.shapeColor ? rgb(host, s.shapeColor) : null;
    if (motion) move = { from: pos, to: pos + step, t: 0, last: performance.now() };
    else pos += step;
    schedule();
  }

  function show(index: number) {
    wanted = index;
    advance();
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
    data = bases.map((base, index) => analyze(base, s, slides[index]));
    uploadFields();
  }

  function tune(next: Settings) {
    const stale =
      next.hue !== s.hue || next.hueWidth !== s.hueWidth || next.saturation !== s.saturation;
    Object.assign(s, next);
    if (stale) rebuild();
    schedule();
  }

  async function prepare() {
    const loaded = await Promise.all(slides.map((slide) => load(slide.src)));
    const analyzed: Prepared[] = [];
    for (const [index, base] of loaded.entries()) {
      await pause();
      if (!alive) return;
      analyzed.push(analyze(base, s, slides[index]));
      texture(images[index], 0, () => {
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, base.w, base.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, base.data);
      }, true);
    }
    bases = loaded;
    data = analyzed;
    uploadFields();
    canvas.style.opacity = "1";
    schedule();
    advance();
    onReady();
  }

  prepare().catch(() => {
    if (alive) onFail();
  });

  return {
    show,
    tune,
    resize,
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}

export type BlobMorphCarouselProps = {
  slides: Slide[];
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  autoplay?: number;
  speed?: number;
  controls?: boolean;
  label?: string;
  hue?: number;
  hueRange?: number;
  color?: string;
  hop?: number;
  swirl?: number;
  size?: number;
  corner?: number;
  className?: string;
};

export function BlobMorphCarousel({
  slides,
  index,
  defaultIndex = 0,
  onIndexChange,
  autoplay = 0,
  speed = 1,
  controls = true,
  label = "Photos",
  hue,
  hueRange = 30,
  color,
  hop = 0.12,
  swirl = 0.5,
  size = 0.82,
  corner = 0,
  className,
}: BlobMorphCarouselProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ReturnType<typeof createEngine> | null>(null);
  const press = useRef<{ x: number; y: number } | null>(null);
  const [internalIndex, setInternalIndex] = useState(defaultIndex);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [paused, setPaused] = useState(false);

  const count = slides.length;
  const current = count ? mod(index ?? internalIndex, count) : 0;
  const slide = slides[current];
  const settings: Settings = { ...DEFAULTS, speed, hue: hue ?? null, hueWidth: hueRange, shapeColor: color ?? null, hop, swirl, frame: size, corner };
  const slidesKey = JSON.stringify(slides);
  const settingsKey = JSON.stringify(settings);

  function select(next: number) {
    const wrapped = mod(next, count);
    if (wrapped === current) return;
    setInternalIndex(wrapped);
    onIndexChange?.(wrapped);
  }

  const latest = useRef({ current, settings, select });
  useLayoutEffect(() => {
    latest.current = { current, settings, select };
  });

  useEffect(() => {
    const stage = stageRef.current;
    const list: Slide[] = JSON.parse(slidesKey);
    if (!stage || !list.length) return;

    let engine: ReturnType<typeof createEngine>;
    try {
      engine = createEngine(
        stage,
        list,
        { ...latest.current.settings },
        latest.current.current,
        controls ? CONTROLS : 0,
        () => setStatus("ready"),
        () => setStatus("failed"),
      );
    } catch {
      queueMicrotask(() => setStatus("failed"));
      return;
    }
    engineRef.current = engine;
    const observer = new ResizeObserver(() => engine.resize());
    observer.observe(stage);

    return () => {
      observer.disconnect();
      engine.dispose();
      engineRef.current = null;
      setStatus("loading");
    };
  }, [controls, slidesKey]);

  useEffect(() => {
    engineRef.current?.tune(JSON.parse(settingsKey));
  }, [settingsKey]);

  useEffect(() => {
    engineRef.current?.show(current);
  }, [current]);

  useEffect(() => {
    if (autoplay <= 0 || paused || count < 2) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      const box = rootRef.current?.getBoundingClientRect();
      if (document.hidden || !box || box.bottom < 0 || box.top > innerHeight) return;
      latest.current.select(latest.current.current + 1);
    }, autoplay);
    return () => clearInterval(timer);
  }, [autoplay, count, current, paused]);

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const start = press.current;
    press.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(event.clientY - start.y)) {
      select(current + (dx < 0 ? 1 : -1));
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    select(current + (event.clientX - box.left < box.width / 2 ? -1 : 1));
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    select(current + (event.key === "ArrowRight" ? 1 : -1));
  }

  if (!slide) return null;

  const arrow =
    "grid size-10 place-items-center rounded-full bg-background/10 outline-none transition hover:bg-background/20 focus-visible:ring-2 focus-visible:ring-background active:scale-90 motion-reduce:transition-none";

  return (
    <div
      ref={rootRef}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={cn(
        "relative isolate h-[34rem] w-full overflow-hidden outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
        className,
      )}
    >
      <div
        ref={stageRef}
        onPointerDown={(event) => {
          press.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          press.current = null;
        }}
        className="absolute inset-0 touch-pan-y select-none cursor-pointer"
      >
        {status !== "ready" ? (
          <div
            className="absolute inset-x-0 top-0 flex items-center justify-center"
            style={{ bottom: controls ? CONTROLS : 0 }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={slide.src} alt="" draggable={false} className="max-h-[82%] max-w-[82%]" />
          </div>
        ) : null}
      </div>

      <p className="sr-only" aria-live={autoplay > 0 && !paused ? "off" : "polite"}>
        {`${current + 1} of ${count}: ${slide.alt}`}
      </p>

      {controls && count > 1 ? (
        <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center rounded-full bg-foreground p-1 text-background shadow-lg">
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => select(current - 1)}
            className={arrow}
          >
            <ChevronLeft aria-hidden="true" className="size-4.5" />
          </button>
          <div className="flex items-center px-2">
            {slides.map((item, position) => (
              <button
                key={item.src}
                type="button"
                aria-label={`Slide ${position + 1}`}
                aria-current={position === current}
                onClick={() => select(position)}
                className="group grid h-10 place-items-center rounded-full px-1 outline-none focus-visible:ring-2 focus-visible:ring-background"
              >
                <span
                  className="block h-2 w-2 rounded-full bg-current opacity-40 transition-[width,opacity] duration-300 ease-out group-hover:opacity-75 group-aria-current:w-6 group-aria-current:opacity-100 motion-reduce:transition-none"
                  style={{ background: item.swatch }}
                />
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => select(current + 1)}
            className={arrow}
          >
            <ChevronRight aria-hidden="true" className="size-4.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
