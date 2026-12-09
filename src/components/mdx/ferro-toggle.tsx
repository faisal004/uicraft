"use client";

import { useEffect, useRef, useState } from "react";

const L = 0.95;
const R = 0.50;
const D = 0.17;
const FOCAL = 3.0;
const DIST = 7.6;
const ELEV = 32 * Math.PI / 180;
const TA: Vec3 = [0, 0.16, -0.02];

type Vec3 = [number, number, number];
type Spring = { x: number; v: number };
type Program = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };
type Drop = { x: number; y: number; z: number; r: number; r0: number; age: number; ground: boolean; absorb: boolean; vx: number; vy: number; vz: number };
type Sound = "flip" | "erupt" | "retract" | "plop" | "plip" | "splash" | "tick";
type Rig = {
  ctx: AudioContext; out: GainNode; bus: GainNode; verbIn: GainNode; noise: AudioBuffer;
  flowG: GainNode; flowF: BiquadFilterNode; flowP: StereoPannerNode; humG: GainNode;
};

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

const VS = `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() { gl_Position = vec4(P[gl_VertexID], 0.0, 1.0); }`;

const POST = `
vec3 tonemapNeutral(vec3 c) {
  const float start = 0.76;
  const float desat = 0.07;
  float x = min(c.r, min(c.g, c.b));
  float off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= off;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < start) return c;
  const float d = 1.0 - start;
  float np = 1.0 - d * d / (peak + d - start);
  c *= np / peak;
  float g = 1.0 - 1.0 / (desat * (peak - np) + 1.0);
  return mix(c, vec3(np), g);
}
vec3 toSRGB(vec3 c) {
  c = max(c, 0.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
float grainHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 finish(vec3 c, vec2 fc, vec2 res, float time, float expo, float vig) {
  vec2 q = fc / res - 0.5; q.x *= res.x / res.y;
  c *= 1.0 - vig * smoothstep(0.2, 1.15, length(q));
  c = toSRGB(tonemapNeutral(c * expo));
  c += (grainHash(fc + fract(time * 7.13) * 917.0) - 0.5) * 0.014;
  return c;
}`;

const SCENE = (direct: boolean) => `#version 300 es
precision highp float;
out vec4 fragColor;
uniform vec2 uRes;
uniform float uScale, uFocal, uTime, uOn, uFocus, uLabel, uExpo;
uniform vec3 uRo, uTa;
uniform vec4 uChain[3];
uniform float uSquash;
uniform vec4 uDrop[3];
uniform vec2 uFlow;
uniform float uDropK[3];
uniform vec4 uRing;
uniform vec2 uCrown, uLean;
uniform vec4 uFBox;
uniform vec3 uGlow, uGlowCol, uHotCol;
uniform vec4 uSplash[8];
uniform vec3 uInk;
uniform vec2 uRipple;
uniform sampler2D uLabelTex;
${direct ? POST : ''}

#define L 0.95
#define R 0.50
#define D 0.17
#define RB 0.10

const vec3 BMIN = vec3(-L - R - 0.36, -D - 0.03, -R - 0.42);
const vec3 BMAX = vec3( L + R + 0.36, 1.25, R + 0.62);
const vec3 KEYDIR = normalize(vec3(-0.42, 1.0, -0.40));
const vec3 KEYCOL = vec3(1.0, 0.955, 0.895) * 1.25;
const vec2 LBL_O = vec2(-L, R + 0.30);
const vec2 LBL_I = vec2( L, R + 0.30);

const float RR[4]  = float[4](0.0, 0.155, 0.275, 0.372);
const float RN[4]  = float[4](1.0, 6.0, 12.0, 17.0);
const float RH[4]  = float[4](0.66, 0.50, 0.335, 0.19);
const float SB[4]  = float[4](0.13, 0.105, 0.08, 0.062);
const float RL[4]  = float[4](0.0, 0.15, 0.33, 0.56);
const float RO[4]  = float[4](0.0, 0.0, 0.26, 0.11);
const vec2 HS[4]   = vec2[4](vec2(0.0, 1.0), vec2(0.5, 0.8660254), vec2(0.2588190, 0.9659258), vec2(0.1837495, 0.9829731));

float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float hash11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}

vec2 boxHit(vec3 ro, vec3 rd) {
  vec3 inv = 1.0 / rd;
  vec3 t0 = (BMIN - ro) * inv, t1 = (BMAX - ro) * inv;
  vec3 a = min(t0, t1), b = max(t0, t1);
  return vec2(max(max(a.x, a.y), a.z), min(min(b.x, b.y), b.z));
}

float sdTrack(vec2 p) { return length(vec2(max(abs(p.x) - L, 0.0), p.y)) - R; }
float sdGroove(vec3 p) {
  vec2 w = vec2(sdTrack(p.xz), -(p.y + D)) + RB;
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - RB;
}
float sdMarkO(vec2 q) { return abs(length(q - LBL_O) - 0.072) - 0.0135; }
float sdMarkI(vec2 q) { vec2 d = q - LBL_I; return length(vec2(d.x, max(abs(d.y) - 0.064, 0.0))) - 0.0135; }
float mapSolid(vec3 p) {
  float s = smax(p.y, -sdGroove(p), 0.035);
  float m = min(sdMarkO(p.xz), sdMarkI(p.xz));
  if (m < 0.06) s = smax(s, -max(m, -(p.y + 0.014)), 0.005);
  return s;
}

float sdEll(vec3 p, vec3 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-5);
}
float fluidBound(vec3 p) {
  vec3 lo = vec3(uFBox.x, -D - 0.06, -uFBox.w);
  vec3 hi = vec3(uFBox.y, uFBox.z, uFBox.w);
  vec3 q = abs(p - 0.5 * (lo + hi)) - 0.5 * (hi - lo);
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}
float sdSpike(vec3 q, float h, float r0, vec2 lean, float kn) {
  q.xz -= lean * clamp(q.y, 0.0, h);
  float t = clamp(q.y / h, 0.0, 1.0);
  float r = r0 * pow(1.0 - t, 1.55) + 0.0022;
  float d = (length(q.xz) - r) * kn;
  d = max(d, -q.y - 0.06);
  return q.y > h ? max(d, kn * (length(vec2(length(q.xz), q.y - h)) - 0.0022)) : d;
}
float crown(vec3 p, float far, float cap) {
  vec2 rel = p.xz - uCrown;
  float bnd = length(vec2(max(length(rel) - 0.74, 0.0), max(p.y - uFBox.z, 0.0)));
  if (far > 0.0) { if (bnd > far) return 1e5; }
  else if (bnd > 0.06) return bnd;
  float rx = uChain[1].z, ry = rx * uSquash;
  float yc = -D + ry * 0.2;
  float d = 1e5, ang = 10.0;
  bool leaning = dot(uLean, uLean) > 1e-6;
  float rho = length(rel), lean0 = length(uLean);
  for (int i = 0; i < 4; i++) {
    float hn = uRing[i];
    if (hn < 0.003) continue;
    float N = RN[i];
    float sector = 6.2831853 / N;
    float rad = RR[i] * min(rx / 0.376, 1.0);
    float rr = rad / rx;
    float by = yc + ry * sqrt(max(1.0 - rr * rr, 0.0)) - 0.035;
    float r0 = SB[i] * mix(0.32, 1.0, clamp(hn * 1.4, 0.0, 1.0));
    float s = min(1.55 * r0 / (0.887 * RH[i] * hn + 0.035), 4.5);
    float la = RL[i] * clamp(hn, 0.0, 1.2) + lean0;
    float kn = inversesqrt(1.0 + s * s + la * la);
    float hmax = RH[i] * hn * 1.12 + 0.035;
    float gap = max(abs(rho - rad) - (r0 + la * hmax + 0.045), max(p.y - by - hmax, by - 0.06 - p.y));
    if (kn * gap > min(d, cap) + 0.08) continue;
    vec2 rs = rel - uLean * clamp(p.y - by, 0.0, RH[i] * hn + 0.035);
    float id = 0.0;
    if (i > 0) {
      if (ang > 9.0 || leaning) ang = atan(rs.y, rs.x);
      id = floor((ang - RO[i]) / sector + 0.5);
    }
    float a = id * sector + RO[i];
    vec2 dir = vec2(cos(a), sin(a));
    float low = 1.0 - smoothstep(0.3, 0.6, hn);
    vec3 ps = p;
    if (i > 0) {
      float u = dot(rs, dir), v = dir.x * rs.y - dir.y * rs.x;
      vec2 hs = HS[i];
      float x = u * hs.x - abs(v) * hs.y;
      float e = min(0.035, max(u, 0.0) * hs.x);
      if (x < e && e > 1e-4) ps.xz += (x * x / (2.0 * e) + 0.5 * e - x) * (dir * hs.x - vec2(-dir.y, dir.x) * sign(v) * hs.y);
    }
    vec2 bp = uCrown + dir * rad;
    float seed = mod(id, N) + float(i) * 17.0;
    float var = 1.0 + 0.18 * (hash11(seed) - 0.5) * (1.0 - low);
    float br = 1.0 + 0.025 * sin(uTime * 2.2 + seed * 2.39) * (1.0 - low);
    float h = RH[i] * hn * var * br + 0.035;
    vec2 lean = dir * RL[i] * clamp(hn, 0.0, 1.2) + uLean;
    d = smin(d, sdSpike(ps - vec3(bp.x, by, bp.y), h, r0, lean, kn), max(0.07 * low, 1e-4));
  }
  return d;
}
float sdRoundCone(vec3 p, vec3 a, vec3 b, float r1, float r2) {
  vec3 ba = b - a;
  float l2 = dot(ba, ba);
  float rr = r1 - r2;
  if (l2 < 1e-6 || rr * rr >= l2) return min(length(p - a) - r1, length(p - b) - r2);
  float a2 = l2 - rr * rr;
  float il2 = 1.0 / l2;
  vec3 pa = p - a;
  float y = dot(pa, ba);
  float z = y - l2;
  vec3 w = pa * l2 - ba * y;
  float x2 = dot(w, w);
  float y2 = y * y * l2;
  float z2 = z * z * l2;
  float k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
  if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
float mapFluid(vec3 p, float far) {
  float yc = -D + 0.2 * uChain[1].z * uSquash;
  vec3 q = vec3(p.x, yc + (p.y - yc) / uSquash, p.z);
  vec3 a = vec3(uChain[0].x, yc, uChain[0].y);
  vec3 b = vec3(uChain[1].x, yc, uChain[1].y);
  vec3 c = vec3(uChain[2].x, yc, uChain[2].y);
  float d = smin(sdRoundCone(q, a, b, uChain[0].z, uChain[1].z), sdRoundCone(q, b, c, uChain[1].z, uChain[2].z), 0.14);
  d *= min(uSquash, 1.0);
  d -= uFlow.x * 0.0038 * (0.6 * sin(p.x * 17.0 - uFlow.y + p.z * 5.0) + 0.4 * sin(p.x * 29.0 - uFlow.y * 1.7 - p.z * 8.0));
  for (int i = 0; i < 3; i++) {
    vec4 e = uDrop[i];
    if (e.z < 0.003) continue;
    d = smin(d, sdEll(p - vec3(e.x, -D + e.w * 0.2, e.y), vec3(e.z, e.w, e.z)), uDropK[i]);
  }
  for (int i = 0; i < 8; i++) {
    vec4 e = uSplash[i];
    if (e.w < 0.004) continue;
    d = smin(d, length(p - e.xyz) - e.w, 0.04);
  }
  if (uRing.x + uRing.y + uRing.z + uRing.w > 0.004) d = smin(d, crown(p, far, d), 0.055);
  return d;
}
vec2 map(vec3 p) {
  float s = mapSolid(p);
  float fb = fluidBound(p);
  float f = fb > 0.06 ? fb : mapFluid(p, 0.0);
  return f < s ? vec2(f, 1.0) : vec2(s, 0.0);
}
float mapD(vec3 p) { return map(p).x; }
float mapOcc(vec3 p, float far) {
  float s = mapSolid(p);
  float fb = fluidBound(p);
  return fb > far ? s : min(s, mapFluid(p, far));
}

vec3 calcNormal(vec3 p) {
  const vec2 e = vec2(1.0, -1.0) * 0.0006;
  return normalize(e.xyy * mapD(p + e.xyy) + e.yyx * mapD(p + e.yyx) + e.yxy * mapD(p + e.yxy) + e.xxx * mapD(p + e.xxx));
}
float calcAO(vec3 p, vec3 n) {
  float occ = 0.0, sca = 1.0;
  for (int i = 0; i < 4; i++) {
    float h = 0.012 + 0.07 * float(i);
    occ += (h - mapOcc(p + h * n, 0.26)) * sca;
    sca *= 0.82;
  }
  return clamp(1.0 - 2.4 * occ, 0.0, 1.0);
}
float softShadow(vec3 ro, vec3 rd) {
  vec2 tb = boxHit(ro, rd);
  if (tb.y <= 0.0 || tb.x > tb.y) return 1.0;
  float t = max(tb.x, 0.015) + 0.012 * hash12(gl_FragCoord.xy);
  float res = 1.0, ph = 1e10;
  for (int i = 0; i < 40; i++) {
    if (t > tb.y) break;
    float h = mapOcc(ro + rd * t, 0.2 + 0.11 * t);
    float y = h < ph ? h * h / (2.0 * ph) : 0.0;
    float d = sqrt(max(h * h - y * y, 0.0));
    res = min(res, 9.0 * d / max(t - y, 1e-4));
    ph = h;
    if (res < 0.003) break;
    t += clamp(h * 0.85, 0.012, 0.2);
  }
  res = clamp(res, 0.0, 1.0);
  return res * res * (3.0 - 2.0 * res);
}

vec3 glowAt(float x) {
  x = clamp(x, -L - R * 0.6, L + R * 0.6);
  float e = uGlow.x;
  float fill = 1.0 - smoothstep(e - 0.32, e + 0.32, x);
  float fx = (x - e) / 0.22;
  float front = exp(-fx * fx) * uGlow.z;
  float shimmer = 1.0 + 0.05 * sin(uTime * 1.7 + x * 3.1) * sin(uTime * 0.9 - x * 1.3);
  return uGlow.y * (uGlowCol * fill * shimmer + uHotCol * front);
}
vec3 spill(vec3 p, vec3 n, float d2) {
  if (uGlow.y < 0.002) return vec3(0.0);
  vec2 c = vec2(clamp(p.x, -L, L), 0.0);
  vec2 v = p.xz - c;
  float lv = length(v);
  vec2 sxz = c + (lv > 1e-4 ? v / lv : vec2(0.0)) * min(lv, R - 0.14);
  vec3 l = vec3(sxz.x, -D + 0.01, sxz.y) - p;
  float dist = length(l);
  float lam = max(dot(n, l / max(dist, 1e-4)), 0.0);
  float fall = 1.0 / (1.0 + 26.0 * dist * dist);
  float top = step(-0.003, p.y) * 0.42 * exp(-max(d2, 0.0) * 4.2);
  return glowAt(p.x) * (lam * fall * 3.0 + top);
}
float panel(vec3 r, vec3 c, vec2 s, float soft) {
  float k = dot(r, c);
  if (k <= 0.0) return 0.0;
  vec3 u = normalize(vec3(c.z, 0.0, -c.x));
  vec3 v = cross(c, u);
  vec2 q = abs(vec2(dot(r, u), dot(r, v)) / k);
  vec2 e = 1.0 - smoothstep(s - soft, s + soft, q);
  vec2 f = q / s;
  return e.x * e.y * (1.0 - 0.32 * dot(f, f));
}
vec3 env(vec3 r) {
  float dim = 1.0 - 0.35 * uOn;
  vec3 col = mix(vec3(0.07, 0.068, 0.066), vec3(0.30, 0.305, 0.32), smoothstep(-0.15, 0.9, r.y)) * dim;
  col += vec3(1.0, 0.98, 0.96) * 16.0 * dim * panel(r, normalize(vec3(-0.75, 0.22, 0.65)), vec2(0.035, 0.42), 0.02);
  col += vec3(0.95, 0.97, 1.0) * 12.0 * dim * panel(r, normalize(vec3(0.8, 0.18, 0.6)), vec2(0.03, 0.42), 0.02);
  col += vec3(1.0, 0.97, 0.92) * 24.0 * dim * panel(r, KEYDIR, vec2(0.5, 0.28), 0.12);
  col += vec3(0.93, 0.96, 1.0) * 22.0 * dim * panel(r, normalize(vec3(1.0, 0.48, -0.12)), vec2(0.05, 0.62), 0.025);
  col += vec3(1.0, 0.98, 0.95) * 13.0 * dim * panel(r, normalize(vec3(-0.95, 0.30, -0.55)), vec2(0.045, 0.5), 0.02);
  col += vec3(1.0) * 1.3 * (1.0 - 0.85 * uInk.y) * panel(r, normalize(vec3(0.25, 0.42, 1.0)), vec2(0.9, 0.35), 0.35);
  col += uGlowCol * uGlow.y * 0.35 * (1.0 - smoothstep(-0.35, 0.25, r.y));
  col += vec3(1.0, 0.97, 0.94) * 6.0 * uInk.y * panel(r, normalize(vec3(0.0, 0.48, -1.0)), vec2(1.6, 0.13), 0.22);
  return col;
}

float inkField(vec2 q) {
  float d = length(q - vec2(uInk.z, 0.0));
  vec2 w = vec2(vnoise(q * 0.8 + 3.1), vnoise(q * 0.8 - 7.3)) - 0.5;
  float n = vnoise(q * 1.7 + w * 2.4) * 0.65 + vnoise(q * 4.6 - w * 1.6) * 0.35;
  return d + (n - 0.5) * (0.3 + 0.38 * min(d, 3.0)) - uInk.x;
}
vec3 inkSurf(vec3 p, vec3 n, vec3 rd, float f) {
  if (abs(f) < 0.12) {
    const vec2 e = vec2(0.01, 0.0);
    vec2 g = vec2(inkField(p.xz + e.xy) - inkField(p.xz - e.xy), inkField(p.xz + e.yx) - inkField(p.xz - e.yx)) / 0.02;
    n = normalize(n + vec3(g.x, 0.0, g.y) * exp(-f * f / 0.0016) * 0.9);
  }
  if (uRipple.y > 0.01) {
    vec2 v = p.xz - vec2(L, 0.0);
    float dd = length(v), k = dd - uRipple.x;
    n = normalize(n + vec3(v / max(dd, 1e-3), 0.0).xzy * uRipple.y * 0.5 * sin(k * 26.0) * exp(-k * k / 0.03));
  }
  float fr = 0.045 + 0.955 * pow(clamp(1.0 - dot(n, -rd), 0.0, 1.0), 5.0);
  vec3 r = reflect(rd, n);
  return vec3(0.004, 0.0042, 0.005) + env(r) * fr * 0.42;
}

vec3 labelAt(vec3 p) {
  vec2 luv = vec2((p.x + 0.6) / 1.2, (p.z - (R + 0.30)) / 0.15 + 0.5);
  if (p.y < -0.004 || luv.x <= 0.0 || luv.x >= 1.0 || luv.y <= 0.0 || luv.y >= 1.0) return vec3(0.0);
  return vec3(textureLod(uLabelTex, luv, 1.6).r,
              textureLod(uLabelTex, luv + vec2(0.0025, 0.0), 1.6).r - textureLod(uLabelTex, luv - vec2(0.0025, 0.0), 1.6).r,
              textureLod(uLabelTex, luv + vec2(0.0, 0.02), 1.6).r - textureLod(uLabelTex, luv - vec2(0.0, 0.02), 1.6).r);
}
vec3 shadeSolid(vec3 p, vec3 n, vec3 rd, bool hq) {
  float d2 = sdTrack(p.xz);
  float inkF = 1.0, inkM = 0.0;
  if (uInk.y > 0.001 && p.y > -0.03) { inkF = inkField(p.xz); inkM = 1.0 - smoothstep(-0.012, 0.012, inkF); }
  if (inkM >= 0.995) {
    vec3 ink = inkSurf(p, n, rd, inkF) + glowAt(p.x) * 0.22 * exp(-max(d2, 0.0) * 3.2);
    ink += uGlowCol * 3.2 * uLabel * (1.0 - smoothstep(-0.004, 0.002, sdMarkI(p.xz))) * step(p.y, -0.004);
    ink += uGlowCol * 2.4 * uLabel * labelAt(p).x;
    float rg = (1.0 - smoothstep(0.005, 0.011, abs(d2 - 0.115))) * step(-0.002, p.y);
    return mix(ink, vec3(0.55, 0.54, 0.52), rg * uFocus * 0.9);
  }
  vec3 alb = vec3(0.79, 0.765, 0.722);
  alb *= 0.975 + 0.035 * vnoise(p.xz * 3.1) + 0.02 * (hash12(floor(p.xz * 900.0)) - 0.5);
  float floorM = (1.0 - smoothstep(-D + 0.004, -D + 0.03, p.y)) * step(d2, 0.0);
  vec3 em = glowAt(p.x);
  float lit = clamp(dot(em, vec3(0.5)) * 1.6, 0.0, 1.0);
  alb = mix(alb, mix(vec3(0.62, 0.625, 0.635), vec3(0.11, 0.105, 0.10), max(lit, uOn)), floorM);
  float sh = hq ? softShadow(p + n * 0.004, KEYDIR) : 1.0;
  float ao = hq ? calcAO(p, n) : 1.0;
  float ndl = max(dot(n, KEYDIR), 0.0);
  vec2 pc = p.xz - vec2(-0.25, -0.35);
  float pool = 0.58 + 0.42 * exp(-dot(pc, pc) * 0.045);
  float dim = 1.0 - 0.45 * uOn;
  vec3 col = alb * KEYCOL * ndl * sh * pool * dim;
  col += alb * mix(vec3(0.26, 0.25, 0.24), vec3(0.50, 0.52, 0.56), 0.5 + 0.5 * n.y) * ao * (1.0 - 0.4 * uOn);
  col += alb * spill(p, n, d2) * mix(0.6, 1.0, ao);
  float prof = mix(0.35, 1.0, 1.0 - smoothstep(-0.40, -0.10, d2));
  float flow = 0.88 + 0.12 * vnoise(vec2(p.x * 3.0 - uTime * 0.8, p.z * 4.0 + uTime * 0.3));
  float cdx = p.x - uCrown.x;
  float core = uOn * exp(-cdx * cdx * 2.4) * prof * prof;
  col += floorM * (em * prof * 2.2 + uHotCol * length(em) * core * 2.6) * flow;
  float mi = sdMarkI(p.xz);
  col += uGlowCol * 3.2 * uLabel * (1.0 - smoothstep(-0.004, 0.002, mi)) * step(p.y, -0.004);
  col += uGlowCol * 0.30 * uLabel * exp(-max(mi, 0.0) * 55.0) * step(-0.004, p.y);
  vec3 lab = labelAt(p);
  float lm = lab.x;
  if (lm > 0.0 || dot(lab.yz, lab.yz) > 0.0) {
    vec2 lg = lab.yz;
    col *= 1.0 - 0.5 * lm;
    col += alb * KEYCOL * 0.35 * max(dot(lg, normalize(KEYDIR.xz)), 0.0) * dim;
    col += uGlowCol * 2.4 * uLabel * lm;
  }
  vec3 h = normalize(KEYDIR - rd);
  col += KEYCOL * 0.045 * pow(max(dot(n, h), 0.0), 36.0) * sh * dim;
  if (inkM > 0.0) {
    vec3 ink = inkSurf(p, n, rd, inkF);
    ink += glowAt(p.x) * 0.22 * exp(-max(d2, 0.0) * 3.2);
    ink += uGlowCol * 3.2 * uLabel * (1.0 - smoothstep(-0.004, 0.002, mi)) * step(p.y, -0.004);
    ink += uGlowCol * 2.4 * uLabel * lm;
    col = mix(col, ink, inkM);
  }
  float ring = (1.0 - smoothstep(0.005, 0.011, abs(d2 - 0.115))) * step(-0.002, p.y);
  col = mix(col, mix(vec3(0.025, 0.024, 0.022), vec3(0.55, 0.54, 0.52), inkM), ring * uFocus * 0.9);
  return col;
}

vec3 traceRefl(vec3 ro, vec3 rd) {
  vec2 tb = boxHit(ro, rd);
  float t = 0.004;
  for (int i = 0; i < 26; i++) {
    if (t > tb.y) break;
    vec3 p = ro + rd * t;
    vec2 h = map(p);
    if (h.x < 0.003 + 0.004 * t) {
      vec3 n = calcNormal(p);
      if (h.y > 0.5) {
        float f2 = 0.05 + 0.95 * pow(clamp(1.0 - dot(n, -rd), 0.0, 1.0), 5.0);
        return env(reflect(rd, n)) * f2 + vec3(0.003);
      }
      return shadeSolid(p, n, rd, false);
    }
    t += max(h.x, 0.004);
  }
  if (rd.y < 0.0) {
    vec3 pp = ro + rd * (-ro.y / rd.y);
    return shadeSolid(pp, vec3(0.0, 1.0, 0.0), rd, false);
  }
  return env(rd);
}

vec3 shadeFluid(vec3 p, vec3 n, vec3 rd) {
  float ndv = max(dot(n, -rd), 0.0);
  float fr = 0.06 + 0.94 * pow(clamp(1.0 - ndv, 0.0, 1.0), 5.0);
  vec3 rc = traceRefl(p + n * 0.006, reflect(rd, n));
  float ao = calcAO(p, n);
  vec3 col = vec3(0.0045, 0.0046, 0.0052) * (0.4 + ao);
  col += rc * fr * (0.3 + 0.7 * ao);
  return col;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uScale;
  vec3 fw = normalize(uTa - uRo);
  vec3 rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(rt, fw);
  vec3 rd = normalize(uv.x * rt + uv.y * up + uFocal * fw);
  vec3 ro = uRo;

  vec3 col;
  bool hit = false;
  float t = 0.0, mat = 0.0;
  vec2 tb = boxHit(ro, rd);
  if (tb.x < tb.y && tb.y > 0.0) {
    t = max(tb.x, 0.0);
    for (int i = 0; i < 150; i++) {
      vec2 h = map(ro + rd * t);
      if (abs(h.x) < 0.0003 * t) { hit = true; mat = h.y; break; }
      t += h.x * 0.78;
      if (t > tb.y) break;
    }
  }
  if (hit) {
    vec3 p = ro + rd * t;
    vec3 n = calcNormal(p);
    col = mat > 0.5 ? shadeFluid(p, n, rd) : shadeSolid(p, n, rd, true);
  } else {
    vec3 p = ro + rd * (-ro.y / rd.y);
    col = shadeSolid(p, vec3(0.0, 1.0, 0.0), rd, true);
  }
${direct
  ? '  fragColor = vec4(finish(col, gl_FragCoord.xy, uRes, uTime, uExpo, 0.3 + 0.3 * uOn), 1.0);'
  : '  fragColor = vec4(col, 1.0);'}
}`;

const BRIGHT = `#version 300 es
precision highp float;
out vec4 fragColor;
uniform sampler2D uTex;
uniform vec2 uInv;
void main() {
  vec3 c = texture(uTex, gl_FragCoord.xy * uInv).rgb;
  float l = max(c.r, max(c.g, c.b));
  float k = max(l - 0.9, 0.0);
  k = k * k / (k + 0.6);
  fragColor = vec4(c * k / max(l, 1e-4), 1.0);
}`;

const COMP = `#version 300 es
precision highp float;
out vec4 fragColor;
uniform sampler2D uScene, uBloom;
uniform vec2 uRes;
uniform float uTime, uExpo, uBloomK, uOn, uCA;
${POST}
vec3 blurL(float lod, vec2 uv) {
  vec2 o = 1.0 / vec2(textureSize(uBloom, int(lod)));
  vec3 c = textureLod(uBloom, uv, lod).rgb * 4.0;
  c += textureLod(uBloom, uv + vec2( o.x,  o.y), lod).rgb;
  c += textureLod(uBloom, uv + vec2(-o.x,  o.y), lod).rgb;
  c += textureLod(uBloom, uv + vec2( o.x, -o.y), lod).rgb;
  c += textureLod(uBloom, uv + vec2(-o.x, -o.y), lod).rgb;
  return c / 8.0;
}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec3 c = texelFetch(uScene, ivec2(gl_FragCoord.xy), 0).rgb;
  if (uCA > 1e-4) {
    vec2 o = (uv - 0.5) * uCA;
    c.r = texture(uScene, uv + o).r;
    c.b = texture(uScene, uv - o).b;
  }
  vec3 b = blurL(0.0, uv) * 0.22 + blurL(1.0, uv) * 0.26 + blurL(2.0, uv) * 0.26
         + blurL(3.0, uv) * 0.24 + blurL(4.0, uv) * 0.22 + blurL(5.0, uv) * 0.18;
  c += b * uBloomK;
  fragColor = vec4(finish(c, gl_FragCoord.xy, uRes, uTime, uExpo, 0.3 + 0.3 * uOn), 1.0);
}`;

type Options = { thumbnail: boolean; muted: boolean; onHint: () => void };
type Handle = { destroy: () => void; setMuted: (m: boolean) => void };

function mountFerro(root: HTMLDivElement, canvas: HTMLCanvasElement, btn: HTMLButtonElement, opts: Options): Handle | null {
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const gl = canvas.getContext("webgl2", {
    antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance",
  });
  if (!gl) return null;
  const HDR = !!gl.getExtension("EXT_color_buffer_float");

  function compile(type: number, src: string) {
    const s = gl!.createShader(type)!;
    gl!.shaderSource(s, src);
    gl!.compileShader(s);
    if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) throw new Error(gl!.getShaderInfoLog(s) ?? "shader");
    return s;
  }
  function program(fs: string): Program {
    const p = gl!.createProgram()!;
    gl!.attachShader(p, compile(gl!.VERTEX_SHADER, VS));
    gl!.attachShader(p, compile(gl!.FRAGMENT_SHADER, fs));
    gl!.linkProgram(p);
    if (!gl!.getProgramParameter(p, gl!.LINK_STATUS)) throw new Error(gl!.getProgramInfoLog(p) ?? "program");
    const u: Program["u"] = {};
    const n = gl!.getProgramParameter(p, gl!.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl!.getActiveUniform(p, i)!.name.replace(/\[0\]$/, "");
      u[name] = gl!.getUniformLocation(p, name);
    }
    return { p, u };
  }
  const sceneProg = program(SCENE(!HDR));
  const brightProg = HDR ? program(BRIGHT) : null;
  const compProg = HDR ? program(COMP) : null;
  gl.bindVertexArray(gl.createVertexArray());

  const labelTex = (() => {
    const c = document.createElement("canvas");
    c.width = 2048; c.height = 256;
    const g = c.getContext("2d")!;
    g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#fff";
    g.font = '600 118px ui-sans-serif, -apple-system, "SF Pro Display", system-ui, sans-serif';
    g.textAlign = "center"; g.textBaseline = "middle";
    if ("letterSpacing" in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "40px";
    g.fillText("DARK MODE", c.width / 2 + 20, c.height / 2 + 6);
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  })();

  let W = 0, H = 0, cssW = 1, cssH = 1, pr = 1, quality = 1;
  let sceneTex: WebGLTexture | null = null, sceneFbo: WebGLFramebuffer | null = null;
  let bloomTex: WebGLTexture | null = null, bloomFbo: WebGLFramebuffer | null = null, bw = 0, bh = 0;

  function makeTex(w: number, h: number, mips: boolean) {
    const t = gl!.createTexture();
    gl!.bindTexture(gl!.TEXTURE_2D, t);
    const levels = mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
    gl!.texStorage2D(gl!.TEXTURE_2D, levels, gl!.RGBA16F, w, h);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, mips ? gl!.LINEAR_MIPMAP_LINEAR : gl!.LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
    return t;
  }
  function makeFbo(tex: WebGLTexture | null) {
    const f = gl!.createFramebuffer();
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, f);
    gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, tex, 0);
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
    return f;
  }
  function resize() {
    cssW = Math.max(1, root.clientWidth); cssH = Math.max(1, root.clientHeight);
    const maxPx = opts.thumbnail ? 0.5e6 : 3.0e6;
    pr = Math.min(devicePixelRatio || 1, 2) * quality;
    if (cssW * cssH * pr * pr > maxPx) pr = Math.sqrt(maxPx / (cssW * cssH));
    const w = Math.max(1, Math.round(cssW * pr)), h = Math.max(1, Math.round(cssH * pr));
    if (w === W && h === H) return;
    W = w; H = h;
    canvas.width = W; canvas.height = H;
    if (HDR) {
      [sceneTex, bloomTex].forEach((t) => t && gl!.deleteTexture(t));
      [sceneFbo, bloomFbo].forEach((f) => f && gl!.deleteFramebuffer(f));
      sceneTex = makeTex(W, H, false); sceneFbo = makeFbo(sceneTex);
      bw = Math.max(1, W >> 1); bh = Math.max(1, H >> 1);
      bloomTex = makeTex(bw, bh, true); bloomFbo = makeFbo(bloomTex);
    }
  }
  let resizePending = true;
  const ro = new ResizeObserver(() => { resizePending = true; });
  ro.observe(root);
  let onScreen = true;
  const io = new IntersectionObserver(([entry]) => { onScreen = !!entry?.isIntersecting; });
  io.observe(root);

  const v3 = {
    sub: (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    dot: (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    norm: (a: Vec3): Vec3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  };
  const cam = { ro: [0, 0, 0] as Vec3, fw: [0, 0, -1] as Vec3, rt: [1, 0, 0] as Vec3, up: [0, 1, 0] as Vec3, focal: FOCAL };
  const layoutScale = () => Math.min(cssW * 1.12, cssH * 1.55) * 0.5;

  const sp = (x = 0): Spring => ({ x, v: 0 });
  const S = {
    t: 0, on: false, drag: null as { x: number } | null,
    press: null as { id: number; sx: number; sy: number; off: number; dragging: boolean; lx: number; lt: number; vel: number } | null,
    mag: sp(-L), head: sp(-L), body: sp(-L), tail: sp(-L), dA: sp(-L), dB: sp(-L),
    wob: sp(0), lean: [sp(0), sp(0)], ring: [sp(0), sp(0), sp(0), sp(0)],
    edge: sp(-L - R - 0.4), front: 0, glowI: 0, flash: 0,
    mood: sp(0), reach: sp(0), hover: sp(0), focus: sp(0), par: [sp(0), sp(0)],
    zT: 0, zA: 0, zB: 0, flowAmt: 0, flowPh: 0,
    cursor: { sx: 0, sy: 0, x: 0, z: 0, inside: false },
    erupted: false, rOut: [0, 0, 0, 0], ink: 0, inkC: sp(L),
    zoom: sp(0), ripR: 0, ripA: 0, splash: [] as Drop[], focusVisible: false, sepA: false, sepB: false,
    events: [] as [Sound, number, number][],
  };
  function spring(s: Spring, target: number, w: number, z: number, dt: number) {
    s.v += (-w * w * (s.x - target) - 2 * z * w * s.v) * dt;
    s.x += s.v * dt;
  }

  function updateCamera() {
    cam.ro = [
      TA[0] + S.par[0].x * 0.22,
      TA[1] + Math.sin(ELEV) * DIST + S.par[1].x * 0.12,
      TA[2] + Math.cos(ELEV) * DIST,
    ];
    cam.focal = FOCAL * (1 + S.zoom.x);
    cam.fw = v3.norm(v3.sub(TA, cam.ro));
    cam.rt = v3.norm(v3.cross(cam.fw, [0, 1, 0]));
    cam.up = v3.cross(cam.rt, cam.fw);
  }
  function toScreen(p: Vec3) {
    const d = v3.sub(p, cam.ro);
    const z = v3.dot(d, cam.fw), s = layoutScale();
    return [cssW / 2 + v3.dot(d, cam.rt) / z * cam.focal * s, cssH / 2 - v3.dot(d, cam.up) / z * cam.focal * s];
  }
  function toGround(px: number, py: number) {
    const s = layoutScale();
    const ux = (px - cssW / 2) / s, uy = -(py - cssH / 2) / s;
    const rd = v3.norm([
      ux * cam.rt[0] + uy * cam.up[0] + cam.focal * cam.fw[0],
      ux * cam.rt[1] + uy * cam.up[1] + cam.focal * cam.fw[1],
      ux * cam.rt[2] + uy * cam.up[2] + cam.focal * cam.fw[2],
    ]);
    const t = rd[1] < -1e-4 ? -cam.ro[1] / rd[1] : 1e3;
    return [cam.ro[0] + rd[0] * t, cam.ro[2] + rd[2] * t];
  }
  let btnRect = "";
  function placeButton() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const x of [-L - R, L + R]) for (const z of [-R, R]) for (const y of [0, 0.7]) {
      const [sx, sy] = toScreen([x, y, z]);
      x0 = Math.min(x0, sx); y0 = Math.min(y0, sy); x1 = Math.max(x1, sx); y1 = Math.max(y1, sy);
    }
    const pad = 8;
    const r = [x0 - pad, y0 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2].map(Math.round);
    const key = r.join(",");
    if (key === btnRect) return;
    btnRect = key;
    Object.assign(btn.style, { left: r[0] + "px", top: r[1] + "px", width: r[2] + "px", height: r[3] + "px" });
  }
  const local = (e: PointerEvent) => {
    const b = root.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  };

  const W_ = [27, 22, 18, 15], Z_ = [0.30, 0.34, 0.38, 0.42];
  const G = 22;
  const trackD = (x: number, z: number) => Math.hypot(Math.max(Math.abs(x) - L, 0), z) - R;
  const chain = new Float32Array(12), drop = new Float32Array(12), dropK = new Float32Array([0.075, 0.06, 0.2]);
  const fbox = [0, 0, 0, 0], splashU = new Float32Array(32);
  let squash = 0.675;

  function splash(dir: number, v: number) {
    const s = clamp((v - 3) / 6, 0, 1);
    const n = Math.min(8 - S.splash.length, Math.round(2 + 5 * s));
    const x = S.head.x + dir * 0.3;
    for (let i = 0; i < n; i++) {
      const r = 0.026 + Math.random() * 0.04;
      const fan = (i + 0.5) / n - 0.5;
      S.splash.push({
        x: x - dir * Math.random() * 0.08, y: 0.06 + Math.random() * 0.08, z: fan * 0.5, r, r0: r, age: 0, ground: false, absorb: false,
        vx: dir * Math.min(v * (0.12 + Math.random() * 0.26), 2.4),
        vy: (1.5 + Math.random() * 2.0) * (0.7 + 0.6 * s),
        vz: fan * 3.2 + (Math.random() - 0.5) * 0.8,
      });
    }
    if (n > 0) S.events.push(["splash", s, x]);
  }
  function stepSplash(dt: number) {
    const P = S.splash;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.age += dt;
      if (p.absorb) {
        p.r *= Math.exp(-dt * 14);
        p.x += (S.body.x - p.x) * Math.min(dt * 10, 1); p.z *= Math.exp(-dt * 10);
        if (p.r < 0.006) P.splice(i, 1);
        continue;
      }
      const hx = S.body.x - p.x, hz = -p.z, hd = Math.hypot(hx, hz) + 1e-3;
      const pull = (p.ground ? 16 : 1.2) / (0.35 + hd);
      p.vx += hx / hd * pull * dt; p.vz += hz / hd * pull * dt;
      p.vy -= G * dt;
      const drag = Math.exp(-dt * (p.ground ? 3.6 : 0.25));
      p.vx *= drag; p.vz *= drag;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      let td = trackD(p.x, p.z);
      if (p.y < 0 && td > -p.r) {
        const gx = Math.sign(p.x) * Math.max(Math.abs(p.x) - L, 0), gz = p.z, gn = Math.hypot(gx, gz) || 1;
        const nx = gx / gn, nz = gz / gn, push = td + p.r;
        p.x -= nx * push; p.z -= nz * push;
        const vn = p.vx * nx + p.vz * nz;
        if (vn > 0) { p.vx -= 1.3 * vn * nx; p.vz -= 1.3 * vn * nz; }
        td = -p.r;
      }
      const xm = L + R + 0.28, z0 = -R - 0.34, z1 = R + 0.54;
      if (Math.abs(p.x) > xm) { p.x = Math.sign(p.x) * xm; p.vx *= -0.3; }
      if (p.z < z0) { p.z = z0; p.vz *= -0.3; } else if (p.z > z1) { p.z = z1; p.vz *= -0.3; }
      const floorY = (td < -p.r * 0.5 ? -D : 0) + p.r * 0.55;
      if (p.y < floorY) {
        if (p.vy < -0.6) { p.vx *= 0.72; p.vz *= 0.72; }
        if (p.vy < -2.4) { p.vy *= -0.26; S.events.push(["tick", p.r, p.x]); }
        else { p.vy = 0; p.ground = true; }
        p.y = floorY;
      } else if (p.y > floorY + 0.02) p.ground = false;
      for (let k = 0; k < 3; k++) {
        const cr = chain[k * 4 + 2], ry = cr * squash, cy = -D + 0.2 * ry;
        const e = Math.hypot((p.x - chain[k * 4]) / cr, (p.y - cy) / ry, (p.z - chain[k * 4 + 1]) / cr);
        if (e < 1 + p.r / cr * 0.6) { p.absorb = true; S.events.push(["plip", 1, p.x]); break; }
      }
      if (p.age > 6) p.absorb = true;
    }
  }

  const BLOBS = [S.head, S.body, S.tail, S.dA, S.dB];
  function step(dt: number) {
    S.t += dt;
    const target = S.drag ? S.drag.x : (S.on ? L : -L);
    spring(S.mag, target, S.drag ? 34 : 24, 1.0, dt);
    spring(S.head, S.mag.x, 26, 0.5, dt);
    spring(S.body, S.mag.x, 17, 0.6, dt);
    spring(S.tail, S.body.x, 12.5, 0.66, dt);
    spring(S.dA, S.tail.x, 10, 0.55, dt);
    spring(S.dB, S.dA.x, 8.6, 0.5, dt);

    const lim = L + 0.035;
    for (const b of BLOBS) {
      if (Math.abs(b.x) > lim) {
        const into = b.v * Math.sign(b.x);
        if (b === S.head && into > 0.7) { S.wob.v += into * 0.9; S.events.push(["plop", into, b.x]); }
        b.x = Math.sign(b.x) * lim;
        if (into > 0) b.v *= -0.22;
      }
    }

    stepSplash(dt);

    const sepA = Math.abs(S.dA.x - S.tail.x), sepB = Math.abs(S.dB.x - S.dA.x);
    S.zT = -0.05 * clamp(Math.abs(S.tail.x - S.body.x) / 0.5, 0, 1);
    S.zA = 0.075 * clamp(sepA / 0.45, 0, 1);
    S.zB = -0.065 * clamp(sepB / 0.45, 0, 1);
    if (sepA > 0.3) S.sepA = true; else if (S.sepA && sepA < 0.06) { S.sepA = false; S.events.push(["plip", 0, S.dA.x]); }
    if (sepB > 0.3) S.sepB = true; else if (S.sepB && sepB < 0.06) { S.sepB = false; S.events.push(["plip", 1, S.dB.x]); }

    const speed = Math.abs(S.body.v);
    S.flowAmt += (clamp(speed / 3, 0, 1) - S.flowAmt) * Math.min(dt * 10, 1);
    S.flowPh += dt * 34 * Math.sign(S.body.v || 1);
    spring(S.wob, -Math.min(speed * 0.04, 0.16), 30, 0.3, dt);

    const cxm = (S.body.x + S.head.x) * 0.5;
    const u = (cxm + L) / (2 * L);
    const calm = 1 - Math.min(speed * 0.18, 0.75);
    const near = S.reach.x;
    const over = S.hover.x;
    for (let i = 0; i < 4; i++) {
      const f = sstep(0.86 + 0.03 * i, 0.985 + 0.005 * i, u) * calm * (1 + 0.1 * near);
      spring(S.ring[i], f, W_[i], Z_[i], dt);
      if (S.ring[i].x < 0) { S.ring[i].x = 0; S.ring[i].v = Math.max(S.ring[i].v, 0); }
      S.rOut[i] = Math.max(S.ring[i].x, sstep(0.18 * i, 0.18 * i + 0.45, over) * (0.4 - 0.08 * i));
    }
    const F0 = sstep(0.86, 0.985, u) * calm;
    if (!S.erupted && F0 > 0.5) {
      S.erupted = true; S.flash = 1; S.events.push(["erupt", 0, S.body.x]);
      if (S.on && !reduceMotion.matches) { S.zoom.v += 0.42; S.ripR = 0.45; S.ripA = 1; }
    } else if (S.erupted && F0 < 0.25) { S.erupted = false; S.events.push(["retract", 0, S.body.x]); }
    const flooding = S.erupted && (S.on || S.drag);
    if (flooding) S.ink = Math.max(S.ink, 0.35) + (9.5 - Math.max(S.ink, 0.35)) * Math.min(dt * 1.7, 1);
    else S.ink = Math.max(0, S.ink - dt * 13);
    spring(S.inkC, flooding ? L : S.body.x, 7, 1.0, dt);

    const cx = S.cursor.x - S.body.x, cz = S.cursor.z, cd = Math.hypot(cx, cz);
    const pull = near * 0.34 * sstep(0.05, 0.35, cd) / Math.max(cd, 1e-3);
    let lx = -S.body.v * 0.10 + cx * pull, lz = cz * pull;
    const lm = Math.hypot(lx, lz);
    if (lm > 0.45) { lx *= 0.45 / lm; lz *= 0.45 / lm; }
    spring(S.lean[0], lx, 11, 0.32, dt);
    spring(S.lean[1], lz, 11, 0.32, dt);

    const uh = clamp((S.head.x + L) / (2 * L), 0, 1);
    spring(S.edge, -L - R - 0.4 + uh * (2 * (L + R) + 0.8), 16, 0.85, dt);
    S.glowI = sstep(0.0, 0.3, uh) * (1 + 0.55 * S.flash);
    S.front += (Math.min(Math.abs(S.head.v) * 0.32, 1.25) - S.front) * Math.min(dt * 14, 1);
    S.flash *= Math.exp(-dt * 3.2);
    spring(S.mood, F0, 6, 1.0, dt);
    spring(S.zoom, 0, 5.5, 0.72, dt);
    S.ripR += dt * 4.6; S.ripA *= Math.exp(-dt * 2.1);

    const want = S.cursor.inside && !S.drag && !reduceMotion.matches ? sstep(1.25, 0.45, cd) : 0;
    spring(S.reach, want * (1 - Math.min(speed * 0.5, 1)), 8, 0.9, dt);
    const wantOver = S.cursor.inside && !S.drag && !reduceMotion.matches ? sstep(0.85, 0.08, cd) * calm : 0;
    spring(S.hover, wantOver, 6.5, 1.0, dt);

    spring(S.focus, S.focusVisible ? 1 : 0, 18, 1.0, dt);
    const px = reduceMotion.matches || !S.cursor.inside ? 0 : clamp(S.cursor.sx / cssW * 2 - 1, -1, 1);
    const py = reduceMotion.matches || !S.cursor.inside ? 0 : clamp(S.cursor.sy / cssH * 2 - 1, -1, 1);
    spring(S.par[0], px, 3.2, 1.0, dt);
    spring(S.par[1], py, 3.2, 1.0, dt);
  }
  function advance(dt: number) {
    const n = Math.max(1, Math.ceil(dt * 240 - 1e-6)), h = dt / n;
    for (let i = 0; i < n; i++) step(h);
  }

  function shape() {
    const sq = clamp(Math.abs(S.head.x - S.tail.x) / 1.3, 0, 1);
    const heap = clamp(S.rOut[0], 0, 1.2);
    const w = S.wob.x;
    const xz = 0.40 * (1 - 0.06 * heap) * (1 - 0.45 * w);
    squash = 0.675 * (1 - 0.14 * sq) * (1 + 0.14 * heap) * (1 + w) / ((1 - 0.06 * heap) * (1 - 0.45 * w));
    chain[0] = S.tail.x; chain[1] = S.zT; chain[2] = xz * (1 - 0.56 * sq);
    chain[4] = S.body.x; chain[5] = 0; chain[6] = xz * (1 - 0.40 * sq);
    chain[8] = S.head.x; chain[9] = 0; chain[10] = xz * (1 - 0.06 * sq);
    drop[0] = S.dA.x; drop[1] = S.zA; drop[2] = 0.125; drop[3] = 0.09;
    drop[4] = S.dB.x; drop[5] = S.zB; drop[6] = 0.09; drop[7] = 0.065;
    const r = S.reach.x;
    const dx = S.cursor.x - S.body.x, dz = S.cursor.z, dd = Math.hypot(dx, dz);
    const side = r * sstep(0.3, 0.6, dd);
    if (side > 0.01) {
      const k = 0.3 + 0.12 * side;
      drop[8] = clamp(S.body.x + dx / dd * k, -L - R + 0.2, L + R - 0.2); drop[9] = clamp(dz / dd * k, -R + 0.2, R - 0.2);
      drop[10] = 0.19 * side; drop[11] = 0.13 * side;
    } else drop[10] = drop[11] = 0;

    let x0 = Infinity, x1 = -Infinity, top = -D + 1.2 * xz * squash;
    for (let i = 0; i < 3; i++) {
      x0 = Math.min(x0, chain[i * 4] - chain[i * 4 + 2]); x1 = Math.max(x1, chain[i * 4] + chain[i * 4 + 2]);
      if (drop[i * 4 + 2] < 0.003) continue;
      x0 = Math.min(x0, drop[i * 4] - drop[i * 4 + 2]); x1 = Math.max(x1, drop[i * 4] + drop[i * 4 + 2]);
    }
    const rmax = Math.max(S.rOut[0], S.rOut[1], S.rOut[2], S.rOut[3]);
    if (rmax > 0.003) {
      const cc = (S.body.x + S.head.x) * 0.5;
      x0 = Math.min(x0, cc - 0.78); x1 = Math.max(x1, cc + 0.78);
      top += 0.74 * rmax + 0.06;
    }
    let zext = R + 0.22;
    splashU.fill(0);
    S.splash.forEach((q, i) => {
      splashU[i * 4] = q.x; splashU[i * 4 + 1] = q.y; splashU[i * 4 + 2] = q.z; splashU[i * 4 + 3] = q.r;
      x0 = Math.min(x0, q.x - q.r); x1 = Math.max(x1, q.x + q.r);
      top = Math.max(top, q.y + q.r); zext = Math.max(zext, Math.abs(q.z) + q.r + 0.04);
    });
    fbox[0] = x0 - 0.08; fbox[1] = x1 + 0.08; fbox[2] = top + 0.08; fbox[3] = zext;
  }

  const EXPO = 0.66;
  const GLOW = [1.0, 0.21, 0.018], HOT = [1.0, 0.55, 0.16];

  function render() {
    const g = gl!;
    updateCamera();
    placeButton();
    shape();
    const sc = sceneProg.u;
    g.useProgram(sceneProg.p);
    g.bindFramebuffer(g.FRAMEBUFFER, HDR ? sceneFbo : null);
    g.viewport(0, 0, W, H);
    g.uniform2f(sc.uRes, W, H);
    g.uniform1f(sc.uScale, layoutScale() * pr);
    g.uniform1f(sc.uFocal, cam.focal);
    g.uniform1f(sc.uTime, S.t);
    g.uniform1f(sc.uOn, S.mood.x);
    g.uniform1f(sc.uFocus, S.focus.x);
    g.uniform1f(sc.uLabel, S.mood.x);
    if (sc.uExpo) g.uniform1f(sc.uExpo, EXPO);
    g.uniform3fv(sc.uRo, cam.ro);
    g.uniform3fv(sc.uTa, TA);
    g.uniform4fv(sc.uChain, chain);
    g.uniform1f(sc.uSquash, squash);
    g.uniform4fv(sc.uDrop, drop);
    g.uniform1fv(sc.uDropK, dropK);
    g.uniform2f(sc.uFlow, S.flowAmt, S.flowPh);
    g.uniform4f(sc.uRing, S.rOut[0], S.rOut[1], S.rOut[2], S.rOut[3]);
    g.uniform3f(sc.uInk, S.ink, sstep(0.2, 3.0, S.ink), S.inkC.x);
    g.uniform2f(sc.uRipple, S.ripR, S.ripA * sstep(0.2, 2.5, S.ink));
    g.activeTexture(g.TEXTURE2);
    g.bindTexture(g.TEXTURE_2D, labelTex);
    g.uniform1i(sc.uLabelTex, 2);
    g.uniform2f(sc.uCrown, (S.body.x + S.head.x) * 0.5, 0);
    g.uniform2f(sc.uLean, S.lean[0].x, S.lean[1].x);
    g.uniform4fv(sc.uFBox, fbox);
    g.uniform4fv(sc.uSplash, splashU);
    g.uniform3f(sc.uGlow, S.edge.x, S.glowI, S.front);
    g.uniform3fv(sc.uGlowCol, GLOW);
    g.uniform3fv(sc.uHotCol, HOT);
    g.drawArrays(g.TRIANGLES, 0, 3);
    if (!brightProg || !compProg) return;

    g.useProgram(brightProg.p);
    g.bindFramebuffer(g.FRAMEBUFFER, bloomFbo);
    g.viewport(0, 0, bw, bh);
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, sceneTex);
    g.uniform1i(brightProg.u.uTex, 0);
    g.uniform2f(brightProg.u.uInv, 1 / bw, 1 / bh);
    g.drawArrays(g.TRIANGLES, 0, 3);
    g.bindTexture(g.TEXTURE_2D, bloomTex);
    g.generateMipmap(g.TEXTURE_2D);

    g.useProgram(compProg.p);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(0, 0, W, H);
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, sceneTex);
    g.activeTexture(g.TEXTURE1);
    g.bindTexture(g.TEXTURE_2D, bloomTex);
    g.uniform1i(compProg.u.uScene, 0);
    g.uniform1i(compProg.u.uBloom, 1);
    g.uniform2f(compProg.u.uRes, W, H);
    g.uniform1f(compProg.u.uTime, S.t);
    g.uniform1f(compProg.u.uExpo, EXPO);
    g.uniform1f(compProg.u.uBloomK, 1.1 + 1.5 * S.flash);
    g.uniform1f(compProg.u.uCA, 0.012 * S.flash * S.flash);
    g.uniform1f(compProg.u.uOn, S.mood.x);
    g.drawArrays(g.TRIANGLES, 0, 3);
  }

  let rig: Rig | null = null;
  let muted = opts.muted, bubbleDebt = 0, crackleDebt = 0;
  function makeRoom(ctx: AudioContext, secs: number) {
    const n = Math.floor(ctx.sampleRate * secs), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / ctx.sampleRate;
        const early = t < 0.07 && Math.random() < 0.004 ? (Math.random() - 0.5) * 3 : 0;
        lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.4 * Math.min(t / secs, 1));
        d[i] = (lp + early) * Math.pow(1 - t / secs, 2.2) * Math.exp(-t * 2.6);
      }
    }
    return ir;
  }
  function audioInit() {
    if (opts.thumbnail) return;
    if (rig) { if (rig.ctx.state !== "running") rig.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC({ latencyHint: "interactive" });
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -20; glue.knee.value = 12; glue.ratio.value = 2.5; glue.attack.value = 0.006; glue.release.value = 0.18;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.08;
    const tone = ctx.createBiquadFilter(); tone.type = "highshelf"; tone.frequency.value = 9000; tone.gain.value = -3;
    const out = ctx.createGain(); out.gain.value = muted ? 0 : 0.85;
    const bus = ctx.createGain();
    bus.connect(glue); glue.connect(tone); tone.connect(limit); limit.connect(out); out.connect(ctx.destination);
    const verb = ctx.createConvolver(); verb.buffer = makeRoom(ctx, 2.2);
    const verbIn = ctx.createGain(); verbIn.gain.value = 0.5;
    const verbHP = ctx.createBiquadFilter(); verbHP.type = "highpass"; verbHP.frequency.value = 220;
    verbIn.connect(verbHP); verbHP.connect(verb); verb.connect(bus);
    const len = ctx.sampleRate * 2, noise = ctx.createBuffer(1, len, ctx.sampleRate), ch = noise.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "lowpass"; bp.frequency.value = 300; bp.Q.value = 0.8;
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 70;
    const g = ctx.createGain(); g.gain.value = 0;
    const pan = ctx.createStereoPanner();
    src.connect(bp); bp.connect(hp); hp.connect(g); g.connect(pan); pan.connect(bus); src.start();
    const humF = ctx.createBiquadFilter(); humF.type = "lowpass"; humF.frequency.value = 420; humF.Q.value = 0.7;
    const humG = ctx.createGain(); humG.gain.value = 0;
    const humP = ctx.createStereoPanner(); humP.pan.value = 0.35;
    humF.connect(humG); humG.connect(humP); humP.connect(bus);
    const humSend = ctx.createGain(); humSend.gain.value = 0.25; humP.connect(humSend); humSend.connect(verbIn);
    ([[82.41, 0.5], [123.47, 0.3], [164.81, 0.18], [247.0, 0.06]] as const).forEach(([f, a]) => {
      const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = f;
      const og = ctx.createGain(); og.gain.value = a; o.connect(og); og.connect(humF); o.start();
    });
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.23;
    const lfoG = ctx.createGain(); lfoG.gain.value = 90; lfo.connect(lfoG); lfoG.connect(humF.frequency); lfo.start();
    rig = { ctx, out, bus, verbIn, noise, flowG: g, flowF: bp, flowP: pan, humG };
  }
  const panOf = (x: number) => clamp(x / 1.6, -0.85, 0.85);
  function voice(pan: number, send: number) {
    const a = rig!, g = a.ctx.createGain(), p = a.ctx.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    g.connect(p); p.connect(a.bus);
    if (send > 0) { const s = a.ctx.createGain(); s.gain.value = send; p.connect(s); s.connect(a.verbIn); }
    return g;
  }
  function envelope(gain: AudioParam, t: number, attack: number, peak: number, decay: number) {
    gain.setValueAtTime(0.0001, t);
    gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  function bubble(t: number, f: number, dur: number, amp: number, pan: number, send = 0.2) {
    const o = rig!.ctx.createOscillator(), v = voice(pan, send);
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * (1.5 + Math.random() * 0.5), t + dur);
    o.connect(v); envelope(v.gain, t, 0.002, amp, dur);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function grain(t: number, f: number, q: number, dur: number, amp: number, pan: number, send = 0.25) {
    const c = rig!.ctx, n = c.createBufferSource(), bp = c.createBiquadFilter(), v = voice(pan, send);
    n.buffer = rig!.noise; bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = q;
    n.connect(bp); bp.connect(v); envelope(v.gain, t, 0.0015, amp, dur);
    n.start(t, Math.random() * 1.8); n.stop(t + dur + 0.05);
  }
  function sweep(t: number, type: BiquadFilterType, f0: number, f1: number, dur: number, amp: number, attack: number, pan: number, send = 0.3) {
    const c = rig!.ctx, n = c.createBufferSource(), f = c.createBiquadFilter(), v = voice(pan, send);
    n.buffer = rig!.noise; f.type = type; f.Q.value = 0.9;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    n.connect(f); f.connect(v); envelope(v.gain, t, attack, amp, dur - attack);
    n.start(t, Math.random() * 1.5); n.stop(t + dur + 0.05);
  }
  function sub(t: number, f0: number, f1: number, dur: number, amp: number, attack: number, pan = 0) {
    const o = rig!.ctx.createOscillator(), v = voice(pan, 0.05);
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(v); envelope(v.gain, t, attack, amp, dur);
    o.start(t); o.stop(t + attack + dur + 0.05);
  }
  const SFX: Record<Sound, (a: number, x: number) => void> = {
    flip(on, x) {
      const t = rig!.ctx.currentTime, pan = panOf(x);
      if (on) {
        grain(t, 1900, 0.7, 0.008, 0.07, pan, 0.15);
        sub(t, 240, 190, 0.1, 0.13, 0.003, pan);
        return;
      }
      grain(t, 4200, 1.2, 0.012, 0.22, pan, 0.1);
      sub(t, 120, 70, 0.12, 0.3, 0.004, pan);
      bubble(t + 0.01, rnd(160, 200), 0.11, 0.17, pan, 0.25);
    },
    erupt(_, x) {
      const t = rig!.ctx.currentTime, pan = panOf(x) * 0.4;
      [[329.63, 0.07, 2.6], [493.88, 0.05, 2.2], [659.25, 0.042, 1.9], [987.77, 0.017, 1.4]].forEach(([f, a, d], i) => {
        [-1, 1].forEach((side) => {
          const o = rig!.ctx.createOscillator(), v = voice(pan + side * 0.25, 0.7);
          o.frequency.value = f * (1 + side * 0.0012);
          o.connect(v);
          v.gain.setValueAtTime(0.0001, t + i * 0.035);
          v.gain.exponentialRampToValueAtTime(a, t + i * 0.035 + 0.06);
          v.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.035 + d);
          o.start(t + i * 0.035); o.stop(t + i * 0.035 + d + 0.05);
        });
      });
      sweep(t + 0.05, "lowpass", 500, 140, 2.2, 0.035, 0.6, 0, 0.6);
      rig!.humG.gain.setTargetAtTime(0.022, t + 0.4, 0.8);
    },
    retract(_, x) {
      const t = rig!.ctx.currentTime, pan = panOf(x);
      for (let i = 0; i < 16; i++) grain(t + rnd(0, 0.22), rnd(1400, 4200) * (1 - i * 0.03), rnd(5, 10), rnd(0.008, 0.02), rnd(0.015, 0.045), pan + rnd(-0.3, 0.3), 0.3);
      sweep(t, "bandpass", 380, 2600, 0.42, 0.07, 0.3, pan, 0.4);
      bubble(t + 0.36, 130, 0.22, 0.16, pan, 0.3);
      rig!.humG.gain.setTargetAtTime(0.0001, t, 0.12);
    },
    plop(v, x) { bubble(rig!.ctx.currentTime, rnd(140, 180), 0.16, Math.min(0.08 + v * 0.03, 0.22), panOf(x), 0.25); },
    plip(i, x) { bubble(rig!.ctx.currentTime, rnd(620, 980) + i * 120, 0.06, 0.05, panOf(x), 0.35); },
    splash(s, x) {
      const t = rig!.ctx.currentTime, pan = panOf(x);
      grain(t, 1800, 0.7, 0.06, 0.09 + 0.08 * s, pan, 0.3);
      bubble(t, rnd(220, 280), 0.09, 0.12, pan, 0.25);
      for (let i = 0; i < 3 + 4 * s; i++) bubble(t + rnd(0.005, 0.07), rnd(700, 1700), rnd(0.03, 0.06), rnd(0.03, 0.06), pan + rnd(-0.4, 0.4), 0.4);
    },
    tick(r, x) { bubble(rig!.ctx.currentTime, 1400 + (0.066 - r) * 9000, 0.03, 0.035, panOf(x), 0.4); },
  };
  function flushAudio(dt: number) {
    if (!rig || rig.ctx.state !== "running" || muted) { S.events.length = 0; return; }
    for (const [type, a, x] of S.events) SFX[type](a, x);
    S.events.length = 0;
    const now = rig.ctx.currentTime;
    const v = Math.abs(S.body.v) + 0.5 * Math.abs(S.head.v);
    rig.flowG.gain.setTargetAtTime(Math.min(v * 0.03, 0.12), now, 0.04);
    rig.flowF.frequency.setTargetAtTime(220 + v * 90, now, 0.05);
    rig.flowP.pan.setTargetAtTime(panOf(S.body.x), now, 0.05);
    bubbleDebt += Math.min(v, 9) * 7 * dt;
    while (bubbleDebt > 1) {
      bubbleDebt -= 1;
      const big = Math.random() < 0.35;
      bubble(now + rnd(0, 0.016), big ? rnd(110, 190) : rnd(240, 560 + v * 30), big ? rnd(0.08, 0.14) : rnd(0.025, 0.06),
        Math.min(0.025 + v * 0.008, 0.09) * (big ? 1.3 : 1), panOf(S.body.x + rnd(-0.4, 0.4)), 0.2);
    }
    crackleDebt += S.hover.x * 22 * dt;
    while (crackleDebt > 1) {
      crackleDebt -= 1;
      grain(now + rnd(0, 0.016), rnd(3000, 8500), rnd(8, 14), rnd(0.004, 0.012), rnd(0.008, 0.022) * (0.4 + S.hover.x), panOf(S.body.x + rnd(-0.3, 0.3)), 0.35);
    }
  }
  function setMuted(m: boolean) {
    muted = m;
    if (rig) rig.out.gain.setTargetAtTime(m ? 0 : 0.85, rig.ctx.currentTime, 0.02);
  }

  function setOn(on: boolean) {
    opts.onHint();
    if (S.on === on) return;
    S.on = on;
    btn.setAttribute("aria-checked", String(on));
    const dir = on ? 1 : -1, carried = -S.body.v * dir;
    S.events.push(["flip", on ? 1 : 0, S.head.x]);
    if (!S.drag && carried > 3 && !reduceMotion.matches) splash(-dir, carried);
    if (!S.drag) { S.head.v += on ? 4.2 : -4.2; S.wob.v -= 2.2; }
  }
  const rubber = (x: number) => {
    const ex = Math.abs(x) - L;
    return ex > 0 ? Math.sign(x) * (L + ex / (1 + ex * 6)) : x;
  };
  function onDown(e: PointerEvent) {
    if (e.button !== 0 || S.press) return;
    audioInit();
    btn.setPointerCapture(e.pointerId);
    const [lx, ly] = local(e);
    const g = toGround(lx, ly);
    S.press = { id: e.pointerId, sx: e.clientX, sy: e.clientY, off: S.mag.x - g[0], dragging: false, lx: g[0], lt: e.timeStamp, vel: 0 };
    e.preventDefault();
  }
  function onMove(e: PointerEvent) {
    const p = S.press;
    if (!p || p.id !== e.pointerId) return;
    const [lx, ly] = local(e);
    const g = toGround(lx, ly);
    if (!p.dragging && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 5) {
      p.dragging = true;
      btn.style.cursor = "grabbing";
    }
    if (!p.dragging) return;
    S.drag = { x: rubber(g[0] + p.off) };
    const dt = (e.timeStamp - p.lt) / 1000;
    if (dt > 0) { p.vel += ((g[0] - p.lx) / dt - p.vel) * 0.5; p.lx = g[0]; p.lt = e.timeStamp; }
  }
  function release(e: PointerEvent, cancelled: boolean) {
    const p = S.press;
    if (!p || p.id !== e.pointerId) return;
    S.press = null;
    btn.style.cursor = "pointer";
    if (p.dragging && S.drag) {
      const stale = e.timeStamp - p.lt > 90;
      let on = S.drag.x > 0;
      if (!stale && Math.abs(p.vel) > 2.2) on = p.vel > 0;
      S.drag = null;
      setOn(on);
    } else if (!cancelled) {
      setOn(!S.on);
    }
  }
  const onUp = (e: PointerEvent) => release(e, false);
  const onCancel = (e: PointerEvent) => release(e, true);
  let lastKeyToggle = -1e9;
  function onKey(e: KeyboardEvent) {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (e.repeat) return;
      audioInit();
      lastKeyToggle = e.timeStamp;
      setOn(!S.on);
    } else if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); audioInit(); setOn(true); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); audioInit(); setOn(false); }
  }
  const onKeyUp = (e: KeyboardEvent) => { if (e.key === " ") e.preventDefault(); };
  const onClick = (e: MouseEvent) => {
    if (e.detail === 0 && e.timeStamp - lastKeyToggle > 600) { audioInit(); setOn(!S.on); }
  };
  const onRootMove = (e: PointerEvent) => {
    const [x, y] = local(e);
    S.cursor.sx = x; S.cursor.sy = y; S.cursor.inside = true;
  };
  const onRootLeave = () => { S.cursor.inside = false; };
  const onVisibility = () => {
    if (!rig) return;
    if (document.hidden) { rig.flowG.gain.setValueAtTime(0, rig.ctx.currentTime); rig.humG.gain.setValueAtTime(0, rig.ctx.currentTime); }
    else if (S.erupted && S.on) rig.humG.gain.setTargetAtTime(0.022, rig.ctx.currentTime, 0.4);
  };

  if (!opts.thumbnail) {
    btn.addEventListener("pointerdown", onDown);
    btn.addEventListener("pointermove", onMove);
    btn.addEventListener("pointerup", onUp);
    btn.addEventListener("pointercancel", onCancel);
    btn.addEventListener("keydown", onKey);
    btn.addEventListener("keyup", onKeyUp);
    btn.addEventListener("click", onClick);
    root.addEventListener("pointermove", onRootMove);
    root.addEventListener("pointerleave", onRootLeave);
    document.addEventListener("visibilitychange", onVisibility);
  }

  let raf = 0, last = performance.now(), ema = 16, frames = 0, sinceAdapt = 0, shown = false, vsync = 16.7, slowFrames = 0;
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const raw = now - last;
    const dt = Math.min(raw / 1000, 1 / 20);
    last = now;
    if (!onScreen) return;
    if (resizePending) { resizePending = false; resize(); }
    const g = toGround(S.cursor.sx, S.cursor.sy);
    S.cursor.x = g[0]; S.cursor.z = g[1];
    S.focusVisible = btn.matches(":focus-visible");
    advance(dt);
    render();
    flushAudio(dt);
    if (!shown) { shown = true; canvas.style.opacity = "1"; }
    if (document.visibilityState === "visible" && raw < 250) {
      frames++; sinceAdapt++;
      ema += (raw - ema) * 0.05;
      vsync = Math.min(Math.max(raw, 4), vsync + 0.02);
    }
    slowFrames = ema > vsync * 1.3 ? slowFrames + 1 : 0;
    if (frames > 120 && sinceAdapt > 180 && slowFrames > 90 && quality > 0.7) {
      quality = Math.max(0.7, quality * 0.9); sinceAdapt = 0; slowFrames = 0; resizePending = true;
    }
  }
  resize();
  updateCamera();
  raf = requestAnimationFrame(frame);
  const demo = opts.thumbnail ? window.setTimeout(() => setOn(true), 900) : 0;

  return {
    setMuted,
    destroy() {
      cancelAnimationFrame(raf);
      clearTimeout(demo);
      ro.disconnect();
      io.disconnect();
      btn.removeEventListener("pointerdown", onDown);
      btn.removeEventListener("pointermove", onMove);
      btn.removeEventListener("pointerup", onUp);
      btn.removeEventListener("pointercancel", onCancel);
      btn.removeEventListener("keydown", onKey);
      btn.removeEventListener("keyup", onKeyUp);
      btn.removeEventListener("click", onClick);
      root.removeEventListener("pointermove", onRootMove);
      root.removeEventListener("pointerleave", onRootLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      rig?.ctx.close();
    },
  };
}

const label = "ui-sans-serif, -apple-system, system-ui, sans-serif";

export function FerroToggle({ thumbnail = false }: { thumbnail?: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const handle = useRef<Handle | null>(null);
  const [failed, setFailed] = useState(false);
  const [hint, setHint] = useState(true);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(muted);

  useEffect(() => {
    const root = rootRef.current, canvas = canvasRef.current, btn = btnRef.current;
    if (!root || !canvas || !btn) return;
    try {
      handle.current = mountFerro(root, canvas, btn, { thumbnail, muted: mutedRef.current, onHint: () => setHint(false) });
    } catch {
      handle.current = null;
    }
    if (!handle.current) setFailed(true);
    return () => {
      handle.current?.destroy();
      handle.current = null;
    };
  }, [thumbnail]);

  useEffect(() => {
    mutedRef.current = muted;
    handle.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    if (thumbnail) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (e.key === "m" || e.key === "M") setMuted((m) => !m);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [thumbnail]);

  return (
    <div
      ref={rootRef}
      className={thumbnail ? undefined : "craft-fill"}
      style={{
        position: "relative", overflow: "hidden", background: "#c3bdb3",
        width: "100%", height: thumbnail ? undefined : "100%", minHeight: thumbnail ? undefined : 520,
        aspectRatio: thumbnail ? "4 / 3" : undefined, pointerEvents: thumbnail ? "none" : undefined,
        userSelect: "none", WebkitUserSelect: "none",
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden
        style={{
          position: "absolute", inset: 0, width: "100%", height: "100%", display: "block",
          opacity: 0, transition: "opacity 1100ms cubic-bezier(.2, .7, .2, 1)",
        }}
      />
      <button
        ref={btnRef}
        type="button"
        role="switch"
        aria-checked="false"
        aria-label="Dark mode"
        tabIndex={thumbnail ? -1 : 0}
        style={{
          position: "absolute", left: 0, top: 0, width: 1, height: 1, margin: 0, padding: 0, border: 0,
          background: "transparent", borderRadius: 999, cursor: "pointer", touchAction: "none", outline: "none",
          WebkitTapHighlightColor: "transparent",
        }}
      />
      {failed ? (
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", font: `500 14px/1.5 ${label}`, color: "#4a443b" }}>
          This switch needs WebGL 2.
        </div>
      ) : null}
      {thumbnail ? null : (
        <>
          <div
            aria-hidden
            style={{
              position: "absolute", left: 0, right: 0, bottom: "max(64px, 11%)", textAlign: "center", pointerEvents: "none",
              font: `500 10.5px/1 ${label}`, letterSpacing: ".26em", textTransform: "uppercase", color: "rgba(52, 46, 38, .40)",
              opacity: hint ? 1 : 0, transform: hint ? "none" : "translateY(6px)",
              transition: "opacity 900ms ease, transform 900ms cubic-bezier(.2, .7, .2, 1)",
            }}
          >
            Click, drag or press space
          </div>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-pressed={!muted}
            aria-label="Sound"
            style={{
              position: "absolute", top: 16, left: 16, padding: "7px 12px", border: "1px solid rgba(52, 46, 38, .18)",
              borderRadius: 999, background: "rgba(255, 255, 255, .28)", backdropFilter: "blur(6px)", cursor: "pointer",
              font: `500 10.5px/1 ${label}`, letterSpacing: ".18em", textTransform: "uppercase", color: "rgba(52, 46, 38, .7)",
            }}
          >
            Sound {muted ? "off" : "on"}
          </button>
          <p
            style={{
              position: "absolute", left: "50%", bottom: 16, transform: "translateX(-50%)", width: "max-content",
              maxWidth: "calc(100% - 32px)", margin: 0, padding: "6px 14px", textAlign: "center", borderRadius: 999,
              background: "rgba(236, 232, 225, .72)", backdropFilter: "blur(6px)",
              font: `500 11px/1.5 ${label}`, color: "rgba(52, 46, 38, .75)",
            }}
          >
            Not my work. Ferro Toggle was made by{" "}
            <a href="https://github.com/argofowl" target="_blank" rel="noreferrer" style={{ color: "inherit", textDecoration: "underline" }}>argofowl</a>
            {" "}and is ported here under the{" "}
            <a href="https://github.com/argofowl/ferro-toggle/blob/main/LICENSE" target="_blank" rel="noreferrer" style={{ color: "inherit", textDecoration: "underline" }}>MIT license</a>.{" "}
            <a href="https://github.com/argofowl/ferro-toggle" target="_blank" rel="noreferrer" style={{ color: "inherit", textDecoration: "underline" }}>See the original</a>.
          </p>
        </>
      )}
    </div>
  );
}
