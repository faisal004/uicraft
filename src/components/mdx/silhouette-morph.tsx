"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

// Silhouette Morph: the frame closes in around each photo's subject, the subject turns into a flat silhouette, and
// that silhouette melts straight into the next subject's shape (no shrinking to a dot) before the new photo fills
// back in and slowly opens out. Every shape is a signed distance field built from the subject's mask, so the morph
// is a blend of two fields, drawn at matching sizes so they overlap, rounded and swelled a little in the middle so
// the in-between stays one soft blob.
//
// Assets: public/assets/silhouette-morph/<name>.webp (the photo) and <name>-mask.png (white subject on black).

type Slide = { name: string; alt: string };
type Shot = {
  photo: HTMLCanvasElement;
  /** Signed distance to the subject's outline in mask pixels, negative inside. */
  field: Float32Array;
  fw: number;
  fh: number;
  /** The subject's centre as fractions of the photo, and the square root of its area as a fraction of the width. */
  center: [number, number];
  size: number;
  /** The farthest any point of the photo lies outside the subject, as a fraction of the width. */
  far: number;
  aspect: number;
};
type Move = { from: number; to: number; t: number; last: number };
type Rect = [number, number, number, number];
type Settings = typeof DEFAULTS;

const SLIDES: Slide[] = [
  { name: "street-walker", alt: "A young man in a white T-shirt walking down a sunny street past a bicycle" },
  { name: "wall-cat", alt: "A black and white cat lying in front of a blue and yellow wall" },
  { name: "skateboarder", alt: "A skateboarder mid-jump on a sunny street" },
  { name: "street-dog", alt: "A tan dog sitting alert on a city street" },
  { name: "guitarist", alt: "A woman playing an acoustic guitar beside a stream" },
  { name: "motorcycle", alt: "A silver sports motorcycle parked on a city street" },
];
const SRC = (name: string) => `/assets/silhouette-morph/${name}.webp`;
const MASK = (name: string) => `/assets/silhouette-morph/${name}-mask.png`;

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
  paper: "#efebe2",
  frame: 0.84,
  corner: 0.025,
};

const PHOTO_SIDE = 1400;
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
uniform vec3 uPaper;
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

// Distance to a rounded rectangle (x, y, width, height), negative inside.
float roundRect(vec2 p, vec4 r, float radius) {
  vec2 h = r.zw * 0.5;
  vec2 q = abs(p - r.xy - h) - (h - radius);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

// Distance to a shot's subject at screen point p, the photo laid out in rect r, k screen pixels per mask pixel.
// Past the photo's edge the subject is cut off flat, as it is in the picture.
float subject(sampler2D field, vec4 r, float k, vec2 p) {
  vec2 uv = (p - r.xy) / r.zw;
  vec2 c = clamp(uv, 0.0, 1.0);
  float d = texture(field, c).r * k + length((uv - c) * r.zw);
  return max(d, roundRect(p, r, 0.0));
}

// The same, averaged over a ring of radius blur: rounds off thin parts such as legs and handlebars.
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
    // One shot: its subject grown by uReach (with a wobbling edge), kept inside the photo's frame.
    float g = subject(uFieldA, uRectA, uUnit.x, p);
    float wob = fbm(p / (m * 0.16) + uSeed * 17.0) * uWobble * min(uReach, m * 0.35) * 0.9;
    d = max(g - uReach - wob, roundRect(p, uRectA, uCorner));
    vec3 photo = texture(uPhoto, clamp((p - uRectA.xy) / uRectA.zw, 0.0, 1.0)).rgb;
    // The picture comes back from the middle of the subject out to its outline (and leaves edges first), over a
    // soft band, so the silhouette comes to life rather than switching at once.
    float depth = clamp(-g / (m * 0.1), 0.0, 1.0);
    float life = smoothstep(0.0, 1.0, ((1.0 - uTint) * 1.5 - (1.0 - depth)) / 0.5);
    ink = mix(uInk, photo, life);
  } else {
    // The morph: both subjects with their centres on the anchor, at matching sizes, their fields blended.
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
  outColor = vec4(mix(uPaper, ink, alpha), 1.0);
}`;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const x = clamp01((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};
/** Smootherstep: starts and ends at rest with no snap, fastest in the middle. */
const glide = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
const mod = (n: number, m: number) => ((n % m) + m) % m;
const rgb = (hex: string) => {
  const n = parseInt(hex.replace("#", "").slice(0, 6), 16) || 0;
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] as const;
};

function timeline(s: Settings) {
  const morphAt = s.close;
  const fillAt = morphAt + s.morph;
  // The frame starts opening out partway through the colour fill, so the two blend into each other.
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

/** Squared distance transform (Felzenszwalb–Huttenlocher), in place: 0 on the feature, 1e12 elsewhere. */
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
  image.src = src;
  await image.decode();
  return image;
}

async function load(slide: Slide): Promise<Shot> {
  const [image, mask] = await Promise.all([decode(SRC(slide.name)), decode(MASK(slide.name))]);
  const scale = Math.min(1, PHOTO_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
  const photo = document.createElement("canvas");
  photo.width = Math.round(image.naturalWidth * scale);
  photo.height = Math.round(image.naturalHeight * scale);
  photo.getContext("2d")!.drawImage(image, 0, 0, photo.width, photo.height);

  const fw = mask.naturalWidth;
  const fh = mask.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = fw;
  canvas.height = fh;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(mask, 0, 0);
  const px = ctx.getImageData(0, 0, fw, fh).data;
  const outside = new Float64Array(fw * fh);
  const inside = new Float64Array(fw * fh);
  let n = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < fw * fh; i++) {
    const on = px[i * 4] > 127;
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
    aspect: fw / fh,
  };
}

function createMorph(host: HTMLElement, s: Settings, reserve: number, motion: number, onIndex: (index: number) => void, onFail: () => void) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", display: "block", opacity: "0", transition: "opacity 0.4s" });
  host.prepend(canvas);
  const context = canvas.getContext("webgl2", { antialias: false });
  if (!context) {
    canvas.remove();
    queueMicrotask(onFail);
    return { go() {}, resize() {}, refresh() {}, dispose() {} };
  }
  const gl = context;
  const program = compile(gl);
  const u = (name: string) => gl.getUniformLocation(program, name);
  const empty = gl.createVertexArray();
  const photos = SLIDES.map(() => gl.createTexture()!);
  const fields = SLIDES.map(() => gl.createTexture()!);

  let shots: Shot[] = [];
  let view = { w: 0, h: 0, dpr: 1 };
  let pos = 0;
  let move: Move | null = null;
  let queued = 0;
  let raf = 0;
  let alive = true;

  const schedule = () => {
    if (!raf && alive) raf = requestAnimationFrame(render);
  };

  /** Where a photo sits: centred, as large as fits in the frame share of the stage above the controls. */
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
        if (queued) {
          const next = queued;
          queued = 0;
          go(next);
        }
      }
    }
    const line = timeline(s);
    const t = move ? move.t : line.total;
    const a = move ? mod(move.from, SLIDES.length) : mod(pos, SLIDES.length);
    const b = move ? mod(move.to, SLIDES.length) : a;
    const ra = rectOf(a);
    const rb = rectOf(b);
    const m = Math.min(view.w, view.h);
    const centerOf = (r: Rect, shot: Shot): [number, number] => [r[0] + shot.center[0] * r[2], r[1] + shot.center[1] * r[3]];
    const reachOf = (r: Rect, shot: Shot) => shot.far * r[2] + m * 0.2;

    // Which shot is on its own (the outgoing one closing in, or the incoming one filling and opening out).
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
      // Both subjects drawn at the same size all the way (A's size growing into B's), sliding from A's place to B's.
      const w = glide(clamp01((t - line.morphAt) / s.morph));
      const ca = centerOf(ra, shots[a]);
      const cb = centerOf(rb, shots[b]);
      const ratio = Math.min(2.5, Math.max(0.4, (shots[b].size * rb[2]) / (shots[a].size * ra[2])));
      morph = w;
      anchor = [ca[0] + (cb[0] - ca[0]) * w, ca[1] + (cb[1] - ca[1]) * w];
      size = [ratio ** w, (1 / ratio) ** (1 - w)];
    } else if (move) {
      tint = 1 - glide(clamp01((t - line.fillAt) / Math.max(s.fill, 1)));
      // The rest of the photo opens out slowly with an even ease, at its own pace.
      const r = clamp01((t - line.revealAt) / Math.max(s.reveal, 1));
      reach = reachOf(rb, shots[b]) * (0.5 - 0.5 * Math.cos(Math.PI * r));
    }

    const ink = rgb(s.ink);
    const paper = rgb(s.paper);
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
    gl.uniform3f(u("uPaper"), ...paper);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (move) schedule();
  }

  function go(dir: number) {
    if (!shots.length) return;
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
    move = { from: pos, to: pos + dir, t: 0, last: performance.now() };
    onIndex(mod(move.to, SLIDES.length));
    schedule();
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    view = { w: box.width, h: box.height, dpr };
    canvas.width = Math.max(1, Math.round(box.width * dpr));
    canvas.height = Math.max(1, Math.round(box.height * dpr));
    if (!raf) render(performance.now());
  }

  Promise.all(SLIDES.map(load)).then((list) => {
    if (!alive) return;
    shots = list;
    list.forEach((shot, index) => {
      upload(photos[index], () => {
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shot.photo);
      });
      // R16F is always filterable in WebGL2, so the field is read smoothly between mask pixels.
      upload(fields[index], () => {
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, shot.fw, shot.fh, 0, gl.RED, gl.FLOAT, shot.field);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      });
    });
    canvas.style.opacity = "1";
    schedule();
  }).catch(onFail);

  return {
    go,
    resize,
    refresh: schedule,
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}

export function SilhouetteMorph({ thumbnail = false }: { thumbnail?: boolean }) {
  const stage = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  const engine = useRef<ReturnType<typeof createMorph> | null>(null);
  const settings = useRef<Settings>({ ...DEFAULTS });
  const press = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState(0);
  const [plain, setPlain] = useState(false);

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1;
    let morph: ReturnType<typeof createMorph>;
    try {
      morph = createMorph(stage.current!, settings.current, thumbnail ? 0 : CONTROLS, motion, setIndex, () => setPlain(true));
    } catch {
      queueMicrotask(() => setPlain(true));
      return;
    }
    engine.current = morph;
    const observer = new ResizeObserver(() => morph.resize());
    observer.observe(stage.current!);
    const timer = thumbnail && motion ? window.setInterval(() => morph.go(1), 4200) : 0;
    return () => {
      observer.disconnect();
      window.clearInterval(timer);
      morph.dispose();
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
      const pane = new Pane({ container: paneRef.current, title: "Silhouette morph", expanded: window.innerWidth >= 640 });

      const play = pane.addFolder({ title: "Playback" });
      play.addBinding(s, "speed", { label: "Speed", min: 0.05, max: 3, step: 0.05 });
      play.addButton({ title: "← Previous" }).on("click", () => engine.current?.go(-1));
      play.addButton({ title: "Next →" }).on("click", () => engine.current?.go(1));

      const timing = pane.addFolder({ title: "Timing" });
      timing.addBinding(s, "close", { label: "Close in", min: 150, max: 2000, step: 10 });
      timing.addBinding(s, "morph", { label: "Morph", min: 200, max: 3000, step: 10 });
      timing.addBinding(s, "fill", { label: "Colour fill", min: 50, max: 1500, step: 10 });
      timing.addBinding(s, "reveal", { label: "Photo reveal", min: 150, max: 4000, step: 10 });

      const shape = pane.addFolder({ title: "Shape" });
      shape.addBinding(s, "round", { label: "Rounding", min: 0, max: 0.1, step: 0.001 });
      shape.addBinding(s, "swell", { label: "Swell", min: 0, max: 0.08, step: 0.001 });
      shape.addBinding(s, "wobble", { label: "Edge wobble", min: 0, max: 1.5, step: 0.05 });

      const look = pane.addFolder({ title: "Look", expanded: false });
      look.addBinding(s, "ink", { label: "Silhouette" });
      look.addBinding(s, "paper", { label: "Paper" });
      look.addBinding(s, "frame", { label: "Photo size", min: 0.4, max: 1, step: 0.01 });
      look.addBinding(s, "corner", { label: "Corner", min: 0, max: 0.2, step: 0.005 });

      pane.addButton({ title: "Copy settings" }).on("click", () => navigator.clipboard?.writeText(JSON.stringify(s, null, 2)));
      pane.addButton({ title: "Reset" }).on("click", () => {
        Object.assign(s, DEFAULTS);
        pane.refresh();
        engine.current?.resize();
      });
      pane.on("change", () => {
        engine.current?.resize();
      });

      dispose = () => pane.dispose();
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
    step(e.clientX - box.left < box.width / 2 ? -1 : 1);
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
      style={{ position: "relative", width: "100%", background: DEFAULTS.paper, color: "#1c1b18", ...(thumbnail ? { aspectRatio: "4 / 3" } : { minHeight: 560 }) }}
    >
      <style>{`
        .silhouette-morph:focus-visible { outline: 2px solid currentColor; outline-offset: -6px; }
        .silhouette-morph-bar { position: absolute; left: 50%; bottom: 22px; transform: translateX(-50%); display: flex; align-items: center; gap: 4px; padding: 5px; border-radius: 999px; background: #1c1b18; box-shadow: 0 1px 0 rgb(255 255 255 / 0.08) inset, 0 12px 32px -10px rgb(28 27 24 / 0.5), 0 2px 6px rgb(28 27 24 / 0.18); }
        .silhouette-morph-arrow { display: grid; place-items: center; width: 42px; height: 42px; border: 0; border-radius: 999px; background: rgb(255 255 255 / 0.08); color: #efebe2; cursor: pointer; transition: background 160ms ease, transform 160ms cubic-bezier(0.3, 1.6, 0.5, 1); }
        .silhouette-morph-arrow:hover { background: rgb(255 255 255 / 0.16); }
        .silhouette-morph-arrow:active { transform: scale(0.88); }
        .silhouette-morph-arrow:focus-visible, .silhouette-morph-dot:focus-visible { outline: 2px solid #efebe2; outline-offset: 2px; }
        .silhouette-morph-dots { display: flex; align-items: center; gap: 6px; padding: 0 12px; }
        .silhouette-morph-dot { width: 8px; height: 8px; padding: 0; border: 0; border-radius: 999px; background: #efebe2; cursor: pointer; opacity: 0.4; transition: width 420ms cubic-bezier(0.3, 1.5, 0.5, 1), opacity 200ms ease, background 200ms ease; }
        .silhouette-morph-dot:hover { opacity: 0.75; }
        .silhouette-morph-dot[aria-current="true"] { width: 26px; opacity: 1; background: #3cc46a; }
        @media (prefers-reduced-motion: reduce) { .silhouette-morph-arrow, .silhouette-morph-dot { transition: none; } }
      `}</style>
      <div
        ref={stage}
        className="silhouette-morph"
        role="region"
        aria-roledescription="carousel"
        aria-label="Street photos"
        tabIndex={thumbnail ? -1 : 0}
        onKeyDown={thumbnail ? undefined : onKeyDown}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (press.current = null)}
        style={{ position: "absolute", inset: 0, touchAction: "pan-y", userSelect: "none", cursor: thumbnail ? "default" : "pointer" }}
      >
        {plain && (
          <img
            src={SRC(SLIDES[index].name)}
            alt=""
            draggable={false}
            style={{
              position: "absolute", left: "50%", top: thumbnail ? "50%" : `calc(50% - ${CONTROLS / 2}px)`, transform: "translate(-50%, -50%)",
              maxWidth: "84%", maxHeight: `calc(84% - ${thumbnail ? 0 : CONTROLS}px)`,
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
          <div className="silhouette-morph-bar">
            <button type="button" className="silhouette-morph-arrow" aria-label="Previous photo" onClick={() => step(-1)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
            </button>
            <div className="silhouette-morph-dots">
              {SLIDES.map((slide, n) => (
                <button
                  key={slide.name}
                  type="button"
                  className="silhouette-morph-dot"
                  aria-label={`Photo ${n + 1}`}
                  aria-current={n === index}
                  onClick={() => n !== index && step(n - index)}
                />
              ))}
            </div>
            <button type="button" className="silhouette-morph-arrow" aria-label="Next photo" onClick={() => step(1)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
