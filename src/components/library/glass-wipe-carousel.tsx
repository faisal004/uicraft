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
type Move = { from: number; to: number; dir: number; t: number; last: number };
type Settings = { speed: number; ribs: number; width: number; angle: number; bend: number };

const DURATION = 1500;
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
uniform float uDir;
uniform float uRibs;
uniform float uWidth;
uniform float uAngle;
uniform float uBend;
in vec2 vUv;
out vec4 outColor;

vec3 photo(sampler2D image, vec2 crop, vec2 uv) {
  return texture(image, (clamp(uv, 0.0, 1.0) - 0.5) * crop + 0.5).rgb;
}

vec3 through(vec2 uv, float swap) {
  return mix(photo(uFrom, uCropFrom, uv), photo(uTo, uCropTo, uv), swap);
}

void main() {
  vec2 scale = vec2(uAspect, 1.0);
  vec2 p = (vUv - 0.5) * scale;
  vec2 axis = vec2(cos(uAngle), sin(uAngle));
  float reach = 0.5 * (uAspect * abs(axis.x) + abs(axis.y));
  float half_ = uWidth * uAspect * 0.5;
  float along = -dot(p, axis) * uDir;
  float x = along - mix(-reach - half_ - 0.05, reach + half_ + 0.05, uT);
  float inside = abs(x) - half_;

  float pane = clamp(0.5 - inside / fwidth(along), 0.0, 1.0);

  vec3 bare = vec3(0.0);
  vec3 color = vec3(0.0);
  if (pane < 1.0) {
    bare = x > 0.0 ? photo(uFrom, uCropFrom, vUv) : photo(uTo, uCropTo, vUv);
    bare *= 1.0 - 0.34 * exp(-max(inside, 0.0) / 0.035);
  }
  if (pane > 0.0) {
    float rib = 2.0 * half_ / max(1.0, floor(uRibs + 0.5));
    float cell = floor((x + half_) / rib);
    float n = fract((x + half_) / rib) * 2.0 - 1.0;
    float middle = (cell + 0.5) * rib - half_;
    float swap = smoothstep(half_ * 0.55, -half_ * 0.55, middle + n * rib * 0.5);
    float push = (n * 1.7 + n * n * n * 1.6) * rib * uBend;
    vec2 step_ = -axis * uDir / scale;
    for (int i = 0; i < 5; i++) {
      float blur = (float(i) - 2.0) * 0.07 * rib * (1.0 + abs(n) * 2.0) * uBend;
      color.r += through(vUv + step_ * (push * 0.94 + blur), swap).r;
      color.g += through(vUv + step_ * (push + blur), swap).g;
      color.b += through(vUv + step_ * (push * 1.06 + blur), swap).b;
    }
    color /= 5.0;
    color *= 1.04 - 0.3 * pow(abs(n), 6.0) - 0.08 * n;
    color += vec3(0.95, 0.98, 1.0) * (0.2 * exp(-pow((n + 0.58) / 0.1, 2.0)) + 0.07 * exp(-pow((n - 0.5) / 0.2, 2.0)));
    color += vec3(0.95, 0.98, 1.0) * 0.55 * exp(min(inside, 0.0) / 0.004);
  }
  outColor = vec4(clamp(mix(bare, color, pane), 0.0, 1.0), 1.0);
}`;

const UNIFORMS = [
  "uFrom", "uTo", "uCropFrom", "uCropTo", "uAspect", "uT", "uDir", "uRibs", "uWidth", "uAngle", "uBend",
] as const;

const mod = (n: number, m: number) => ((n % m) + m) % m;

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
  let dir = 1;
  let active: Move | null = null;
  let raf = 0;

  function rest() {
    active = null;
    canvas.style.visibility = "hidden";
  }

  function draw(move: Move) {
    const from = photos[move.from]!;
    const to = photos[move.to]!;
    const { ribs, width: pane, angle, bend } = settings();
    const width = Math.max(1, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)));
    const height = Math.max(1, Math.round(canvas.clientHeight * Math.min(devicePixelRatio, 2)));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const aspect = width / height;
    const crop = (photo: Photo): Point => [Math.min(1, aspect / photo.aspect), Math.min(1, photo.aspect / aspect)];
    gl.viewport(0, 0, width, height);
    [from, to].forEach((photo, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, photo.texture);
    });
    gl.uniform2f(u.uCropFrom, ...crop(from));
    gl.uniform2f(u.uCropTo, ...crop(to));
    gl.uniform1f(u.uAspect, aspect);
    gl.uniform1f(u.uT, move.t * move.t * (3 - 2 * move.t));
    gl.uniform1f(u.uDir, move.dir);
    gl.uniform1f(u.uRibs, ribs);
    gl.uniform1f(u.uWidth, pane);
    gl.uniform1f(u.uAngle, (angle * Math.PI) / 180);
    gl.uniform1f(u.uBend, bend);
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
    active = { from: pos, to: wanted, dir, t: 0, last: performance.now() };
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
    show(index: number, heading: number) {
      if (index === wanted) return;
      wanted = index;
      dir = heading;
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

export type GlassWipeCarouselProps = {
  slides: Slide[];
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  autoplay?: number;
  speed?: number;
  controls?: boolean;
  label?: string;
  aspect?: number;
  ribs?: number;
  width?: number;
  angle?: number;
  bend?: number;
  className?: string;
};

export function GlassWipeCarousel({
  slides,
  index,
  defaultIndex = 0,
  onIndexChange,
  autoplay = 0,
  speed = 1,
  controls = true,
  label = "Photos",
  aspect = 1.5,
  ribs = 14,
  width = 0.5,
  angle = 12,
  bend = 1,
  className,
}: GlassWipeCarouselProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ReturnType<typeof createEngine>>(null);
  const press = useRef<{ x: number; y: number } | null>(null);
  const heading = useRef(1);
  const [internalIndex, setInternalIndex] = useState(defaultIndex);
  const [paused, setPaused] = useState(false);

  const count = slides.length;
  const current = count ? mod(index ?? internalIndex, count) : 0;
  const slide = slides[current];
  const slidesKey = JSON.stringify(slides);

  function select(next: number) {
    const wrapped = mod(next, count);
    if (wrapped === current) return;
    heading.current = next < current ? -1 : 1;
    setInternalIndex(wrapped);
    onIndexChange?.(wrapped);
  }

  const latest = useRef({ current, select, settings: { speed, ribs, width, angle, bend } });
  useLayoutEffect(() => {
    latest.current = { current, select, settings: { speed, ribs, width, angle, bend } };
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
    engineRef.current?.show(current, heading.current);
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
    const dx = event.clientX - start.x;
    if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(event.clientY - start.y)) {
      select(current + (dx < 0 ? 1 : -1));
      return;
    }
    select(current + (start.x < box.left + box.width / 2 ? -1 : 1));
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
