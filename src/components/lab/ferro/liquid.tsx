"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";

export type Material = "ferro" | "mercury" | "honey" | "lava";
export type Blob = [number, number, number];
export type Spike = [number, number, number, number, number];
export type Well = [number, number, number, number];
export type Scene = {
  blobs: Blob[];
  spikes?: Spike[];
  wells?: Well[];
  glow?: number;
  glowColor?: [number, number, number];
  k?: number;
  thick?: number;
};
export type FrameFn = (dt: number, w: number, h: number, t: number) => Scene;

const MAX_B = 32, MAX_S = 48, MAX_W = 6;
const MAT: Record<Material, number> = { ferro: 0, mercury: 1, honey: 2, lava: 3 };

const VS = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes;
uniform float uDpr, uTime, uK, uThick, uGlow, uMaskOn, uMaskK;
uniform int uNB, uNS, uNW, uMat;
uniform vec3 uBlob[${MAX_B}];
uniform vec4 uSpike[${MAX_S}];
uniform float uSpikeW[${MAX_S}];
uniform vec4 uWell[${MAX_W}];
uniform vec3 uBg, uGlowCol;
uniform sampler2D uMask;

float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float sdUC(vec2 p, float r1, float r2, float h) {
  p.x = abs(p.x);
  float b = (r1 - r2) / h, a = sqrt(1.0 - b * b), k = dot(p, vec2(-b, a));
  if (k < 0.0) return length(p) - r1;
  if (k > a * h) return length(p - vec2(0.0, h)) - r2;
  return dot(p, vec2(a, b)) - r1;
}
float sdRB(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float field(vec2 p) {
  float d = 1e4;
  for (int i = 0; i < ${MAX_B}; i++) { if (i >= uNB) break; vec3 b = uBlob[i]; d = smin(d, length(p - b.xy) - b.z, uK); }
  for (int i = 0; i < ${MAX_S}; i++) {
    if (i >= uNS) break;
    vec4 s = uSpike[i];
    vec2 dir = vec2(cos(s.z), sin(s.z)), q = p - s.xy;
    q = vec2(dir.y * q.x - dir.x * q.y, dot(q, dir));
    float w = uSpikeW[i];
    d = smin(d, sdUC(q, w, 0.8, max(s.w, w + 1.0)), 7.0);
  }
  if (uMaskOn > 0.5) d = smin(d, (0.5 - texture(uMask, p / uRes).r) * uMaskK, uK);
  return d;
}
float wells(vec2 p) {
  float d = 1e4;
  for (int i = 0; i < ${MAX_W}; i++) { if (i >= uNW) break; vec4 w = uWell[i]; d = min(d, sdRB(p - w.xy, w.zw, min(w.z, w.w))); }
  return d;
}
float dome(float d) { float x = clamp(-d / uThick, 0.0, 1.0); return uThick * sqrt(1.0 - (1.0 - x) * (1.0 - x)); }
float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 c = p / uRes - 0.5;
  vec3 col = uBg * (1.04 - 0.22 * dot(c, c));
  if (uNW > 0) {
    float wd = wells(p);
    vec2 g = vec2(wells(p + vec2(1.0, 0.0)) - wd, wells(p + vec2(0.0, 1.0)) - wd);
    float inside = 1.0 - smoothstep(-0.6, 0.6, wd);
    float lip = smoothstep(0.0, 16.0, -wells(p + vec2(-4.0, -8.0)));
    vec3 fl = uBg * mix(0.5, 0.78, lip) + uGlowCol * uGlow * smoothstep(0.0, 18.0, -wd);
    col = mix(col, fl, inside);
    col += exp(-abs(wd) / 1.3) * 0.16 * dot(normalize(g + 1e-5), vec2(0.45, 0.89));
  }
  float d = field(p);
  float ds = field(p - vec2(5.0, 9.0));
  col *= mix(0.62, 1.0, smoothstep(-6.0, 18.0, ds));
  if (uMat == 3) col += vec3(1.0, 0.38, 0.08) * 0.55 * uGlow * exp(-max(d, 0.0) / 22.0);

  float h0 = dome(d);
  vec3 n = normalize(vec3(-(dome(field(p + vec2(1.0, 0.0))) - h0), -(dome(field(p + vec2(0.0, 1.0))) - h0), 1.0));
  vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
  float sky = smoothstep(0.3, -0.9, r.y);
  float spec = smoothstep(0.22, 0.05, length(r.xy - vec2(-0.35, -0.5)));
  float soft = smoothstep(0.75, 0.0, length(r.xy - vec2(0.45, -0.3))) * 0.25;
  float fres = pow(1.0 - n.z, 2.0);
  float x = clamp(-d / uThick, 0.0, 1.0);
  vec3 lc;
  if (uMat == 0) {
    lc = vec3(0.012, 0.012, 0.015) + mix(vec3(0.02), vec3(0.55, 0.56, 0.6), sky) * (0.08 + 0.9 * fres) + spec * 1.2 + soft * 0.3;
  } else if (uMat == 1) {
    lc = mix(vec3(0.16, 0.17, 0.19), vec3(0.95, 0.96, 1.0), sky) * (0.65 + 0.35 * fres) + spec * 1.2 + soft * 0.6;
  } else if (uMat == 2) {
    vec3 am = mix(vec3(1.0, 0.72, 0.25), vec3(0.55, 0.24, 0.03), x);
    lc = mix(uBg * am, am, 0.55) + spec * 0.9 + fres * vec3(0.4, 0.25, 0.1) + soft * 0.2;
  } else {
    vec3 lv = mix(vec3(0.95, 0.25, 0.05), vec3(1.0, 0.82, 0.35), x);
    lc = lv * (0.9 + 0.1 * sin(uTime * 1.3 + p.y * 0.03)) + spec * 0.4;
  }
  float a = clamp(0.5 - d * uDpr, 0.0, 1.0);
  col = mix(col, lc, a);
  col += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.012;
  o = vec4(col, 1.0);
}`;

type Props = {
  frame: FrameFn;
  material?: Material;
  height?: number;
  bg?: [number, number, number];
  mask?: (g: CanvasRenderingContext2D, w: number, h: number) => void;
  maskK?: number;
  children?: ReactNode;
  style?: CSSProperties;
};

export function Liquid({ frame, material = "ferro", height = 280, bg = [0.79, 0.765, 0.72], mask, maskK = 40, children, style }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef(frame);
  const maskRef = useRef(mask);
  const cfg = useRef({ material, bg, maskK });

  useEffect(() => {
    frameRef.current = frame;
    maskRef.current = mask;
    cfg.current = { material, bg, maskK };
  });

  useEffect(() => {
    const root = rootRef.current!, canvas = canvasRef.current!;
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
    if (!gl) return;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "");
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.bindVertexArray(gl.createVertexArray());
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const U = {
      res: u("uRes"), dpr: u("uDpr"), time: u("uTime"), k: u("uK"), thick: u("uThick"), glow: u("uGlow"),
      maskOn: u("uMaskOn"), maskK: u("uMaskK"), nb: u("uNB"), ns: u("uNS"), nw: u("uNW"), mat: u("uMat"),
      blob: u("uBlob"), spike: u("uSpike"), spikeW: u("uSpikeW"), well: u("uWell"), bg: u("uBg"), glowCol: u("uGlowCol"), mask: u("uMask"),
    };
    const blobs = new Float32Array(MAX_B * 3), spikes = new Float32Array(MAX_S * 4), spikeW = new Float32Array(MAX_S), wellA = new Float32Array(MAX_W * 4);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    let w = 1, h = 1, dpr = 1, dirty = true, visible = true, raf = 0, last = performance.now(), t = 0;
    const resize = () => {
      w = Math.max(1, root.clientWidth); h = Math.max(1, root.clientHeight);
      dpr = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      const m = maskRef.current;
      if (m) {
        const c = document.createElement("canvas");
        c.width = Math.round(w); c.height = Math.round(h);
        const g = c.getContext("2d")!;
        g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height);
        m(g, w, h);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      }
    };
    const ro = new ResizeObserver(() => { dirty = true; });
    ro.observe(root);
    const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; last = performance.now(); });
    io.observe(root);

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible) return;
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now; t += dt;
      if (dirty) { dirty = false; resize(); }
      const s = frameRef.current(dt, w, h, t);
      const nb = Math.min(s.blobs.length, MAX_B);
      for (let i = 0; i < nb; i++) blobs.set(s.blobs[i], i * 3);
      const sp = s.spikes ?? [], ns = Math.min(sp.length, MAX_S);
      for (let i = 0; i < ns; i++) { const q = sp[i]; spikes[i * 4] = q[0]; spikes[i * 4 + 1] = q[1]; spikes[i * 4 + 2] = q[2]; spikes[i * 4 + 3] = q[3]; spikeW[i] = q[4]; }
      const wl = s.wells ?? [], nw = Math.min(wl.length, MAX_W);
      for (let i = 0; i < nw; i++) wellA.set(wl[i], i * 4);
      const c = cfg.current;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(U.res, w, h);
      gl.uniform1f(U.dpr, dpr);
      gl.uniform1f(U.time, t);
      gl.uniform1f(U.k, s.k ?? 22);
      gl.uniform1f(U.thick, s.thick ?? 26);
      gl.uniform1f(U.glow, s.glow ?? 0);
      gl.uniform3fv(U.glowCol, s.glowColor ?? [1, 0.42, 0.12]);
      gl.uniform1f(U.maskOn, maskRef.current ? 1 : 0);
      gl.uniform1f(U.maskK, c.maskK);
      gl.uniform1i(U.nb, nb); gl.uniform1i(U.ns, ns); gl.uniform1i(U.nw, nw);
      gl.uniform1i(U.mat, MAT[c.material]);
      gl.uniform3fv(U.blob, blobs);
      gl.uniform4fv(U.spike, spikes);
      gl.uniform1fv(U.spikeW, spikeW);
      gl.uniform4fv(U.well, wellA);
      gl.uniform3fv(U.bg, c.bg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(U.mask, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, []);

  return (
    <div ref={rootRef} style={{ position: "relative", height, overflow: "hidden", touchAction: "none", userSelect: "none", ...style }}>
      <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }} />
      {children}
    </div>
  );
}

export type Spring = { x: number; v: number };
export const sp = (x = 0): Spring => ({ x, v: 0 });
export function spring(s: Spring, target: number, w: number, z: number, dt: number) {
  s.v += (-w * w * (s.x - target) - 2 * z * w * s.v) * dt;
  s.x += s.v * dt;
}
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const localPoint = (e: { clientX: number; clientY: number }, el: Element) => {
  const r = el.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top] as const;
};
export function crown(x: number, y: number, r: number, n: number, len: number, t: number, lean = 0, w = 5): Spike[] {
  const out: Spike[] = [];
  if (len < 1) return out;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + lean;
    const l = len * (1 + 0.12 * Math.sin(t * 3 + i * 2.3));
    out.push([x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, a, r * 0.45 + l, w]);
  }
  return out;
}
export function useSim<T>(init: () => T): () => T {
  const ref = useRef<T | null>(null);
  const [get] = useState(() => () => (ref.current ??= init()));
  return get;
}
