"use client";

import { type ComponentProps, type FormEvent, type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, Eye, EyeOff, LoaderCircle } from "lucide-react";

import { cn } from "@/lib/utils";

const BUILD_TIME = 1700;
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
uniform float pixel;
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
  float cover = 1.0 - smoothstep(1.0 - 1.5 * pixel, 1.0, length(point));
  if (cover <= 0.0) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec2 square = floor(gl_FragCoord.xy / cell);
  vec2 center = (square + 0.5) * cell * pixel - 1.0;
  float dither = mix(threshold(square), hash(square + beat), unrest * 0.65);
  float depth = melt.z + dot(center, melt.xy) * 0.75 + unrest * 1.6;
  vec3 color = depth < dither ? paint(point, dither, 0.0) : paint(center, dither, 1.0);
  gl_FragColor = vec4(color * cover, cover);
}
`;

const UNIFORMS = [
  "colors", "seed", "fold", "melt", "style", "unrest", "beat", "pixel", "cell",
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
    ) {
      const size = Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio, 2));
      if (!ready || size === 0) return;
      if (Math.min(surface.width, surface.height) < size) surface.width = surface.height = size;
      const unrest = (1 - progress) ** 2;
      const coarse = 2 ** Math.max(0, Math.ceil(3 - progress * 5));
      gl.viewport(0, 0, size, size);
      gl.uniform3fv(uniforms.colors, values.slice(0, 12));
      gl.uniform3f(uniforms.seed, values[12], values[13], values[14] + unrest * 1.4);
      gl.uniform3f(uniforms.fold, values[15], values[16], values[17]);
      gl.uniform3f(uniforms.melt, values[18], values[19], values[20]);
      gl.uniform1f(uniforms.style, style);
      gl.uniform1f(uniforms.unrest, unrest);
      gl.uniform1f(uniforms.beat, Math.floor(progress * 24));
      gl.uniform1f(uniforms.pixel, 2 / size);
      gl.uniform1f(uniforms.cell, Math.max(2, Math.round(size / values[21])) * coarse);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (canvas.width !== size) canvas.width = canvas.height = size;
      context.clearRect(0, 0, size, size);
      context.drawImage(surface, 0, surface.height - size, size, size, 0, 0, size, size);
    },
  };
}

let shared: ReturnType<typeof createRenderer> | undefined;

function LiveAvatar({ seed, clarity, className }: { seed: string; clarity: number; className?: string }) {
  const look = useMemo(() => createLook(seed), [seed]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef({ look, from: look.values, values: look.values, mix: 1, progress: 0 });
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
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const now = state.current;
    let last = performance.now();
    let frame = 0;

    if (now.look !== look) {
      now.look = look;
      now.from = now.values;
      now.mix = 0;
      now.progress = 0;
    }
    if (still) {
      now.mix = 1;
      now.progress = clarity;
    }

    const paint = () => {
      const blend = 1 - (1 - now.mix) ** 3;
      now.values =
        now.mix === 1 ? look.values : look.values.map((value, i) => now.from[i] + (value - now.from[i]) * blend);
      draw(element, context, { values: now.values, style: look.style, progress: now.progress });
    };
    const tick = (time: number) => {
      const step = Math.max(0, time - last) / BUILD_TIME;
      last = time;
      now.mix = Math.min(1, now.mix + step);
      now.progress =
        now.progress < clarity ? Math.min(clarity, now.progress + step) : Math.max(clarity, now.progress - step * 2.5);
      paint();
      if (now.mix < 1 || now.progress !== clarity) frame = requestAnimationFrame(tick);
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
  }, [look, clarity]);

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      style={plain ? { background: look.css } : undefined}
      className={cn("block aspect-square rounded-full", className)}
    />
  );
}

export type SignupDetails = { name: string; email: string; password: string };

export type SignupFormProps = {
  onSubmit: (details: SignupDetails) => Promise<unknown> | void;
  title?: string;
  description?: string;
  submitLabel?: string;
  pendingLabel?: string;
  successMessage?: string;
  minPassword?: number;
  footer?: ReactNode;
  className?: string;
};

const buttonClass = cn(
  "relative inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border px-5 text-sm font-medium text-primary-foreground outline-none select-none",
  "[--shade:60%] [--shine:18%] [--tone:var(--primary)] dark:[--shade:7%] dark:[--shine:90%]",
  "border-[color-mix(in_oklab,var(--tone),black_18%)] bg-(--tone) bg-linear-to-b from-[color-mix(in_oklab,var(--tone),white_12%)] via-(--tone) to-[color-mix(in_oklab,var(--tone),black_var(--shade))]",
  "shadow-[0_1px_1px_rgb(0_0_0/0.08),0_2px_6px_rgb(0_0_0/0.16),inset_0_1px_0_rgb(255_255_255/var(--shine))] active:shadow-[0_1px_1px_rgb(0_0_0/0.1),0_1px_2px_rgb(0_0_0/0.12),inset_0_1px_0_rgb(255_255_255/var(--shine))]",
  "transition-[filter,translate,scale,box-shadow] duration-150 ease-out hover:brightness-105 active:translate-y-px active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:translate-y-0 motion-reduce:active:scale-100",
  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card aria-busy:pointer-events-none",
);

type Field = keyof SignupDetails;

const EMPTY: SignupDetails = { name: "", email: "", password: "" };
const FIELDS: Field[] = ["name", "email", "password"];

export function SignupForm({
  onSubmit,
  title = "Create your account",
  description = "Type your name to meet your avatar.",
  submitLabel = "Create account",
  pendingLabel = "Creating account",
  successMessage = "Your account is ready.",
  minPassword = 8,
  footer,
  className,
}: SignupFormProps) {
  const [details, setDetails] = useState(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [failure, setFailure] = useState("");
  const [status, setStatus] = useState<"idle" | "pending" | "done">("idle");
  const [hiding, setHiding] = useState(false);
  const [visible, setVisible] = useState(false);
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const done = useRef<HTMLHeadingElement>(null);

  const name = details.name.trim();
  const pending = status === "pending";
  const clarity = pending ? 0.15 : status === "idle" && hiding && !visible ? 0.35 : 1;

  useEffect(() => {
    if (status === "done") done.current?.focus();
  }, [status]);

  function check(field: Field, value: string) {
    if (field === "name") return value.trim() ? "" : "Enter your name.";
    if (field === "email") {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? "" : "Enter an email address, such as you@example.com.";
    }
    return value.length >= minPassword ? "" : `Use at least ${minPassword} characters.`;
  }

  function change(field: Field, value: string) {
    setDetails((current) => ({ ...current, [field]: value }));
    setErrors((current) => (current[field] ? { ...current, [field]: check(field, value) } : current));
    setFailure("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const found = Object.fromEntries(FIELDS.map((field) => [field, check(field, details[field])]));
    setErrors(found);
    const first = FIELDS.find((field) => found[field]);
    if (first) {
      form.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setStatus("pending");
    setFailure("");
    try {
      await onSubmit({ name, email: details.email.trim(), password: details.password });
      setDetails((current) => ({ ...current, password: "" }));
      setStatus("done");
    } catch (reason) {
      setFailure(reason instanceof Error ? reason.message : "Could not create your account. Try again.");
      setStatus("idle");
    }
  }

  const field = (key: Field, label: string, more: ComponentProps<"input">, after?: ReactNode) => (
    <div className="grid gap-1.5">
      <label htmlFor={`${id}-${key}`} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={`${id}-${key}`}
          name={key}
          value={details[key]}
          onChange={(event) => change(key, event.target.value)}
          readOnly={pending}
          required
          aria-invalid={errors[key] ? true : undefined}
          aria-describedby={errors[key] || key === "password" ? `${id}-${key}-note` : undefined}
          className={cn(
            "h-11 w-full rounded-xl border bg-transparent px-3.5 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive sm:text-sm",
            after && "pr-12",
          )}
          {...more}
        />
        {after}
      </div>
      {errors[key] ? (
        <p id={`${id}-${key}-note`} className="text-xs text-destructive">
          {errors[key]}
        </p>
      ) : key === "password" ? (
        <p id={`${id}-${key}-note`} className="flex items-center gap-1 text-xs text-muted-foreground">
          {details.password.length >= minPassword && <Check aria-hidden="true" className="size-3.5" />}
          At least {minPassword} characters
        </p>
      ) : null}
    </div>
  );

  return (
    <section
      aria-labelledby={`${id}-title`}
      className={cn("w-full max-w-sm rounded-3xl border bg-card p-6 text-card-foreground shadow-sm sm:p-8", className)}
    >
      <div className="grid justify-items-center text-center">
        <LiveAvatar
          seed={details.name}
          clarity={clarity}
          className={cn(
            "w-28 transition-[filter,opacity] duration-500 motion-reduce:transition-none",
            !name && "opacity-45 grayscale",
          )}
        />
        <h2
          id={`${id}-title`}
          ref={done}
          tabIndex={-1}
          className="mt-5 max-w-full text-xl font-semibold tracking-tight text-balance break-words outline-none"
        >
          {status === "done" ? `Welcome, ${name}` : title}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{status === "done" ? successMessage : description}</p>
      </div>

      {status !== "done" && (
        <form ref={form} noValidate onSubmit={submit} className="mt-6 grid gap-4">
          {field("name", "Name", { autoComplete: "name", maxLength: 40 })}
          {field("email", "Email", { type: "email", autoComplete: "email", autoCapitalize: "none", spellCheck: false })}
          {field(
            "password",
            "Password",
            {
              type: visible ? "text" : "password",
              autoComplete: "new-password",
              autoCapitalize: "none",
              spellCheck: false,
              onFocus: () => setHiding(true),
              onBlur: () => setHiding(false),
            },
            <button
              type="button"
              aria-label="Show password"
              aria-pressed={visible}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => setVisible(!visible)}
              className="absolute inset-y-0 right-0 grid w-11 cursor-pointer place-items-center rounded-xl text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {visible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
            </button>,
          )}
          <p role="alert" className="text-sm text-destructive empty:hidden">
            {failure}
          </p>
          <button
            type="submit"
            aria-disabled={pending || undefined}
            aria-busy={pending || undefined}
            className={cn(buttonClass, "mt-1")}
          >
            {pending && <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
            {pending ? pendingLabel : submitLabel}
          </button>
          {footer && <div className="text-center text-sm text-muted-foreground">{footer}</div>}
        </form>
      )}
    </section>
  );
}
