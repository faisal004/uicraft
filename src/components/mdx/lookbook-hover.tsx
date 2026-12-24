"use client";

import { useEffect, useRef } from "react";

type Sweep = [number, number, number];
type Look = { photo: string; alt: string; color: string; ink: string; lines: [string, string] };

const LOOKS: Look[] = [
  { photo: "first", alt: "Woman with shoulder-length curls looking straight at the camera", color: "#d4462c", ink: "#fbeee6", lines: ["Brushed wool overshirt", "Raw linen tee"] },
  { photo: "second", alt: "Man with short dark hair and glasses looking straight at the camera", color: "#2d46c8", ink: "#e9edff", lines: ["Boxy cord jacket", "Fine-gauge knit"] },
  { photo: "third", alt: "Woman with short natural curls looking straight at the camera", color: "#1e5c45", ink: "#e3f2e9", lines: ["Waxed field coat", "Ribbed rollneck"] },
  { photo: "fourth", alt: "Older man with silver hair and a white beard", color: "#e0a526", ink: "#2b1f05", lines: ["Quilted liner", "Heavy cotton crew"] },
  { photo: "fifth", alt: "Woman with a straight black fringe looking straight at the camera", color: "#6b3aa6", ink: "#f1e9fb", lines: ["Double-face blazer", "Silk scarf"] },
  { photo: "sixth", alt: "Man with dark curls and a moustache", color: "#e9e4d6", ink: "#1b1a17", lines: ["Undyed wool coat", "Ecru cable knit"] },
];

const DURATION = 800;
const PULL = 0.75;
const GLOW = 0.2;
const TEXTURE_W = 512;
const TEXTURE_H = 640;


const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;

uniform sampler2D uPhoto;
uniform sampler2D uCard;
uniform vec2 uSize;
uniform vec3 uDirection;
uniform vec2 uRange;
uniform float uPull;
uniform float uLead;
uniform float uTrail;
uniform float uGlow;

out vec4 outColor;

float shade(vec2 uv, float lod) {
  float l = dot(textureLod(uPhoto, uv, lod).rgb, vec3(0.2126, 0.7152, 0.0722));
  return clamp((l - uRange.x) / (uRange.y - uRange.x), 0.0, 1.0);
}

float rim(float t, float edge, float w, float side) {
  float px = side * (t - edge) / w;
  float band = smoothstep(-1.0, 0.0, px) * (1.0 - smoothstep(1.0, 2.5, px));
  return band * (1.0 - smoothstep(0.0, 0.02, abs(t - edge)));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  float d = dot(uv, uDirection.xy) + uDirection.z;
  float t = mix(d, 0.5 * (shade(uv, 2.0) + shade(uv, 4.5)), uPull);
  float w = max(fwidth(t), 1e-5);

  float lead = mix(-0.01, 1.01, uLead);
  float trail = mix(-0.01, 1.01, uTrail);
  float covered = (1.0 - smoothstep(lead - 1.5 * w, lead, t)) * smoothstep(trail - 1.5 * w, trail, t);
  float glow = max(rim(t, lead, w, 1.0), rim(t, trail, w, -1.0)) * uGlow * (1.0 - covered);

  vec3 card = texture(uCard, uv).rgb;
  outColor = vec4(card * covered + vec3(1.0, 0.97, 0.92) * glow, covered + glow);
}`;

const easeOut = (p: number) => 1 - (1 - p) * (1 - p);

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

function upload(gl: WebGL2RenderingContext, unit: number, texture: WebGLTexture, source: HTMLCanvasElement, mipmaps: boolean) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (mipmaps) gl.generateMipmap(gl.TEXTURE_2D);
}

async function coverCrop(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_W;
  canvas.height = TEXTURE_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const scale = Math.max(TEXTURE_W / image.naturalWidth, TEXTURE_H / image.naturalHeight);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  ctx.drawImage(image, (TEXTURE_W - w) / 2, (TEXTURE_H - h) / 2, w, h);
  return canvas;
}

function toneRange(photo: HTMLCanvasElement): [number, number] {
  const small = document.createElement("canvas");
  small.width = 40;
  small.height = 50;
  const ctx = small.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(photo, 0, 0, small.width, small.height);
  const { data } = ctx.getImageData(0, 0, small.width, small.height);
  const tones: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    tones.push((0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255);
  }
  tones.sort((a, b) => a - b);
  return [tones[Math.floor(tones.length * 0.02)], Math.max(tones[Math.floor(tones.length * 0.98)], tones[0] + 0.05)];
}

function paintCard(paper: HTMLCanvasElement, card: HTMLElement, scale: number) {
  const box = card.getBoundingClientRect();
  paper.width = Math.max(1, Math.round(box.width * scale));
  paper.height = Math.max(1, Math.round(box.height * scale));
  const ctx = paper.getContext("2d")!;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = getComputedStyle(card).backgroundColor;
  ctx.fillRect(0, 0, box.width, box.height);
  const range = document.createRange();
  const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim();
    if (!text) continue;
    const style = getComputedStyle(node.parentElement!);
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ctx.fillStyle = style.color;
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    const m = ctx.measureText(text);
    const content = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
    ctx.fillText(text, r.left - box.left, r.top - box.top + (r.height - content) / 2 + m.fontBoundingBoxAscent);
  }
}

function sweepAlong(el: HTMLElement, dx: number, dy: number): Sweep {
  const { width, height } = el.getBoundingClientRect();
  const length = Math.hypot(dx, dy) || 1;
  const a = (dx / length) * width;
  const b = (-dy / length) * height;
  const min = Math.min(0, a, b, a + b);
  const span = Math.max(0, a, b, a + b) - min || 1;
  return [a / span, b / span, -min / span];
}

function depthIn(el: HTMLElement, sweep: Sweep, x: number, y: number) {
  const r = el.getBoundingClientRect();
  const u = Math.min(1, Math.max(0, (x - r.left) / r.width));
  const v = 1 - Math.min(1, Math.max(0, (y - r.top) / r.height));
  return sweep[0] * u + sweep[1] * v + sweep[2];
}

function inward(el: HTMLElement, x: number, y: number) {
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2 - x, r.top + r.height / 2 - y] as const;
}

const pointer = { x: 0, y: 0, vx: 0, vy: 0, time: 0 };
function track(e: PointerEvent) {
  const dx = e.clientX - pointer.x;
  const dy = e.clientY - pointer.y;
  const cap = Math.min(1, 40 / (Math.hypot(dx, dy) || 1));
  const keep = e.timeStamp - pointer.time > 100 ? 0 : 0.5;
  pointer.vx = pointer.vx * keep + dx * cap * (1 - keep);
  pointer.vy = pointer.vy * keep + dy * cap * (1 - keep);
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.time = e.timeStamp;
}

function attach(tile: HTMLElement, look: Look, motion: number) {
  const card = tile.querySelector<HTMLElement>("[data-card]")!;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false });
  if (!gl) throw new Error("WebGL2 unavailable");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", display: "block", pointerEvents: "none", visibility: "hidden" });
  tile.append(canvas);

  const program = compile(gl);
  gl.useProgram(program);
  const u = (name: string) => gl.getUniformLocation(program, name);
  const photoTexture = gl.createTexture()!;
  const cardTexture = gl.createTexture()!;
  const paper = document.createElement("canvas");
  gl.uniform1i(u("uPhoto"), 0);
  gl.uniform1i(u("uCard"), 1);
  gl.uniform1f(u("uPull"), PULL);
  gl.uniform1f(u("uGlow"), GLOW);
  gl.uniform3f(u("uDirection"), 1, 0, 0);

  const edges = { lead: 0, trail: 0 };
  const tweens: Partial<Record<"lead" | "trail", { from: number; to: number; start: number }>> = {};
  let from: Sweep | null = null;
  let shown = false;
  let ready = false;
  let frame = 0;

  const draw = () => {
    if (!ready) return;
    gl.uniform1f(u("uLead"), edges.lead);
    gl.uniform1f(u("uTrail"), edges.trail);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const settle = () => {
    if (edges.lead > 0 && edges.trail < 1) return;
    edges.lead = edges.trail = 0;
    from = null;
  };

  const tick = (now: number) => {
    frame = 0;
    for (const key of ["lead", "trail"] as const) {
      const tween = tweens[key];
      if (!tween) continue;
      const p = motion ? Math.min(1, (now - tween.start) / (DURATION * motion)) : 1;
      edges[key] = tween.from + (tween.to - tween.from) * easeOut(p);
      if (p === 1) {
        delete tweens[key];
        settle();
      }
    }
    draw();
    if (tweens.lead || tweens.trail) frame = requestAnimationFrame(tick);
  };

  const move = (key: "lead" | "trail", to: number) => {
    tweens[key] = { from: edges[key], to, start: performance.now() };
    if (!frame) frame = requestAnimationFrame(tick);
  };

  const enter = (dx: number, dy: number) => {
    shown = true;
    if (from) move("trail", 0);
    else {
      from = sweepAlong(tile, dx, dy);
      gl.uniform3f(u("uDirection"), ...from);
    }
    move("lead", 1);
  };

  const leave = (depth: number) => {
    shown = false;
    if (!from) return;
    if (depth > 0.5) move("trail", 1);
    else move("lead", 0);
  };

  const onEnter = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    const moving = Math.hypot(pointer.vx, pointer.vy) > 0.5;
    enter(...(moving ? [pointer.vx, pointer.vy] as const : inward(tile, e.clientX, e.clientY)));
  };
  const onLeave = (e: PointerEvent) => {
    if (e.pointerType === "touch" || !from) return;
    leave(depthIn(tile, from, e.clientX, e.clientY));
  };
  const onTap = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return;
    if (shown) leave(from ? depthIn(tile, from, e.clientX, e.clientY) : 1);
    else enter(...inward(tile, e.clientX, e.clientY));
  };
  const onFocus = () => tile.matches(":focus-visible") && enter(1, 0);
  const onBlur = () => shown && leave(1);

  const resize = () => {
    const { width, height } = tile.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u("uSize"), canvas.width, canvas.height);
    paintCard(paper, card, canvas.width / width);
    upload(gl, 1, cardTexture, paper, false);
    draw();
  };

  const observer = new ResizeObserver(resize);
  let alive = true;

  Promise.all([coverCrop(`/assets/portrait-morph/${look.photo}.jpg`), document.fonts.ready]).then(([photo]) => {
    if (!alive) return;
    upload(gl, 0, photoTexture, photo, true);
    gl.uniform2f(u("uRange"), ...toneRange(photo));
    ready = true;
    observer.observe(tile);
    canvas.style.visibility = "visible";
  });

  tile.addEventListener("pointerenter", onEnter);
  tile.addEventListener("pointerleave", onLeave);
  tile.addEventListener("pointerup", onTap);
  tile.addEventListener("focus", onFocus);
  tile.addEventListener("blur", onBlur);

  return () => {
    alive = false;
    cancelAnimationFrame(frame);
    observer.disconnect();
    tile.removeEventListener("pointerenter", onEnter);
    tile.removeEventListener("pointerleave", onLeave);
    tile.removeEventListener("pointerup", onTap);
    tile.removeEventListener("focus", onFocus);
    tile.removeEventListener("blur", onBlur);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    canvas.remove();
  };
}

export function LookbookHover({ thumbnail = false }: { thumbnail?: boolean }) {
  const grid = useRef<HTMLUListElement>(null);
  const looks = thumbnail ? LOOKS.slice(0, 3) : LOOKS;

  useEffect(() => {
    const looks = thumbnail ? LOOKS.slice(0, 3) : LOOKS;
    const motion = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1;
    const tiles = Array.from(grid.current?.querySelectorAll<HTMLElement>("[data-look]") ?? []);
    window.addEventListener("pointermove", track, { capture: true, passive: true });
    const cleanups: (() => void)[] = [];
    tiles.forEach((tile, i) => {
      try {
        cleanups.push(attach(tile, looks[i], motion));
      } catch {
        tile.dataset.plain = "";
      }
    });
    return () => {
      window.removeEventListener("pointermove", track, { capture: true });
      cleanups.forEach((cleanup) => cleanup());
    };
  }, [thumbnail]);

  return (
    <div className={thumbnail ? undefined : "craft-fill"} style={thumbnail ? { width: "100%" } : {
      display: "grid", placeItems: "center", padding: "clamp(14px, 3vw, 36px)", boxSizing: "border-box",
    }}>
      <style>{`
        .lookbook-card { opacity: 0; transition: opacity 0.3s; }
        [data-plain]:is(:hover, :focus-visible) .lookbook-card { opacity: 1; }
        .lookbook-grid { grid-template-columns: repeat(3, 1fr); }
        @media (max-width: 520px) { .lookbook-grid:not(.is-thumb) { grid-template-columns: repeat(2, 1fr); } }
        [data-look]:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
        @media (prefers-reduced-motion: reduce) { .lookbook-card { transition: none; } }
      `}</style>
      <ul
        ref={grid}
        className={thumbnail ? "lookbook-grid is-thumb" : "lookbook-grid"}
        style={{
          display: "grid",
          gap: thumbnail ? 6 : 10,
          width: thumbnail ? "100%" : "min(100%, 640px, calc((100svh - 6rem) * 1.15))",
          margin: 0,
          padding: 0,
          listStyle: "none",
        }}
      >
        {looks.map((look, i) => (
          <li
            key={look.photo}
            data-look=""
            tabIndex={thumbnail ? -1 : 0}
            style={{ position: "relative", aspectRatio: "4 / 5", overflow: "hidden", borderRadius: 4, background: "#111", cursor: "default", containerType: "inline-size" }}
          >
            <img
              src={`/assets/portrait-morph/${look.photo}.jpg`}
              alt={look.alt}
              draggable={false}
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }}
            />
            <div
              data-card=""
              className="lookbook-card"
              style={{
                position: "absolute", inset: 0, display: "flex", flexDirection: "column", justifyContent: "space-between",
                padding: thumbnail ? "8%" : "9% 9%", background: look.color, color: look.ink, fontSize: "clamp(9px, 7cqi, 14px)",
                lineHeight: 1.25, whiteSpace: "nowrap", pointerEvents: "none",
              }}
            >
              <div style={{ display: "grid" }}>
                <span>Look</span>
                <span style={{ fontSize: "3.2em", lineHeight: 1, fontWeight: 300, letterSpacing: "-0.03em" }}>{String(i + 1).padStart(2, "0")}</span>
              </div>
              <div style={{ display: "grid" }}>
                <span>{look.lines[0]}</span>
                <span>{look.lines[1]}</span>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
