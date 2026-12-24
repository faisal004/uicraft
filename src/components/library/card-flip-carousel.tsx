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
type Pattern = "ripple" | "sweep" | "random";
type Point = [number, number];
type Photo = { texture: WebGLTexture; aspect: number };
type Move = { from: number; to: number; dir: number; origin: Point; seed: number; t: number; last: number };
type Settings = { speed: number; columns: number; pattern: Pattern; spread: number; gap: number };

const DURATION = 1500;
const MAX_SIDE = 2048;
const CONTROLS = 76;

const FOCAL = 1 / Math.tan((19 * Math.PI) / 180);
const MARGIN = 0.12;
const PATTERNS = { ripple: 0, sweep: 1, random: 2 };

const VERTEX = `#version 300 es
precision highp float;
uniform float uAspect;
uniform float uT;
uniform float uDir;
uniform vec2 uOrigin;
uniform float uReach;
uniform float uSeed;
uniform ivec2 uGrid;
uniform int uPattern;
uniform float uSpread;
uniform float uGap;
uniform float uFocal;
uniform float uMargin;
out vec2 vFront;
out vec2 vBack;
out float vTurn;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  int card = gl_VertexID / 6;
  int k = gl_VertexID - card * 6;
  ivec2 cell = ivec2(card % uGrid.x, card / uGrid.x);
  vec2 corner = vec2(k == 1 || k == 4 || k == 5 ? 1.0 : 0.0, k == 2 || k == 3 || k == 5 ? 1.0 : 0.0);
  vec2 center = (vec2(cell) + 0.5) / vec2(uGrid);

  float wait = hash(vec2(cell) + uSeed);
  if (uPattern == 0) wait = length((center - uOrigin) * vec2(uAspect, 1.0)) / uReach;
  if (uPattern == 1) wait = mix(uDir > 0.0 ? 1.0 - center.x : center.x, center.y, 0.25);
  float turn = clamp((uT - wait * uSpread) / (1.0 - uSpread), 0.0, 1.0);
  turn = turn * turn * (3.0 - 2.0 * turn);
  float angle = -3.14159265 * turn * uDir;
  float lift = sin(3.14159265 * turn);

  vec2 local = (corner - 0.5) * (1.0 - uGap * lift);
  vec2 uv = center + local / vec2(uGrid);
  vFront = uv;
  vBack = vec2(2.0 * center.x - uv.x, uv.y);
  vTurn = turn;

  vec2 size = 2.0 * vec2(uAspect, 1.0) / vec2(uGrid);
  vec3 p = vec3((center.x - 0.5) * 2.0 * uAspect, (0.5 - center.y) * 2.0, lift * size.x * mix(0.75, -0.5, smoothstep(0.6, 1.4, size.x)));
  p += vec3(local.x * size.x * cos(angle), -local.y * size.y, -local.x * size.x * sin(angle));
  float z = p.z - uFocal;
  gl_Position = vec4(p.x * uFocal / uAspect / uMargin, p.y * uFocal / uMargin, -1.0025 * z - 0.1, -z);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform vec2 uCropFrom;
uniform vec2 uCropTo;
uniform float uAspect;
uniform float uT;
uniform float uDir;
uniform float uCorner;
in vec2 vFront;
in vec2 vBack;
in float vTurn;
out vec4 outColor;

vec3 photo(sampler2D image, vec2 crop, vec2 uv) {
  return texture(image, (clamp(uv, 0.0, 1.0) - 0.5) * crop + 0.5).rgb;
}

void main() {
  bool front = vTurn < 0.5;
  vec2 uv = front ? vFront : vBack;
  vec3 color = front ? photo(uFrom, uCropFrom, uv) : photo(uTo, uCropTo, uv);
  float lean = sin(3.14159265 * vTurn);
  float facing = front ? 1.0 : -1.0;
  color *= 1.0 - lean * (0.42 + 0.22 * facing * uDir);
  color += 0.35 * exp(-pow((vTurn - 0.66) / 0.07, 2.0));

  vec2 half_ = 0.5 * vec2(uAspect, 1.0);
  vec2 q = abs((uv - 0.5) * vec2(uAspect, 1.0)) - half_ + uCorner;
  float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uCorner;
  float alpha = clamp(0.5 - edge / max(fwidth(edge), 1e-5), 0.0, 1.0);
  outColor = vec4(clamp(color, 0.0, 1.0) * alpha, alpha);
}`;

const UNIFORMS = [
  "uFrom", "uTo", "uCropFrom", "uCropTo", "uAspect", "uT", "uDir", "uOrigin", "uReach", "uSeed", "uGrid", "uPattern", "uSpread", "uGap", "uFocal", "uMargin", "uCorner",
] as const;

const mod = (n: number, m: number) => ((n % m) + m) % m;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const between = (low: number, high: number) => low + Math.random() * (high - low);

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
  Object.assign(canvas.style, { position: "absolute", left: `${-MARGIN * 100}%`, top: `${-MARGIN * 100}%`, width: `${100 + MARGIN * 200}%`, height: `${100 + MARGIN * 200}%`, maxWidth: "none", pointerEvents: "none", visibility: "hidden" });
  const context = canvas.getContext("webgl2", { antialias: true });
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
  let dir = 1;
  let active: Move | null = null;
  let raf = 0;

  function rest() {
    active = null;
    canvas.style.visibility = "hidden";
    host.style.setProperty("--photo", "visible");
  }

  function draw(move: Move) {
    const from = photos[move.from]!;
    const to = photos[move.to]!;
    const { columns, pattern, spread, gap } = settings();
    const width = Math.max(1, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)));
    const height = Math.max(1, Math.round(canvas.clientHeight * Math.min(devicePixelRatio, 2)));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const aspect = width / height;
    const crop = (photo: Photo): Point => [Math.min(1, aspect / photo.aspect), Math.min(1, photo.aspect / aspect)];
    const [x, y] = move.origin;
    const across = Math.max(1, Math.round(columns));
    const down = Math.max(1, Math.round(across / aspect));
    gl.viewport(0, 0, width, height);
    [from, to].forEach((photo, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, photo.texture);
    });
    gl.uniform2f(u.uCropFrom, ...crop(from));
    gl.uniform2f(u.uCropTo, ...crop(to));
    gl.uniform1f(u.uAspect, aspect);
    gl.uniform1f(u.uT, move.t);
    gl.uniform2f(u.uOrigin, x, y);
    gl.uniform1f(u.uReach, Math.hypot(Math.max(x, 1 - x) * aspect, Math.max(y, 1 - y)));
    gl.uniform1f(u.uDir, move.dir);
    gl.uniform1f(u.uSeed, move.seed);
    gl.uniform2i(u.uGrid, across, down);
    gl.uniform1i(u.uPattern, PATTERNS[pattern]);
    gl.uniform1f(u.uSpread, Math.min(0.9, Math.max(0, spread)));
    gl.uniform1f(u.uGap, gap);
    gl.uniform1f(u.uFocal, FOCAL);
    gl.uniform1f(u.uMargin, 1 + 2 * MARGIN);
    gl.uniform1f(u.uCorner, parseFloat(getComputedStyle(host).borderRadius) / host.clientHeight || 0);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, across * down * 6);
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
    active = { from: pos, to: wanted, dir, origin, seed: between(0, 50), t: 0, last: performance.now() };
    draw(active);
    canvas.style.visibility = "visible";
    host.style.setProperty("--photo", "hidden");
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
    show(index: number, from: Point, heading: number) {
      if (index === wanted) return;
      wanted = index;
      origin = from;
      dir = heading;
      advance();
    },
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
      host.style.removeProperty("--photo");
    },
  };
}

export type CardFlipCarouselProps = {
  slides: Slide[];
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  autoplay?: number;
  speed?: number;
  controls?: boolean;
  label?: string;
  aspect?: number;
  columns?: number;
  pattern?: Pattern;
  spread?: number;
  gap?: number;
  className?: string;
};

export function CardFlipCarousel({
  slides,
  index,
  defaultIndex = 0,
  onIndexChange,
  autoplay = 0,
  speed = 1,
  controls = true,
  label = "Photos",
  aspect = 1.5,
  columns = 8,
  pattern = "ripple",
  spread = 0.55,
  gap = 0,
  className,
}: CardFlipCarouselProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ReturnType<typeof createEngine>>(null);
  const press = useRef<{ x: number; y: number } | null>(null);
  const spark = useRef<Point | null>(null);
  const heading = useRef(1);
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
    heading.current = next < current ? -1 : 1;
    setInternalIndex(wrapped);
    onIndexChange?.(wrapped);
  }

  const latest = useRef({ current, select, settings: { speed, columns, pattern, spread, gap } });
  useLayoutEffect(() => {
    latest.current = { current, select, settings: { speed, columns, pattern, spread, gap } };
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
    engineRef.current?.show(current, spark.current ?? [between(0.2, 0.8), between(0.25, 0.75)], heading.current);
    spark.current = null;
    heading.current = 1;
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
          className="relative rounded-lg"
          style={{ aspectRatio: aspect, width: `min(88cqw, ${88 * aspect}cqh)` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={slide.src} alt="" draggable={false} className="absolute inset-0 size-full rounded-[inherit] object-cover [visibility:var(--photo,visible)]" />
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
