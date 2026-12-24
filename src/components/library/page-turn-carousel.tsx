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
type Move = {
  from: number;
  to: number;
  dir: number;
  progress: number;
  start: number;
  goal: number;
  t: number;
  last: number;
  held: boolean;
};
type Settings = { speed: number; paper: string; curl: number; lean: number };

const DURATION = 1300;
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
uniform float uCurl;
uniform float uLean;
uniform vec3 uPaper;
in vec2 vUv;
out vec4 outColor;

vec3 photo(sampler2D image, vec2 crop, vec2 uv) {
  return texture(image, (clamp(uv, 0.0, 1.0) - 0.5) * crop + 0.5).rgb;
}

float outside(vec2 p) {
  vec2 q = abs(p) - 0.5 * vec2(uAspect, 1.0);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}

vec2 toUv(vec2 p) {
  return p / vec2(uAspect, 1.0) + 0.5;
}

void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float px = fwidth(p.y);
  vec2 n = vec2(cos(uLean), sin(uLean));
  float reach = 0.5 * (uAspect * n.x + n.y);
  float fold = mix(reach + 0.001, -reach - uCurl - 0.14, uT);
  float s = dot(p, n) - fold;
  float settle = smoothstep(0.0, 0.06, uT) * (1.0 - smoothstep(0.86, 1.0, uT));

  vec3 color;
  if (s > uCurl) {
    color = photo(uTo, uCropTo, vUv);
    color *= 1.0 - settle * (0.5 * exp(-(s - uCurl) / 0.05) + 0.22 * exp(-(s - uCurl) / 0.2));
  } else {
    float angle = asin(clamp(s / uCurl, 0.0, 1.0));
    vec2 low = s > 0.0 ? p + n * (uCurl * angle - s) : p;
    float lowIn = clamp(0.5 - outside(low) / px, 0.0, 1.0);
    vec3 below = photo(uTo, uCropTo, vUv) * (1.0 - 0.5 * settle);
    vec3 face = photo(uFrom, uCropFrom, toUv(low)) * (1.0 - 0.45 * pow(max(s, 0.0) / uCurl, 2.0));
    color = mix(below, face, lowIn);

    float arc = s > 0.0 ? uCurl * (3.14159265 - angle) : 3.14159265 * uCurl - s;
    vec2 high = p + n * (arc - s);
    float gap = outside(high);
    color *= 1.0 - 0.42 * settle * exp(-max(gap, 0.0) / 0.055);
    vec3 print = photo(uFrom, uCropFrom, toUv(high));
    vec3 back = mix(uPaper, uPaper * dot(print, vec3(0.3, 0.59, 0.11)), 0.14);
    float round_ = clamp(s / uCurl, 0.0, 1.0);
    back *= 1.02 - 0.42 * pow(round_, 2.2) + 0.09 * exp(-pow((round_ - 0.35) / 0.2, 2.0));
    back *= 0.94 + 0.06 * smoothstep(0.0, 0.25, -s);
    color = mix(color, back, clamp(0.5 - gap / px, 0.0, 1.0));
    float seam = smoothstep(uCurl, uCurl - px * 1.5, s);
    color = mix(below, color, seam);
  }
  outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;

const UNIFORMS = [
  "uFrom", "uTo", "uCropFrom", "uCropTo", "uAspect", "uT", "uCurl", "uLean", "uPaper",
] as const;

const mod = (n: number, m: number) => ((n % m) + m) % m;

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
  let dir = 1;
  let active: Move | null = null;
  let sheet: [number, number, number] = [1, 1, 1];
  let raf = 0;

  function rest() {
    active = null;
    canvas.style.visibility = "hidden";
  }

  function draw(move: Move) {
    const forward = move.dir > 0;
    const from = photos[forward ? move.from : move.to]!;
    const to = photos[forward ? move.to : move.from]!;
    const { curl, lean } = settings();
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
    gl.uniform1f(u.uT, forward ? move.progress : 1 - move.progress);
    gl.uniform1f(u.uCurl, Math.max(0.01, curl));
    gl.uniform1f(u.uLean, (lean * Math.PI) / 180);
    gl.uniform3f(u.uPaper, ...sheet);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now: number) {
    raf = 0;
    if (!alive || !active || active.held) return;
    const { start: begin, goal } = active;
    active.t += (Math.min(now - active.last, 50) * settings().speed) / (DURATION * Math.max(0.35, Math.abs(goal - begin)));
    active.last = now;
    if (active.t >= 1) {
      pos = goal ? active.to : active.from;
      active = null;
      advance();
      return;
    }
    const eased = begin ? 1 - (1 - active.t) ** 2 : active.t * (0.4 + active.t * (1.8 - 1.2 * active.t));
    active.progress = begin + (goal - begin) * eased;
    draw(active);
    raf = requestAnimationFrame(frame);
  }

  function begin(to: number, held: boolean) {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || gl.isContextLost() || !photos[pos] || !photos[to]) return false;
    sheet = rgb(host, settings().paper);
    active = { from: pos, to, dir, progress: 0, start: 0, goal: 1, t: 0, last: performance.now(), held };
    draw(active);
    canvas.style.visibility = "visible";
    if (!held) raf = requestAnimationFrame(frame);
    return true;
  }

  function advance() {
    if (active) return;
    if (wanted !== pos && begin(wanted, false)) return;
    pos = wanted;
    rest();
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
    grab(index: number, heading: number) {
      if (active || index === pos) return false;
      dir = heading;
      return begin(index, true);
    },
    drag(progress: number) {
      if (!active?.held) return;
      active.progress = progress;
      draw(active);
    },
    release(commit: boolean) {
      if (!active?.held) return;
      if (commit) wanted = active.to;
      Object.assign(active, { held: false, start: active.progress, goal: commit ? 1 : 0, t: 0, last: performance.now() });
      raf = requestAnimationFrame(frame);
    },
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}

export type PageTurnCarouselProps = {
  slides: Slide[];
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  autoplay?: number;
  speed?: number;
  controls?: boolean;
  label?: string;
  aspect?: number;
  paper?: string;
  curl?: number;
  lean?: number;
  className?: string;
};

export function PageTurnCarousel({
  slides,
  index,
  defaultIndex = 0,
  onIndexChange,
  autoplay = 0,
  speed = 1,
  controls = true,
  label = "Photos",
  aspect = 1.5,
  paper = "#f3efe6",
  curl = 0.13,
  lean = 28,
  className,
}: PageTurnCarouselProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ReturnType<typeof createEngine>>(null);
  const press = useRef<{ x: number; y: number; time: number; dir: number } | null>(null);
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

  const latest = useRef({ current, select, settings: { speed, paper, curl, lean } });
  useLayoutEffect(() => {
    latest.current = { current, select, settings: { speed, paper, curl, lean } };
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

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = press.current;
    const engine = engineRef.current;
    if (!start || !engine || count < 2) return;
    const dx = event.clientX - start.x;
    if (!start.dir) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(event.clientY - start.y)) return;
      const dir = dx < 0 ? 1 : -1;
      if (!engine.grab(mod(current + dir, count), dir)) return;
      start.dir = dir;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const width = frameRef.current?.clientWidth || 1;
    engine.drag(Math.min(0.95, (Math.max(0, -dx * start.dir) / width) * 0.5));
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const start = press.current;
    const frame = frameRef.current;
    press.current = null;
    if (!start || !frame) return;
    const box = frame.getBoundingClientRect();
    const dx = event.clientX - start.x;
    if (start.dir) {
      const pulled = -dx * start.dir;
      const commit = pulled > box.width * 0.25 || pulled / Math.max(1, event.timeStamp - start.time) > 0.5;
      engineRef.current?.release(commit);
      if (commit) select(current + start.dir);
      return;
    }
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
          press.current = { x: event.clientX, y: event.clientY, time: event.timeStamp, dir: 0 };
        }}
        onPointerUp={onPointerUp}
        onPointerMove={onPointerMove}
        onPointerCancel={() => {
          press.current = null;
          engineRef.current?.release(false);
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
