"use client";

import { type ComponentProps, type FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, Download, Link2, LoaderCircle, MapPin, Pencil, Plus } from "lucide-react";

import { cn } from "@/lib/utils";

const BUILD_TIME = 1700;
const PNG_SIZE = 1024;
const DITHERS = ["bayer", "fine", "dots", "lines", "weave", "grain"];

const VERTEX = `
attribute vec2 position;
varying vec2 point;
void main() {
  point = position;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const FRAGMENT = `
precision highp float;
varying vec2 point;
uniform vec3 colors[4];
uniform vec2 pixel;
uniform vec2 view;
uniform float round;
uniform float cell;
uniform vec3 seed;
uniform vec3 fold;
uniform vec3 melt;
uniform float style;
uniform float unrest;
uniform float beat;

vec4 permute(vec4 x) { return mod((x * 34.0 + 1.0) * x, 289.0); }

float noise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g, l.zxy);
  vec3 i2 = max(g, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - 0.5;
  i = mod(i, 289.0);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  vec4 j = p - 49.0 * floor(p / 49.0);
  vec4 a = floor(j / 7.0);
  vec4 x = (a * 2.0 + 0.5) / 7.0 - 1.0;
  vec4 y = (floor(j - 7.0 * a) * 2.0 + 0.5) / 7.0 - 1.0;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 g0 = vec3(a0.xy, h.x);
  vec3 g1 = vec3(a0.zw, h.y);
  vec3 g2 = vec3(a1.xy, h.z);
  vec3 g3 = vec3(a1.zw, h.w);
  vec4 norm = 1.792843 - 0.853735 * vec4(dot(g0, g0), dot(g1, g1), dot(g2, g2), dot(g3, g3));
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m *= m;
  return 42.0 * dot(m * m, vec4(dot(g0 * norm.x, x0), dot(g1 * norm.y, x1), dot(g2 * norm.z, x2), dot(g3 * norm.w, x3)));
}

vec4 silk(vec3 p) {
  vec3 at = p * fold.x + seed;
  vec3 q = vec3(
    noise(at),
    noise(at + vec3(5.2, 1.3, 0.0)),
    noise(at + vec3(0.0, 9.1, 2.8))
  );
  float n = noise(at * 0.8 + q * fold.y);
  float fold = 0.5 + 0.5 * sin(n * fold.z + q.x * 2.4);
  return vec4(q, fold);
}

vec3 toRgb(vec3 lab) {
  float l = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
  l = l * l * l;
  m = m * m * m;
  s = s * s * s;
  vec3 linear = clamp(vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  ), 0.0, 1.0);
  return mix(linear * 12.92, 1.055 * pow(linear, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, linear));
}

float hash(vec2 at) {
  return fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453);
}

float quad(vec2 at) {
  vec2 bit = mod(at, 2.0);
  return mod(2.0 * bit.x + 3.0 * bit.y, 4.0);
}

float threshold(vec2 at) {
  if (style < 0.5) return (4.0 * quad(at) + quad(floor(at / 2.0)) + 0.5) / 16.0;
  if (style < 1.5) return (16.0 * quad(at) + 4.0 * quad(floor(at / 2.0)) + quad(floor(at / 4.0)) + 0.5) / 64.0;
  if (style < 2.5) return 0.5 + 0.24 * (cos((at.x + at.y) * 0.7854) + cos((at.x - at.y) * 0.7854));
  if (style < 3.5) return (mod(at.x + at.y, 5.0) + 0.5) / 5.0;
  if (style < 4.5) return (mod(at.x, 2.0) < 0.5 ? mod(at.y, 4.0) + 0.25 : mod(at.y + 2.0, 4.0) + 0.75) / 4.0;
  return 0.04 + 0.92 * hash(at);
}

vec3 paint(vec2 at, float dither, float hard) {
  float rho = min(length(at), 0.995);
  vec3 normal = vec3(normalize(at + 0.00001) * rho, sqrt(1.0 - rho * rho));

  vec4 here = silk(normal);
  vec2 nudge = vec2(0.03, 0.0);
  vec3 slope = vec3(
    silk(normal + nudge.xyy).w,
    silk(normal + nudge.yxy).w,
    silk(normal + nudge.yyx).w
  ) - here.w;
  vec3 surface = normalize(normal - (slope - normal * dot(slope, normal)) * 3.2);

  vec3 light = normalize(vec3(-0.45, 0.65, 0.75));
  vec3 halfway = normalize(light + vec3(0.0, 0.0, 1.0));
  float lit = 0.5 + 0.5 * dot(surface, light);
  float shine = max(dot(surface, halfway), 0.0);

  vec4 blend = vec4(
    smoothstep(-0.1, 0.85, here.w),
    smoothstep(-0.15, 0.6, here.x + 0.25 * normal.y),
    smoothstep(0.1, 0.8, here.y) * here.w * 0.85,
    smoothstep(0.62, 0.12, lit)
  );
  float gloss = pow(shine, 60.0) * 0.8 + pow(shine, 12.0) * 0.3;
  blend = mix(blend, step(dither, blend), hard);
  gloss = mix(gloss, step(dither, gloss), hard);

  vec3 lab = mix(colors[0], colors[1], blend.x);
  lab = mix(lab, colors[2], blend.y);
  lab = mix(lab, colors[3], blend.z);
  lab = mix(lab, colors[0] * vec3(0.62, 0.9, 0.9), blend.w * 0.85);
  lab = mix(lab, vec3(0.985, colors[3].yz * 0.3), gloss);
  return toRgb(lab);
}

void main() {
  float cover = 1.0 - round * smoothstep(1.0 - 1.5 * pixel.x, 1.0, length(point));
  if (cover <= 0.0) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec2 square = floor(gl_FragCoord.xy / cell);
  vec2 center = (square + 0.5) * cell * pixel - 1.0;
  float dither = mix(threshold(square), hash(square + beat), unrest * 0.65);
  float depth = melt.z + dot(center, melt.xy) * 0.75 + unrest * 1.6;
  vec3 color = depth < dither ? paint(point * view, dither, 0.0) : paint(center * view, dither, 1.0);
  gl_FragColor = vec4(color * cover, cover);
}
`;

const UNIFORMS = [
  "colors", "seed", "fold", "melt", "style", "unrest", "beat", "pixel", "view", "round", "cell",
] as const;

type Look = { values: number[]; style: number; css: string };

type Frame = { values: number[]; style: number; progress: number };

function randomFrom(seed: string) {
  let hash = 2166136261;
  for (const letter of seed.trim().toLowerCase()) {
    hash = Math.imul(hash ^ letter.codePointAt(0)!, 16777619);
  }
  return () => {
    hash = (hash + 0x6d2b79f5) | 0;
    let t = Math.imul(hash ^ (hash >>> 15), 1 | hash);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createLook(name: string): Look {
  const random = randomFrom(name);
  const between = (min: number, max: number) => min + random() * (max - min);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const hue = 155 + random() * 255;
  const way = random() > 0.5 ? 1 : -1;
  const [near, far] = pick([
    [12, 30],
    [30, 65],
    [45, 100],
    [60, 130],
    [-35, 40],
  ]);
  const second = hue + way * (near + between(-12, 12));
  const third = hue + way * (far + between(-15, 15));
  const angle = random() * Math.PI * 2;
  const glow = (h: number) => Math.max(0, Math.cos(((h - 100) * Math.PI) / 180));
  const swatches = [
    [between(0.36, 0.48), between(0.17, 0.23), hue],
    [between(0.6, 0.7) + glow(second) * 0.18, between(0.19, 0.25), second],
    [between(0.7, 0.8) + glow(third) * 0.1, between(0.15, 0.21), third],
    [between(0.92, 0.96), between(0.03, 0.07), third + way * 30],
  ];
  const colors = swatches.flatMap(([l, c, h]) => {
    const angle = (h * Math.PI) / 180;
    return [l, c * Math.cos(angle), c * Math.sin(angle)];
  });
  const [deep, mid, soft] = swatches.map(([l, c, h]) => `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${h.toFixed(1)})`);
  return {
    values: [
      ...colors,
      between(0, 9),
      between(0, 9),
      between(0, 9),
      between(0.36, 0.62),
      between(0.4, 0.8),
      between(2.8, 5),
      Math.cos(angle),
      Math.sin(angle),
      between(0.4, 0.72),
      pick([40, 48, 56, 64, 72]),
    ],
    style: Math.floor(random() * DITHERS.length),
    css: `radial-gradient(circle at 35% 25%, ${soft}, ${mid} 45%, ${deep})`,
  };
}

function createRenderer() {
  const surface = document.createElement("canvas");
  const gl = surface.getContext("webgl", { alpha: true, antialias: false, depth: false });
  if (!gl) return null;

  const restored = new Set<() => void>();
  let uniforms = {} as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  let ready = false;

  const setup = () => {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    ready = Boolean(gl.getProgramParameter(program, gl.LINK_STATUS));
    if (!ready) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    uniforms = Object.fromEntries(
      UNIFORMS.map((key) => [key, gl.getUniformLocation(program, key)]),
    ) as typeof uniforms;
  };

  surface.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    ready = false;
  });
  surface.addEventListener("webglcontextrestored", () => {
    setup();
    restored.forEach((redraw) => redraw());
  });
  setup();
  if (!ready) return null;

  return {
    restored,
    draw(
      canvas: HTMLCanvasElement,
      context: CanvasRenderingContext2D,
      { values, style, progress }: Frame,
      round: boolean,
      fixed?: number,
    ) {
      const ratio = Math.min(window.devicePixelRatio, 2);
      const width = fixed ?? Math.round(canvas.clientWidth * ratio);
      const height = fixed ?? Math.round(canvas.clientHeight * ratio);
      if (!ready || width === 0 || height === 0) return false;
      if (surface.width < width) surface.width = width;
      if (surface.height < height) surface.height = height;
      const unrest = (1 - progress) ** 2;
      const coarse = 2 ** Math.max(0, Math.ceil(3 - progress * 5));
      const cell = round ? Math.max(2, Math.round(width / values[21])) : Math.round(4 * ratio);
      gl.viewport(0, 0, width, height);
      gl.uniform3fv(uniforms.colors, values.slice(0, 12));
      gl.uniform3f(uniforms.seed, values[12], values[13], values[14] + unrest * 1.4);
      gl.uniform3f(uniforms.fold, values[15], values[16], values[17]);
      gl.uniform3f(uniforms.melt, values[18], values[19], values[20]);
      gl.uniform1f(uniforms.style, style);
      gl.uniform1f(uniforms.unrest, unrest);
      gl.uniform1f(uniforms.beat, Math.floor(progress * 24));
      gl.uniform2f(uniforms.pixel, 2 / width, 2 / height);
      gl.uniform2f(uniforms.view, round ? 1 : 0.9, round ? 1 : (0.9 * height) / width);
      gl.uniform1f(uniforms.round, round ? 1 : 0);
      gl.uniform1f(uniforms.cell, cell * coarse);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      context.clearRect(0, 0, width, height);
      context.drawImage(surface, 0, surface.height - height, width, height, 0, 0, width, height);
      return true;
    },
  };
}

let shared: ReturnType<typeof createRenderer> | undefined;

export function downloadAvatar(seed: string, filename = seed) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const { values, style } = createLook(seed);
  shared ??= createRenderer();
  if (!context || !shared?.draw(canvas, context, { values, style, progress: 1 }, true, PNG_SIZE)) return;
  canvas.toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement("a");
    const slug = filename.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
    link.href = URL.createObjectURL(blob);
    link.download = `${slug || "avatar"}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }, "image/png");
}

function useGenerated(seed: string, live: boolean, round: boolean) {
  const look = useMemo(() => createLook(seed), [seed]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef<number[]>(null);
  const [plain, setPlain] = useState(false);

  useEffect(() => {
    const element = canvas.current!;
    const context = element.getContext("2d");
    shared ??= createRenderer();
    if (!context || !shared) {
      const id = requestAnimationFrame(() => setPlain(true));
      return () => cancelAnimationFrame(id);
    }
    const { draw, restored } = shared;
    const still = !live || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const from = shown.current ?? look.values;
    const start = performance.now();
    let progress = still ? 1 : 0;
    let frame = 0;

    const paint = () => {
      const blend = 1 - (1 - progress) ** 3;
      const values =
        progress === 1 ? look.values : look.values.map((value, i) => from[i] + (value - from[i]) * blend);
      shown.current = values;
      draw(element, context, { values, style: look.style, progress }, round);
    };
    const tick = (now: number) => {
      progress = Math.min(1, Math.max(0, (now - start) / BUILD_TIME));
      paint();
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    const resize = new ResizeObserver(paint);
    paint();
    if (!still) frame = requestAnimationFrame(tick);
    resize.observe(element);
    restored.add(paint);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      restored.delete(paint);
    };
  }, [look, live, round]);

  return { canvas, style: plain ? { background: look.css } : undefined };
}

export function GradientAvatar({
  seed,
  label = "",
  live = false,
  className,
}: {
  seed: string;
  label?: string;
  live?: boolean;
  className?: string;
}) {
  const { canvas, style } = useGenerated(seed, live, true);
  return (
    <canvas
      ref={canvas}
      role={label ? "img" : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      style={style}
      className={cn("block aspect-square rounded-full", className)}
    />
  );
}

function GradientBanner({ seed, live, className }: { seed: string; live: boolean; className?: string }) {
  const { canvas, style } = useGenerated(seed, live, false);
  return <canvas ref={canvas} aria-hidden="true" style={style} className={cn("block w-full", className)} />;
}

export type Profile = {
  name: string;
  handle: string;
  bio?: string;
  location?: string;
  website?: string;
};

export type ProfileCardProps = {
  profile: Profile;
  seed?: string;
  stats?: { label: string; value: string | number }[];
  onSave?: (profile: Profile) => Promise<unknown> | void;
  following?: boolean;
  onFollow?: (following: boolean) => void;
  download?: boolean;
  live?: boolean;
  className?: string;
};

const BIO_LIMIT = 160;

const buttonClass =
  "inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 text-sm font-medium outline-none transition-[color,background-color,scale] duration-150 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:pointer-events-none disabled:opacity-60 motion-reduce:active:scale-100 [&_svg]:size-4";
const solidClass = "bg-primary text-primary-foreground hover:bg-primary/90";
const outlineClass = "border bg-card text-foreground hover:bg-muted";
const fieldClass =
  "w-full rounded-lg border bg-transparent px-3 text-base outline-none sm:text-sm placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";

function websiteLink(website: string) {
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(website) ? website : `https://${website}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return { href: url.href, text: `${url.host}${url.pathname}`.replace(/^www\.|\/$/g, "") };
  } catch {
    return null;
  }
}

export function ProfileCard({
  profile,
  seed,
  stats = [],
  onSave,
  following = false,
  onFollow,
  download = true,
  live = true,
  className,
}: ProfileCardProps) {
  const [draft, setDraft] = useState<Profile | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ field?: "name" | "handle" | "website"; message: string } | null>(null);
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);

  const editing = draft !== null;
  const shown = draft ?? profile;
  const look = seed ?? shown.name;
  const website = profile.website ? websiteLink(profile.website) : null;

  useEffect(() => {
    if (editing) form.current?.querySelector("input")?.focus();
    else if (wasEditing.current) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  function change(field: keyof Profile, value: string) {
    setDraft((current) => current && { ...current, [field]: value });
    setError(null);
  }

  function fail(field: "name" | "handle" | "website", message: string) {
    setError({ field, message });
    form.current?.querySelector<HTMLInputElement>(`[name="${field}"]`)?.focus();
  }

  function close() {
    if (saving) return;
    setDraft(null);
    setError(null);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || !onSave || saving) return;
    const next: Profile = {
      name: draft.name.trim(),
      handle: draft.handle.trim().replace(/^@+/, ""),
      bio: draft.bio?.trim(),
      location: draft.location?.trim(),
      website: draft.website?.trim(),
    };
    if (!next.name) return fail("name", "Enter your name.");
    if (!/^[\w.-]+$/.test(next.handle)) return fail("handle", "Use letters, numbers, dots, dashes or underscores.");
    if (next.website && !websiteLink(next.website)) return fail("website", "Enter a web address, such as example.com.");
    setSaving(true);
    setError(null);
    try {
      await onSave(next);
      setDraft(null);
    } catch (reason) {
      setError({ message: reason instanceof Error ? reason.message : "Could not save. Try again." });
    } finally {
      setSaving(false);
    }
  }

  const field = (name: "name" | "handle" | "location" | "website", label: string, more: ComponentProps<"input">) => (
    <div className="grid gap-1.5">
      <label htmlFor={`${id}-${name}`} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <input
        id={`${id}-${name}`}
        name={name}
        value={shown[name] ?? ""}
        onChange={(event) => change(name, event.target.value)}
        disabled={saving}
        aria-invalid={error?.field === name || undefined}
        aria-describedby={error?.field === name ? `${id}-error` : undefined}
        className={cn(fieldClass, "h-9")}
        {...more}
      />
    </div>
  );

  return (
    <article
      aria-label={`${profile.name}, profile`}
      className={cn("w-full max-w-sm overflow-hidden rounded-3xl border bg-card text-card-foreground shadow-sm", className)}
    >
      <div className="relative">
        <GradientBanner seed={look} live={live} className="h-28" />
        {download && (
          <button
            type="button"
            onClick={() => downloadAvatar(look, shown.name)}
            aria-label="Download avatar as PNG"
            title="Download avatar as PNG"
            className="absolute top-3 right-3 grid size-9 cursor-pointer place-items-center rounded-full bg-black/45 text-white outline-none backdrop-blur-md transition-[background-color,scale] duration-150 hover:bg-black/60 active:scale-95 focus-visible:ring-2 focus-visible:ring-white motion-reduce:active:scale-100"
          >
            <Download aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>

      <div className="px-5 pb-5">
        <div className="flex items-end justify-between gap-3">
          <GradientAvatar
            seed={look}
            live={live}
            label={`Avatar for ${shown.name.trim() || "this profile"}`}
            className="relative -mt-12 box-content w-24 shrink-0 border-4 border-card bg-card"
          />
          {!editing && (
            <div className="flex gap-2">
              {onFollow && (
                <button
                  type="button"
                  aria-pressed={following}
                  onClick={() => onFollow(!following)}
                  className={cn(buttonClass, following ? outlineClass : solidClass)}
                >
                  {following ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
                  {following ? "Following" : "Follow"}
                </button>
              )}
              {onSave && (
                <button
                  ref={editButton}
                  type="button"
                  onClick={() => setDraft({ ...profile })}
                  className={cn(buttonClass, outlineClass)}
                >
                  <Pencil aria-hidden="true" />
                  Edit profile
                </button>
              )}
            </div>
          )}
        </div>

        {editing ? (
          <form
            ref={form}
            noValidate
            onSubmit={save}
            onKeyDown={(event) => {
              if (event.key === "Escape") close();
            }}
            className="mt-4 grid gap-3"
          >
            <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-3">
              {field("name", "Name", { maxLength: 40, autoComplete: "name" })}
              {field("handle", "Handle", { maxLength: 30, autoComplete: "username", autoCapitalize: "none", spellCheck: false })}
            </div>
            <div className="grid gap-1.5">
              <div className="flex justify-between text-xs text-muted-foreground">
                <label htmlFor={`${id}-bio`} className="font-medium">
                  Bio
                </label>
                <span className="tabular-nums">
                  {shown.bio?.length ?? 0}/{BIO_LIMIT}
                </span>
              </div>
              <textarea
                id={`${id}-bio`}
                rows={3}
                maxLength={BIO_LIMIT}
                value={shown.bio ?? ""}
                onChange={(event) => change("bio", event.target.value)}
                disabled={saving}
                className={cn(fieldClass, "resize-none py-2 leading-6")}
              />
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-3">
              {field("location", "Location", { maxLength: 40 })}
              {field("website", "Website", { type: "url", maxLength: 100, autoComplete: "url", autoCapitalize: "none", spellCheck: false })}
            </div>
            <p id={`${id}-error`} role="alert" className="text-sm text-destructive empty:hidden">
              {error?.message}
            </p>
            <div className="mt-1 flex justify-end gap-2">
              <button type="button" onClick={close} disabled={saving} className={cn(buttonClass, outlineClass)}>
                Cancel
              </button>
              <button type="submit" disabled={saving} className={cn(buttonClass, solidClass)}>
                {saving && <LoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
                {saving ? "Saving" : "Save"}
              </button>
            </div>
          </form>
        ) : (
          <>
            <h2 className="mt-3 text-xl font-semibold tracking-tight break-words">{profile.name}</h2>
            <p className="text-sm break-all text-muted-foreground">@{profile.handle}</p>
            {profile.bio && <p className="mt-3 text-sm leading-6 text-pretty break-words">{profile.bio}</p>}
            {(profile.location || website) && (
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground [&_svg]:size-4 [&_svg]:shrink-0">
                {profile.location && (
                  <span className="flex items-center gap-1.5">
                    <MapPin aria-hidden="true" />
                    {profile.location}
                  </span>
                )}
                {website && (
                  <a
                    href={website.href}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="flex min-w-0 items-center gap-1.5 rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Link2 aria-hidden="true" />
                    <span className="truncate">{website.text}</span>
                  </a>
                )}
              </div>
            )}
            {stats.length > 0 && (
              <dl className="mt-5 flex gap-6 border-t pt-4">
                {stats.map((stat) => (
                  <div key={stat.label} className="flex flex-col-reverse">
                    <dt className="text-xs text-muted-foreground">{stat.label}</dt>
                    <dd className="text-lg font-semibold tabular-nums">{stat.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </>
        )}
      </div>
    </article>
  );
}
