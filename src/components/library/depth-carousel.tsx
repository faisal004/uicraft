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

type Slide = { src: string; depth?: string; alt: string };
type Look = "relief" | "depth" | "thermal" | "ascii" | "points" | "wireframe" | "contour";
type Point = [number, number];
type Photo = { texture: WebGLTexture; depth: WebGLTexture; aspect: number };
type Move = { from: number; to: number; dir: number; t: number; last: number };
type Settings = { speed: number; look: Look; color?: string; depth: number; detail: number };

const DURATION = 2400;
const MAX_SIDE = 2048;
const CONTROLS = 76;

const FOCAL = 1 / Math.tan((19 * Math.PI) / 180);
const GLYPHS = " .,:;-~=+*ox%#@";
const LOOKS = {
  relief: { id: 0, camera: "swing", color: null },
  depth: { id: 1, camera: "orbit", color: "#f4b183" },
  thermal: { id: 2, camera: "dolly", color: null },
  ascii: { id: 3, camera: "tilt", color: "#5aff8c" },
  points: { id: 4, camera: "orbit", color: null },
  wireframe: { id: 5, camera: "tilt", color: "#63d6b6" },
  contour: { id: 6, camera: "tilt", color: "#ffb847" },
} as const;

const VERTEX = `#version 300 es
precision highp float;
uniform sampler2D uDepthFrom;
uniform sampler2D uDepthTo;
uniform vec2 uCropFrom;
uniform vec2 uCropTo;
uniform float uAspect;
uniform float uSweep;
uniform float uFocal;
uniform float uRelief;
uniform float uYaw;
uniform float uPitch;
uniform float uZoom;
uniform ivec2 uGrid;
uniform bool uDots;
uniform float uDotSize;
uniform float uScatter;
out vec2 vUv;
out vec3 vPos;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  vec2 uv;
  if (uDots) {
    uv = (vec2(gl_VertexID % uGrid.x, gl_VertexID / uGrid.x) + 0.5) / vec2(uGrid);
  } else {
    int cell = gl_VertexID / 6;
    int k = gl_VertexID - cell * 6;
    ivec2 corner = ivec2(k == 1 || k == 4 || k == 5 ? 1 : 0, k == 2 || k == 3 || k == 5 ? 1 : 0);
    uv = vec2(ivec2(cell % uGrid.x, cell / uGrid.x) + corner) / vec2(uGrid);
  }
  vUv = uv;

  float a = textureLod(uDepthFrom, (uv - 0.5) * uCropFrom + 0.5, 1.5).r;
  float b = textureLod(uDepthTo, (uv - 0.5) * uCropTo + 0.5, 1.5).r;
  float height = mix(a, b, smoothstep(uSweep - 0.08, uSweep + 0.08, b));
  vec3 p = vec3((uv.x - 0.5) * 2.0 * uAspect, (0.5 - uv.y) * 2.0, (height - 0.35) * uRelief);
  if (uDots) {
    vec2 id = uv * vec2(uGrid);
    vec3 stray = vec3(hash(id), hash(id + 37.3), hash(id + 113.9)) - 0.5;
    p += stray * vec3(0.12, 0.12, 1.0) * uScatter * (0.4 + height);
  }
  p.xy *= uZoom;
  p = vec3(cos(uYaw) * p.x + sin(uYaw) * p.z, p.y, cos(uYaw) * p.z - sin(uYaw) * p.x);
  p = vec3(p.x, cos(uPitch) * p.y - sin(uPitch) * p.z, sin(uPitch) * p.y + cos(uPitch) * p.z);
  float z = p.z - uFocal;
  vPos = vec3(p.xy, z);
  gl_Position = vec4(p.x * uFocal / uAspect, p.y * uFocal, -1.0025 * z - 0.1, -z);
  gl_PointSize = uDotSize * uFocal / -z * (0.75 + 0.5 * height);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform vec2 uCropFrom;
uniform vec2 uCropTo;
uniform float uAspect;
uniform float uT;
uniform sampler2D uDepthFrom;
uniform sampler2D uDepthTo;
uniform sampler2D uGlyphs;
uniform float uTime;
uniform float uSweep;
uniform bool uDots;
uniform int uLook;
uniform float uDetail;
uniform vec3 uTint;
uniform bool uTinted;
in vec2 vUv;
in vec3 vPos;
out vec4 outColor;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec3 thermal(float v) {
  vec3 c = mix(vec3(0.03, 0.02, 0.16), vec3(0.42, 0.05, 0.55), smoothstep(0.0, 0.3, v));
  c = mix(c, vec3(0.93, 0.2, 0.24), smoothstep(0.25, 0.52, v));
  c = mix(c, vec3(1.0, 0.68, 0.1), smoothstep(0.5, 0.75, v));
  return mix(c, vec3(1.0, 0.98, 0.82), smoothstep(0.75, 1.0, v));
}

vec3 paint(float v, vec3 photo) {
  if (uLook == 2) return thermal(v);
  if (!uTinted) return photo * (0.45 + 0.75 * v);
  vec3 c = uTint * smoothstep(0.0, 0.55, v);
  return mix(c, mix(uTint, vec3(1.0, 0.97, 0.92), 0.55), smoothstep(0.72, 1.0, v));
}

void blend(vec2 uv, out vec3 photo, out float depth, out float near) {
  vec2 a = (uv - 0.5) * uCropFrom + 0.5;
  vec2 b = (uv - 0.5) * uCropTo + 0.5;
  near = texture(uDepthTo, b).r;
  float swap = smoothstep(uSweep - 0.05, uSweep + 0.03, near);
  photo = mix(texture(uFrom, a).rgb, texture(uTo, b).rgb, swap);
  depth = mix(texture(uDepthFrom, a).r, near, swap);
}

void main() {
  vec3 photo;
  float depth;
  float near;
  blend(vUv, photo, depth, near);
  float strength = smoothstep(0.0, 0.3, uT) * (1.0 - smoothstep(0.72, 1.0, uT));
  float seam = exp(-pow((near - uSweep) / 0.03, 2.0)) * strength;
  vec3 spark = uLook == 2 ? vec3(1.0, 0.6, 0.2) : uTinted ? uTint : vec3(1.0);

  if (uDots) {
    vec2 q = gl_PointCoord - 0.5;
    float r = dot(q, q);
    if (r > 0.25) discard;
    vec3 dot_ = paint(mix(depth, luma(photo), 0.35), photo) * (1.9 - r * 2.4) + spark * seam * 0.8;
    float alpha = strength * (1.0 - smoothstep(0.16, 0.25, r));
    outColor = vec4(clamp(dot_, 0.0, 1.0), alpha);
    return;
  }

  vec3 normal = normalize(cross(dFdx(vPos), dFdy(vPos)));
  float lit = clamp(0.5 + 0.77 * dot(normal, normalize(vec3(-0.45, 0.6, 0.65))), 0.3, 1.35);
  lit = mix(1.0, lit, smoothstep(0.0, 0.5, sin(3.14159265 * uT)));

  vec3 styled;
  if (uLook == 0) {
    styled = (uTinted ? paint(mix(depth, luma(photo), 0.5), photo) : photo) * (0.7 + 0.4 * depth) * lit;
  } else if (uLook == 1 || uLook == 2) {
    styled = paint(mix(depth, luma(photo), 0.14), photo) * mix(1.0, lit, 0.55);
  } else if (uLook == 3) {
    float rows = mix(28.0, 90.0, uDetail);
    vec2 cells = vec2(floor(rows * uAspect / 0.58), floor(rows));
    vec2 at = vUv * cells;
    vec3 tone;
    float level;
    float edge;
    blend((floor(at) + 0.5) / cells, tone, level, edge);
    float v = sqrt(smoothstep(0.02, 0.85, mix(level, luma(tone), 0.45)));
    float index = floor(v * 14.99);
    if (abs(edge - uSweep) < 0.09) index = floor(hash(floor(at) + floor(uTime * 24.0)) * 15.0);
    vec2 inside = fract(at);
    vec2 shrink = vec2(1.0 / 15.0, 1.0);
    float glyph = textureGrad(uGlyphs, vec2((index + inside.x) / 15.0, inside.y), dFdx(at) * shrink, dFdy(at) * shrink).r;
    styled = paint(max(v, 0.55), tone * 1.4) * glyph;
    seam *= 0.4;
  } else if (uLook == 5) {
    float rows = mix(28.0, 110.0, uDetail);
    vec2 at = vUv * vec2(rows * uAspect, rows);
    vec2 line = 1.0 - smoothstep(vec2(0.0), fwidth(at) * 1.4, abs(fract(at - 0.5) - 0.5));
    styled = (paint(depth, photo) * 0.1 + paint(0.4 + 0.6 * depth, photo) * max(line.x, line.y) * (0.6 + 0.6 * depth)) * lit;
  } else {
    float at = depth * mix(10.0, 40.0, uDetail) - uTime * 0.6;
    float minor = 1.0 - smoothstep(0.0, fwidth(at) * 1.3, abs(fract(at - 0.5) - 0.5));
    float fifth = at / 5.0;
    float major = 1.0 - smoothstep(0.0, fwidth(fifth) * 2.2, abs(fract(fifth - 0.5) - 0.5));
    styled = (paint(depth, photo) * 0.18 + paint(0.6 + 0.4 * depth, photo) * max(minor * 0.8, major)) * lit;
  }
  styled += spark * seam * 0.6;

  vec3 color = uLook == 4 ? photo * (1.0 - strength) : mix(photo, styled, strength);
  outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;

const UNIFORMS = [
  "uFrom", "uTo", "uDepthFrom", "uDepthTo", "uGlyphs", "uCropFrom", "uCropTo", "uAspect", "uT", "uTime", "uSweep", "uFocal", "uRelief", "uYaw", "uPitch", "uZoom", "uGrid", "uDots", "uDotSize", "uScatter", "uLook", "uDetail", "uTint", "uTinted",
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

function guess(photo: HTMLCanvasElement) {
  const canvas = document.createElement("canvas");
  canvas.width = 48;
  canvas.height = Math.max(1, Math.round((48 * photo.height) / photo.width));
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(photo, 0, 0, canvas.width, canvas.height);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < image.data.length; i += 4) {
    const [r, g, b] = image.data.subarray(i, i + 3);
    image.data.fill(r * 0.2126 + g * 0.7152 + b * 0.0722, i, i + 3);
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

function glyphs() {
  const canvas = document.createElement("canvas");
  canvas.width = 58 * GLYPHS.length;
  canvas.height = 100;
  const context = canvas.getContext("2d")!;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#fff";
  context.font = "600 86px ui-monospace, Menlo, Consolas, monospace";
  context.textAlign = "center";
  context.textBaseline = "middle";
  [...GLYPHS].forEach((glyph, index) => context.fillText(glyph, 58 * (index + 0.5), 54));
  return canvas;
}

function upload(gl: WebGL2RenderingContext, unit: number, image: HTMLCanvasElement) {
  const texture = gl.createTexture()!;
  gl.activeTexture(unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

function createEngine(host: HTMLElement, slides: Slide[], start: number, settings: () => Settings) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", visibility: "hidden" });
  const context = canvas.getContext("webgl2", { alpha: false });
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
  gl.uniform1i(u.uDepthFrom, 3);
  gl.uniform1i(u.uDepthTo, 4);
  gl.uniform1i(u.uGlyphs, 5);
  upload(gl, gl.TEXTURE5, glyphs());
  host.append(canvas);

  const photos: (Photo | undefined)[] = slides.map(() => undefined);
  let alive = true;
  let pos = start;
  let wanted = start;
  let dir = 1;
  let active: Move | null = null;
  let tint: [number, number, number] | null = null;
  let raf = 0;

  function rest() {
    active = null;
    canvas.style.visibility = "hidden";
  }

  function draw(move: Move) {
    const from = photos[move.from]!;
    const to = photos[move.to]!;
    const { look, depth, detail } = settings();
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
    const { t } = move;
    const style = LOOKS[look];
    const points = look === "points";
    const swell = Math.sin(Math.PI * t) ** 2;
    const turn = 0.55 * depth;
    const angles = {
      orbit: [move.dir * turn * swell, turn * 0.35 * swell],
      swing: [move.dir * turn * 1.2 * Math.sin(2 * Math.PI * t) * Math.sin(Math.PI * t), turn * 0.25 * swell],
      tilt: [0, turn * 1.15 * swell],
      dolly: [0, 0],
    }[style.camera];
    const closer = { orbit: 0.28, swing: 0.28, tilt: 0.4, dolly: 0.63 }[style.camera];
    const sweep = Math.min(1, Math.max(0, (t - 0.34) / 0.34));
    [from, to].forEach((photo, unit) => {
      gl.activeTexture(gl.TEXTURE3 + unit);
      gl.bindTexture(gl.TEXTURE_2D, photo.depth);
    });
    gl.uniform1f(u.uT, t);
    gl.uniform1f(u.uTime, (t * DURATION) / 1000);
    gl.uniform1f(u.uSweep, 1.15 - sweep * sweep * (3 - 2 * sweep) * 1.3);
    gl.uniform1f(u.uFocal, FOCAL);
    gl.uniform1f(u.uRelief, 1.05 * depth * swell * (style.camera === "dolly" ? 1.4 : 1));
    gl.uniform1f(u.uYaw, angles[0]);
    gl.uniform1f(u.uPitch, angles[1]);
    gl.uniform1f(u.uZoom, 1 + closer * depth * swell);
    gl.uniform1i(u.uLook, style.id);
    gl.uniform1f(u.uDetail, detail);
    gl.uniform3f(u.uTint, ...(tint ?? [1, 1, 1]));
    gl.uniform1i(u.uTinted, tint ? 1 : 0);

    const columns = Math.round(Math.sqrt(60000 * aspect));
    const rows = Math.round(columns / aspect);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(u.uDots, 0);
    gl.uniform2i(u.uGrid, columns, rows);
    gl.drawArrays(gl.TRIANGLES, 0, columns * rows * 6);
    if (!points) return;

    const across = Math.round(Math.sqrt(aspect * (8000 + 40000 * detail)));
    const down = Math.round(across / aspect);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1i(u.uDots, 1);
    gl.uniform2i(u.uGrid, across, down);
    gl.uniform1f(u.uDotSize, (height / down) * 0.9);
    gl.uniform1f(u.uScatter, 0.18 * depth * swell * swell);
    gl.drawArrays(gl.POINTS, 0, across * down);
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
    const { color, look } = settings();
    const shade = color ?? LOOKS[look].color;
    tint = shade ? rgb(host, shade) : null;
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

  slides.forEach(async ({ src, depth }, index) => {
    const image = await load(src).catch(() => null);
    if (!image) return;
    const map = (depth && (await load(depth).catch(() => null))) || guess(image);
    if (!alive || gl.isContextLost()) return;
    photos[index] = {
      texture: upload(gl, gl.TEXTURE2, image),
      depth: upload(gl, gl.TEXTURE2, map),
      aspect: image.width / image.height,
    };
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

export type DepthCarouselProps = {
  slides: Slide[];
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  autoplay?: number;
  speed?: number;
  controls?: boolean;
  label?: string;
  aspect?: number;
  look?: Look;
  color?: string;
  depth?: number;
  detail?: number;
  className?: string;
};

export function DepthCarousel({
  slides,
  index,
  defaultIndex = 0,
  onIndexChange,
  autoplay = 0,
  speed = 1,
  controls = true,
  label = "Photos",
  aspect = 1.5,
  look = "relief",
  color,
  depth = 0.7,
  detail = 0.5,
  className,
}: DepthCarouselProps) {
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

  const latest = useRef({ current, select, settings: { speed, look, color, depth, detail } });
  useLayoutEffect(() => {
    latest.current = { current, select, settings: { speed, look, color, depth, detail } };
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
