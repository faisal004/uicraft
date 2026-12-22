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

type Slide = { src: string; mask: string; alt: string };
type Shot = {
  photo: HTMLCanvasElement;
  field: Float32Array;
  fw: number;
  fh: number;
  center: [number, number];
  size: number;
  far: number;
  aspect: number;
};
type Move = { from: number; to: number; t: number; last: number };
type Rect = [number, number, number, number];
type Settings = typeof DEFAULTS;

const DEFAULTS = {
  speed: 1,
  close: 620,
  morph: 1000,
  fill: 550,
  reveal: 1100,
  wobble: 0.6,
  round: 0.035,
  swell: 0.02,
  ink: "#1f9a4a",
  frame: 0.84,
  corner: 0.025,
};

const PHOTO_SIDE = 1400;
const MASK_SIDE = 640;
const CONTROLS = 76;

const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uPhoto;
uniform sampler2D uFieldA;
uniform sampler2D uFieldB;
uniform vec4 uRectA;
uniform vec4 uRectB;
uniform vec2 uUnit;
uniform vec2 uCenterA;
uniform vec2 uCenterB;
uniform vec2 uAnchor;
uniform vec2 uSize;
uniform float uMorph;
uniform float uReach;
uniform float uTint;
uniform float uWobble;
uniform float uSeed;
uniform float uRound;
uniform float uSwell;
uniform float uCorner;
uniform float uDpr;
uniform vec2 uView;
uniform vec3 uInk;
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
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = p * 2.07 + 5.3;
    a *= 0.5;
  }
  return v / 0.875 - 0.5;
}

float roundRect(vec2 p, vec4 r, float radius) {
  vec2 h = r.zw * 0.5;
  vec2 q = abs(p - r.xy - h) - (h - radius);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

float subject(sampler2D field, vec4 r, float k, vec2 p) {
  vec2 uv = (p - r.xy) / r.zw;
  vec2 c = clamp(uv, 0.0, 1.0);
  float d = texture(field, c).r * k + length((uv - c) * r.zw);
  return max(d, roundRect(p, r, 0.0));
}

float softSubject(sampler2D field, vec4 r, float k, vec2 p, float blur) {
  float d = subject(field, r, k, p);
  if (blur < 0.5) return d;
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 1.0472;
    d += subject(field, r, k, p + vec2(cos(a), sin(a)) * blur);
  }
  return d / 7.0;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uView.y * uDpr - gl_FragCoord.y) / uDpr;
  float m = min(uView.x, uView.y);
  float d;
  vec3 ink;
  if (uMorph < 0.0) {
    float g = subject(uFieldA, uRectA, uUnit.x, p);
    float wob = fbm(p / (m * 0.16) + uSeed * 17.0) * uWobble * min(uReach, m * 0.35) * 0.9;
    d = max(g - uReach - wob, roundRect(p, uRectA, uCorner));
    vec3 photo = texture(uPhoto, clamp((p - uRectA.xy) / uRectA.zw, 0.0, 1.0)).rgb;
    float depth = clamp(-g / (m * 0.1), 0.0, 1.0);
    float life = smoothstep(0.0, 1.0, ((1.0 - uTint) * 1.5 - (1.0 - depth)) / 0.5);
    ink = mix(uInk, photo, life);
  } else {
    float mid = sin(3.14159265 * uMorph);
    float blur = mid * uRound * m;
    vec2 qa = uCenterA + (p - uAnchor) / uSize.x;
    vec2 qb = uCenterB + (p - uAnchor) / uSize.y;
    float da = softSubject(uFieldA, uRectA, uUnit.x, qa, blur / uSize.x) * uSize.x;
    float db = softSubject(uFieldB, uRectB, uUnit.y, qb, blur / uSize.y) * uSize.y;
    d = mix(da, db, uMorph) - mid * uSwell * m;
    ink = uInk;
  }
  float alpha = clamp(0.5 - d * uDpr, 0.0, 1.0);
  outColor = vec4(ink * alpha, alpha);
}`;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const x = clamp01((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const glide = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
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
  const morphAt = s.close;
  const fillAt = morphAt + s.morph;
  const revealAt = fillAt + s.fill * 0.55;
  return { morphAt, fillAt, revealAt, total: Math.max(fillAt + s.fill, revealAt + s.reveal) };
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

async function decode(src: string) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = src;
  await image.decode();
  return image;
}

async function load(slide: Slide): Promise<Shot> {
  const [image, mask] = await Promise.all([decode(slide.src), decode(slide.mask)]);
  const scale = Math.min(1, PHOTO_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
  const photo = document.createElement("canvas");
  photo.width = Math.round(image.naturalWidth * scale);
  photo.height = Math.round(image.naturalHeight * scale);
  photo.getContext("2d")!.drawImage(image, 0, 0, photo.width, photo.height);

  const maskScale = Math.min(1, MASK_SIDE / Math.max(mask.naturalWidth, mask.naturalHeight));
  const fw = Math.round(mask.naturalWidth * maskScale);
  const fh = Math.round(mask.naturalHeight * maskScale);
  const canvas = document.createElement("canvas");
  canvas.width = fw;
  canvas.height = fh;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(mask, 0, 0, fw, fh);
  const px = ctx.getImageData(0, 0, fw, fh).data;
  let cutout = false;
  for (let i = 3; i < px.length && !cutout; i += 4) cutout = px[i] < 128;
  const channel = cutout ? 3 : 0;
  const outside = new Float64Array(fw * fh);
  const inside = new Float64Array(fw * fh);
  let n = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < fw * fh; i++) {
    const on = px[i * 4 + channel] > 127;
    outside[i] = on ? 0 : 1e12;
    inside[i] = on ? 1e12 : 0;
    if (on) {
      n++;
      cx += (i % fw) + 0.5;
      cy += Math.floor(i / fw) + 0.5;
    }
  }
  distance(outside, fw, fh);
  distance(inside, fw, fh);
  const field = new Float32Array(fw * fh);
  let far = 0;
  for (let i = 0; i < field.length; i++) {
    field[i] = n ? Math.sqrt(outside[i]) - Math.sqrt(inside[i]) : 1000;
    far = Math.max(far, field[i]);
  }
  return {
    photo, field, fw, fh,
    center: n ? [cx / n / fw, cy / n / fh] : [0.5, 0.5],
    size: Math.sqrt(Math.max(n, 1)) / fw,
    far: far / fw,
    aspect: photo.width / photo.height,
  };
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
  const program = compile(gl);
  const u = (name: string) => gl.getUniformLocation(program, name);
  const empty = gl.createVertexArray();
  const photos = slides.map(() => gl.createTexture()!);
  const fields = slides.map(() => gl.createTexture()!);

  let shots: Shot[] = [];
  let view = { w: 0, h: 0, dpr: 1 };
  let pos = start;
  let move: Move | null = null;
  let wanted = start;
  let raf = 0;
  let alive = true;
  let ink = rgb(host, s.ink);

  const schedule = () => {
    if (!raf && alive) raf = requestAnimationFrame(render);
  };

  const rectOf = (index: number): Rect => {
    const boxW = view.w * s.frame;
    const boxH = (view.h - reserve) * s.frame;
    const aspect = shots[index].aspect;
    const w = Math.min(boxW, boxH * aspect);
    const h = w / aspect;
    return [(view.w - w) / 2, (view.h - reserve - h) / 2, w, h];
  };

  function upload(target: WebGLTexture, send: () => void) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, target);
    send();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  function render(now: number) {
    raf = 0;
    if (!alive || !shots.length || !view.w) return;
    if (move) {
      move.t += (now - move.last) * s.speed;
      move.last = now;
      if (move.t >= timeline(s).total) {
        pos = move.to;
        move = null;
        advance();
      }
    }
    const line = timeline(s);
    const t = move ? move.t : line.total;
    const a = move ? mod(move.from, slides.length) : mod(pos, slides.length);
    const b = move ? mod(move.to, slides.length) : a;
    const ra = rectOf(a);
    const rb = rectOf(b);
    const m = Math.min(view.w, view.h);
    const centerOf = (r: Rect, shot: Shot): [number, number] => [r[0] + shot.center[0] * r[2], r[1] + shot.center[1] * r[3]];
    const reachOf = (r: Rect, shot: Shot) => shot.far * r[2] + m * 0.2;

    let shown = b;
    let rect = rb;
    let morph = -1;
    let reach = reachOf(rb, shots[b]);
    let tint = 0;
    let anchor = centerOf(rb, shots[b]);
    let size: [number, number] = [1, 1];
    if (move && t < line.morphAt) {
      const p = clamp01(t / s.close);
      shown = a;
      rect = ra;
      reach = reachOf(ra, shots[a]) * (1 - smooth(0, 0.78, p)) ** 1.6;
      tint = smooth(0.55, 1, p);
    } else if (move && t < line.fillAt) {
      const w = glide(clamp01((t - line.morphAt) / s.morph));
      const ca = centerOf(ra, shots[a]);
      const cb = centerOf(rb, shots[b]);
      const ratio = Math.min(2.5, Math.max(0.4, (shots[b].size * rb[2]) / (shots[a].size * ra[2])));
      morph = w;
      anchor = [ca[0] + (cb[0] - ca[0]) * w, ca[1] + (cb[1] - ca[1]) * w];
      size = [ratio ** w, (1 / ratio) ** (1 - w)];
    } else if (move) {
      tint = 1 - glide(clamp01((t - line.fillAt) / Math.max(s.fill, 1)));
      const r = clamp01((t - line.revealAt) / Math.max(s.reveal, 1));
      reach = reachOf(rb, shots[b]) * (0.5 - 0.5 * Math.cos(Math.PI * r));
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    gl.bindVertexArray(empty);
    const morphing = morph >= 0;
    const fieldA = morphing ? a : shown;
    const units: [string, WebGLTexture][] = [["uPhoto", photos[shown]], ["uFieldA", fields[fieldA]], ["uFieldB", fields[b]]];
    units.forEach(([name, tex], unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(u(name), unit);
    });
    const rectA = morphing ? ra : rect;
    gl.uniform4f(u("uRectA"), ...rectA);
    gl.uniform4f(u("uRectB"), ...rb);
    gl.uniform2f(u("uUnit"), rectA[2] / shots[fieldA].fw, rb[2] / shots[b].fw);
    gl.uniform2f(u("uCenterA"), ...centerOf(ra, shots[a]));
    gl.uniform2f(u("uCenterB"), ...centerOf(rb, shots[b]));
    gl.uniform2f(u("uAnchor"), ...anchor);
    gl.uniform2f(u("uSize"), ...size);
    gl.uniform1f(u("uMorph"), morph);
    gl.uniform1f(u("uReach"), reach);
    gl.uniform1f(u("uTint"), tint);
    gl.uniform1f(u("uWobble"), s.wobble);
    gl.uniform1f(u("uSeed"), shown * 0.37 + 0.11);
    gl.uniform1f(u("uRound"), s.round);
    gl.uniform1f(u("uSwell"), s.swell);
    gl.uniform1f(u("uCorner"), Math.min(rect[2], rect[3]) * s.corner);
    gl.uniform1f(u("uDpr"), view.dpr);
    gl.uniform2f(u("uView"), view.w, view.h);
    gl.uniform3f(u("uInk"), ...ink);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (move) schedule();
  }

  function advance() {
    if (!shots.length || move) return;
    const ahead = mod(wanted - pos, slides.length);
    const step = ahead > slides.length / 2 ? ahead - slides.length : ahead;
    if (!step) return;
    ink = rgb(host, s.ink);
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

  function tune(next: Settings) {
    Object.assign(s, next);
    schedule();
  }

  async function prepare() {
    const loaded: Shot[] = [];
    for (const [index, pending] of slides.map(load).entries()) {
      const shot = await pending;
      if (!alive) return;
      loaded.push(shot);
      upload(photos[index], () => {
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shot.photo);
      });
      upload(fields[index], () => {
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, shot.fw, shot.fh, 0, gl.RED, gl.FLOAT, shot.field);
      });
    }
    shots = loaded;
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

export type SilhouetteCarouselProps = {
  slides: Slide[];
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  autoplay?: number;
  speed?: number;
  controls?: boolean;
  label?: string;
  color?: string;
  wobble?: number;
  size?: number;
  corner?: number;
  className?: string;
};

export function SilhouetteCarousel({
  slides,
  index,
  defaultIndex = 0,
  onIndexChange,
  autoplay = 0,
  speed = 1,
  controls = true,
  label = "Photos",
  color = "#1f9a4a",
  wobble = 0.6,
  size = 0.84,
  corner = 0.025,
  className,
}: SilhouetteCarouselProps) {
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
  const settings: Settings = { ...DEFAULTS, speed, ink: color, wobble, frame: size, corner };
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
            <img src={slide.src} alt="" draggable={false} className="max-h-[84%] max-w-[84%]" />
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
                  style={position === current ? { background: color } : undefined}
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
