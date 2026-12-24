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

type Slide = { src: string; alt: string };
type Point = [number, number];
type Photo = { texture: WebGLTexture; aspect: number };
type Move = { from: number; to: number; origin: Point; seed: number; t: number; last: number };
type Settings = { speed: number; color: string; drops: number; feather: number; soak: number };

const DURATION = 2600;
const MAX_SIDE = 2048;
const CONTROLS = 76;

const VERTEX = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform vec2 uCropFrom;
uniform vec2 uCropTo;
uniform float uAspect;
uniform float uT;
uniform vec2 uOrigin;
uniform float uReach;
uniform float uSeed;
uniform int uDrops;
uniform float uFeather;
uniform float uSoak;
uniform vec3 uInk;
in vec2 vUv;
out vec4 outColor;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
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
  for (int i = 0; i < 6; i++) {
    v += a * noise(p);
    p = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.03 + 17.1;
    a *= 0.5;
  }
  return v;
}

vec3 photo(sampler2D image, vec2 crop, vec2 uv) {
  return texture(image, (clamp(uv, 0.0, 1.0) - 0.5) * crop + 0.5).rgb;
}

void main() {
  vec2 scale = vec2(uAspect, 1.0);
  vec2 p = (vUv - 0.5) * scale;
  vec2 w = p * 2.4 + uSeed;
  vec2 curl = vec2(fbm(w + 2.7), fbm(w + 8.3)) - 0.5;
  vec2 fine = vec2(fbm(w * 2.6 + curl * 3.0), fbm(w * 2.6 - curl * 3.0 + 5.1)) - 0.5;
  vec2 q = p + (curl * 0.55 + fine * 0.22) * uFeather;

  float field = 9.0;
  for (int i = 0; i < 6; i++) {
    if (i >= uDrops) break;
    float k = float(i);
    vec2 drop = i == 0 ? uOrigin - 0.5 : vec2(hash(vec2(uSeed, k)), hash(vec2(k, uSeed + 3.0))) * 0.84 - 0.42;
    vec2 center = drop * scale;
    vec2 bend = i == 0 ? (curl * 0.55 + fine * 0.22) * uFeather * (1.0 - smoothstep(0.0, 0.3, length(p - center))) : vec2(0.0);
    field = min(field, length(q - bend - center) / uReach + (i == 0 ? 0.0 : 0.1 + 0.09 * k));
  }
  field = min(field + (fbm(w * 1.8 + curl * 4.0) - 0.45) * 0.3 * uFeather * smoothstep(0.0, 0.2, field), 1.15);

  float soak = uSoak * 0.7;
  float front = mix(-0.02, 1.15 + soak + 0.32, uT);
  float s = field - front;
  float cover = smoothstep(0.0, -0.075, s);
  float clear = smoothstep(-soak, -soak - 0.3, s + fine.x * 0.25);
  float wash = fbm(w * 1.4 - curl * 5.0);

  vec3 before = photo(uFrom, uCropFrom, vUv + curl * 0.03 * smoothstep(0.12, 0.0, s) / scale);
  before *= mix(vec3(1.0), uInk + 0.35, 0.55 * smoothstep(0.07, 0.0, s));
  vec3 after = photo(uTo, uCropTo, vUv + (curl + fine) * 0.12 * (1.0 - clear) / scale);
  vec3 ink = uInk * (0.75 + 0.6 * wash) + 0.035 * wash;
  vec3 stained = mix(ink, after * mix(uInk + 0.25, vec3(1.0), clear), smoothstep(0.0, 0.75, clear));
  float rim = exp(-pow((s + 0.05) / 0.03, 2.0));
  vec3 color = mix(before, stained, cover);
  color *= 1.0 - 0.35 * rim * cover;
  outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;

const UNIFORMS = [
  "uFrom", "uTo", "uCropFrom", "uCropTo", "uAspect", "uT", "uOrigin", "uReach", "uSeed", "uDrops", "uFeather", "uSoak", "uInk",
] as const;

const mod = (n: number, m: number) => ((n % m) + m) % m;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const between = (low: number, high: number) => low + Math.random() * (high - low);

function rgb(host: HTMLElement, color: string): [number, number, number] {
  const probe = host.appendChild(document.createElement("span"));
  probe.style.color = color;
  const resolved = getComputedStyle(probe).color;
  probe.remove();
  const context = document.createElement("canvas").getContext("2d")!;
  context.fillStyle = resolved;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

function compile(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "program");
  return program;
}

async function load(src: string) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = src;
  await image.decode();
  const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function createEngine(host: HTMLElement, slides: Slide[], start: number, settings: () => Settings) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", visibility: "hidden" });
  const context = canvas.getContext("webgl2", { alpha: false, antialias: false });
  if (!context) return null;
  const gl = context;
  const program = compile(gl);
  const u = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as Record<
    (typeof UNIFORMS)[number],
    WebGLUniformLocation | null
  >;
  gl.bindVertexArray(gl.createVertexArray());
  gl.useProgram(program);
  gl.uniform1i(u.uFrom, 0);
  gl.uniform1i(u.uTo, 1);
  host.append(canvas);

  const photos: (Photo | undefined)[] = slides.map(() => undefined);
  let alive = true;
  let pos = start;
  let wanted = start;
  let origin: Point = [0.5, 0.5];
  let active: Move | null = null;
  let color: [number, number, number] = [0, 0, 0];
  let raf = 0;

  function rest() {
    active = null;
    canvas.style.visibility = "hidden";
  }

  function draw(move: Move) {
    const from = photos[move.from]!;
    const to = photos[move.to]!;
    const { drops, feather, soak } = settings();
    const width = Math.max(1, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)));
    const height = Math.max(1, Math.round(canvas.clientHeight * Math.min(devicePixelRatio, 2)));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const aspect = width / height;
    const crop = (photo: Photo): Point => [Math.min(1, aspect / photo.aspect), Math.min(1, photo.aspect / aspect)];
    const [x, y] = move.origin;
    gl.viewport(0, 0, width, height);
    [from, to].forEach((photo, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, photo.texture);
    });
    gl.uniform2f(u.uCropFrom, ...crop(from));
    gl.uniform2f(u.uCropTo, ...crop(to));
    gl.uniform1f(u.uAspect, aspect);
    gl.uniform1f(u.uT, move.t * (0.75 + 0.25 * move.t));
    gl.uniform2f(u.uOrigin, x, y);
    gl.uniform1f(u.uReach, Math.hypot(Math.max(x, 1 - x) * aspect, Math.max(y, 1 - y)));
    gl.uniform1f(u.uSeed, move.seed);
    gl.uniform1i(u.uDrops, Math.round(Math.min(6, Math.max(1, drops))));
    gl.uniform1f(u.uFeather, feather);
    gl.uniform1f(u.uSoak, soak);
    gl.uniform3f(u.uInk, ...color);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now: number) {
    raf = 0;
    if (!alive || !active) return;
    active.t += (Math.min(now - active.last, 50) * settings().speed) / DURATION;
    active.last = now;
    if (active.t >= 1) {
      pos = active.to;
      active = null;
      advance();
      return;
    }
    draw(active);
    raf = requestAnimationFrame(frame);
  }

  function advance() {
    if (active) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (wanted === pos || still || gl.isContextLost() || !photos[pos] || !photos[wanted]) {
      pos = wanted;
      rest();
      return;
    }
    color = rgb(host, settings().color);
    active = { from: pos, to: wanted, origin, seed: between(0, 50), t: 0, last: performance.now() };
    draw(active);
    canvas.style.visibility = "visible";
    raf = requestAnimationFrame(frame);
  }

  canvas.addEventListener("webglcontextlost", () => {
    cancelAnimationFrame(raf);
    pos = wanted;
    rest();
  });

  slides.forEach(async ({ src }, index) => {
    const image = await load(src).catch(() => null);
    if (!image || !alive || gl.isContextLost()) return;
    const texture = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    photos[index] = { texture, aspect: image.width / image.height };
  });

  return {
    show(index: number, from: Point) {
      if (index === wanted) return;
      wanted = index;
      origin = from;
      advance();
    },
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}

export type InkCarouselProps = {
  slides: Slide[];
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  autoplay?: number;
  speed?: number;
  controls?: boolean;
  label?: string;
  aspect?: number;
  color?: string;
  drops?: number;
  feather?: number;
  soak?: number;
  className?: string;
};

export function InkCarousel({
  slides,
  index,
  defaultIndex = 0,
  onIndexChange,
  autoplay = 0,
  speed = 1,
  controls = true,
  label = "Photos",
  aspect = 1.5,
  color = "#14131c",
  drops = 3,
  feather = 0.6,
  soak = 0.45,
  className,
}: InkCarouselProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ReturnType<typeof createEngine>>(null);
  const press = useRef<{ x: number; y: number } | null>(null);
  const spark = useRef<Point | null>(null);
  const [internalIndex, setInternalIndex] = useState(defaultIndex);
  const [paused, setPaused] = useState(false);

  const count = slides.length;
  const current = count ? mod(index ?? internalIndex, count) : 0;
  const slide = slides[current];
  const slidesKey = JSON.stringify(slides);

  function select(next: number, from?: Point) {
    const wrapped = mod(next, count);
    if (wrapped === current) return;
    spark.current = from ?? null;
    setInternalIndex(wrapped);
    onIndexChange?.(wrapped);
  }

  const latest = useRef({ current, select, settings: { speed, color, drops, feather, soak } });
  useLayoutEffect(() => {
    latest.current = { current, select, settings: { speed, color, drops, feather, soak } };
  });

  useEffect(() => {
    const frame = frameRef.current;
    const list: Slide[] = JSON.parse(slidesKey);
    if (!frame || list.length < 2) return;
    let engine: ReturnType<typeof createEngine> = null;
    try {
      engine = createEngine(frame, list, latest.current.current, () => latest.current.settings);
    } catch (error) {
      console.error(error);
    }
    engineRef.current = engine;
    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, [slidesKey]);

  useLayoutEffect(() => {
    engineRef.current?.show(current, spark.current ?? [between(0.2, 0.8), between(0.25, 0.75)]);
    spark.current = null;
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
    const frame = frameRef.current;
    press.current = null;
    if (!start || !frame) return;
    const box = frame.getBoundingClientRect();
    const from: Point = [clamp01((start.x - box.left) / box.width), clamp01((start.y - box.top) / box.height)];
    const dx = event.clientX - start.x;
    if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(event.clientY - start.y)) {
      select(current + (dx < 0 ? 1 : -1), from);
      return;
    }
    select(current + (from[0] < 0.5 ? -1 : 1), from);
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
        onPointerDown={(event) => {
          press.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          press.current = null;
        }}
        className="absolute inset-x-0 top-0 grid cursor-pointer touch-pan-y place-items-center select-none [container-type:size]"
        style={{ bottom: controls && count > 1 ? CONTROLS : 0 }}
      >
        <div
          ref={frameRef}
          className="relative overflow-hidden rounded-lg bg-muted"
          style={{ aspectRatio: aspect, width: `min(88cqw, ${88 * aspect}cqh)` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={slide.src} alt="" draggable={false} className="absolute inset-0 size-full object-cover" />
        </div>
      </div>

      <p className="sr-only" aria-live={autoplay > 0 && !paused ? "off" : "polite"}>
        {`${current + 1} of ${count}: ${slide.alt}`}
      </p>

      {controls && count > 1 ? (
        <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center rounded-full bg-foreground p-1 text-background shadow-lg">
          <button type="button" aria-label="Previous slide" onClick={() => select(current - 1)} className={arrow}>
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
          <button type="button" aria-label="Next slide" onClick={() => select(current + 1)} className={arrow}>
            <ChevronRight aria-hidden="true" className="size-4.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
