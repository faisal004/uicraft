"use client";

import { useEffect, useRef, useState } from "react";

const COUNT = 144;
const GRAIN = 36;
const EXTENT = 1.16;
const TAU = Math.PI * 2;
const CUP = 0.285;
const HALF_WALL = 0.016;
const deg = (value: number) => (value * Math.PI) / 180;

const RINGS = [
  { radius: 0.765, gap: deg(200), open: 0.3 },
  { radius: 0.525, gap: deg(15), open: 0.29 },
  { radius: CUP, gap: deg(165), open: 0.27 },
];
const BARS = [
  { angle: deg(163), from: 0.765, to: 1.01 },
  { angle: deg(318), from: 0.525, to: 0.765 },
  { angle: deg(98), from: 0.285, to: 0.525 },
];

const turn = (a: number) => a - TAU * Math.round(a / TAU);
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function wallAt(x: number, y: number) {
  const r = Math.hypot(x, y) || 1e-6;
  const a = Math.atan2(y, x);
  let distance = 1 - r;
  let nx = -x / r;
  let ny = -y / r;
  const near = (px: number, py: number) => {
    const dx = x - px;
    const dy = y - py;
    const length = Math.hypot(dx, dy) || 1e-6;
    if (length - HALF_WALL < distance) {
      distance = length - HALF_WALL;
      nx = dx / length;
      ny = dy / length;
    }
  };
  for (const ring of RINGS) {
    const off = turn(a - ring.gap);
    const half = ring.open / ring.radius / 2;
    const angle = Math.abs(off) < half ? ring.gap + (off < 0 ? -half : half) : a;
    near(Math.cos(angle) * ring.radius, Math.sin(angle) * ring.radius);
  }
  for (const bar of BARS) {
    const cx = Math.cos(bar.angle);
    const cy = Math.sin(bar.angle);
    const along = clamp(x * cx + y * cy, bar.from, bar.to);
    near(cx * along, cy * along);
  }
  return { distance, nx, ny };
}

function createMercury() {
  const x = new Float32Array(COUNT);
  const y = new Float32Array(COUNT);
  const ox = new Float32Array(COUNT);
  const oy = new Float32Array(COUNT);
  const vx = new Float32Array(COUNT);
  const vy = new Float32Array(COUNT);
  const pairA = new Int32Array(COUNT * COUNT);
  const pairB = new Int32Array(COUNT * COUNT);
  const density = new Float32Array(COUNT);
  const crowd = new Float32Array(COUNT);

  function pour(kick: number) {
    const across = 6;
    for (let i = 0; i < COUNT; i++) {
      const row = i % across;
      const column = Math.floor(i / across) - COUNT / across / 2;
      const r = (0.883 + (row - (across - 1) / 2) * 0.029) * GRAIN;
      const a = deg(80) + (column * 1.02) / (0.883 * GRAIN) + (row % 2) * 0.014;
      x[i] = Math.cos(a) * r;
      y[i] = Math.sin(a) * r;
      vx[i] = (Math.random() - 0.5) * kick;
      vy[i] = (Math.random() - 0.5) * kick;
    }
  }

  const REACH = 2.6;
  const REST = 2.7;
  const STIFF = 4000;
  function step(dt: number, tiltX: number, tiltY: number) {
    const drag = Math.exp(-dt * 0.55);
    for (let i = 0; i < COUNT; i++) {
      const r = Math.hypot(x[i], y[i]);
      const dish = r < (CUP - 0.01) * GRAIN ? 15 : 0;
      vx[i] = (vx[i] + (tiltX * 118 - x[i] * dish) * dt) * drag;
      vy[i] = (vy[i] + (tiltY * 118 - y[i] * dish) * dt) * drag;
    }
    let pairs = 0;
    for (let i = 0; i < COUNT; i++) {
      for (let j = i + 1; j < COUNT; j++) {
        const dx = x[j] - x[i];
        if (dx > REACH || dx < -REACH) continue;
        const dy = y[j] - y[i];
        const d2 = dx * dx + dy * dy;
        if (d2 >= REACH * REACH || d2 < 1e-8) continue;
        pairA[pairs] = i;
        pairB[pairs++] = j;
        const q = 1 - Math.sqrt(d2) / REACH;
        const shareX = (vx[j] - vx[i]) * q * dt * 2.2;
        const shareY = (vy[j] - vy[i]) * q * dt * 2.2;
        vx[i] += shareX;
        vy[i] += shareY;
        vx[j] -= shareX;
        vy[j] -= shareY;
      }
    }
    density.fill(0);
    crowd.fill(0);
    for (let i = 0; i < COUNT; i++) {
      ox[i] = x[i];
      oy[i] = y[i];
      x[i] += vx[i] * dt;
      y[i] += vy[i] * dt;
    }
    for (let k = 0; k < pairs; k++) {
      const i = pairA[k];
      const j = pairB[k];
      const q = Math.max(0, 1 - Math.hypot(x[j] - x[i], y[j] - y[i]) / REACH);
      density[i] += q * q;
      density[j] += q * q;
      crowd[i] += q * q * q;
      crowd[j] += q * q * q;
    }
    for (let k = 0; k < pairs; k++) {
      const i = pairA[k];
      const j = pairB[k];
      const dx = x[j] - x[i];
      const dy = y[j] - y[i];
      const length = Math.hypot(dx, dy) || 1e-6;
      const q = Math.max(0, 1 - length / REACH);
      const pressure = STIFF * ((density[i] + density[j]) / 2 - REST);
      const push = STIFF * ((crowd[i] + crowd[j]) / 2);
      const force = clamp(dt * dt * (pressure * q + push * q * q) * 0.5, -0.06, 0.06) / length;
      x[i] -= dx * force;
      y[i] -= dy * force;
      x[j] += dx * force;
      y[j] += dy * force;
    }
    for (let i = 0; i < COUNT; i++) {
      for (let pass = 0; pass < 2; pass++) {
        const wall = wallAt(x[i] / GRAIN, y[i] / GRAIN);
        const depth = 0.021 - wall.distance;
        if (depth <= 0) break;
        x[i] += wall.nx * depth * GRAIN;
        y[i] += wall.ny * depth * GRAIN;
      }
      vx[i] = (x[i] - ox[i]) / dt;
      vy[i] = (y[i] - oy[i]) / dt;
      const speed = Math.hypot(vx[i], vy[i]);
      if (speed > 95) {
        vx[i] *= 95 / speed;
        vy[i] *= 95 / speed;
      }
    }
  }

  function inCup() {
    let inside = 0;
    for (let i = 0; i < COUNT; i++) if (Math.hypot(x[i], y[i]) < CUP * GRAIN) inside++;
    return inside;
  }

  return { x, y, pour, step, inCup };
}

const SPLAT_VS = `#version 300 es
layout(location = 0) in vec2 aAt;
uniform float uPixels, uRadius;
void main() {
  gl_Position = vec4(aAt.x / ${EXTENT}, -aAt.y / ${EXTENT}, 0.0, 1.0);
  gl_PointSize = uRadius / ${EXTENT} * uPixels;
}`;

const SPLAT_FS = `#version 300 es
precision highp float;
uniform vec4 uWeight;
out vec4 color;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float k = max(1.0 - dot(q, q), 0.0);
  color = uWeight * k * k;
}`;

const TOY_VS = `#version 300 es
out vec2 vAt;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2.0 - 1.0;
  vAt = vec2(p.x, -p.y) * ${EXTENT};
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const TOY_FS = `#version 300 es
precision highp float;
in vec2 vAt;
uniform sampler2D uFluid, uWalls;
uniform vec2 uTilt;
uniform float uWon;
out vec4 color;

const vec3 LIGHT = vec3(-0.42, -0.6, 0.68);
const float DEEP = 0.085;

vec2 fluid(vec2 p) { return texture(uFluid, vec2(p.x, -p.y) / ${(EXTENT * 2).toFixed(2)} + 0.5).rg; }
float walls(vec2 p) { return texture(uWalls, p / ${(EXTENT * 2).toFixed(2)} + 0.5).r; }
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float box(vec2 p, vec2 size, float soft) {
  vec2 d = abs(p) - size;
  return 1.0 - smoothstep(-soft, soft, max(d.x, d.y));
}
vec3 room(vec3 r) {
  vec2 q = r.xy + uTilt * 0.3;
  vec3 c = mix(vec3(0.3, 0.33, 0.38), vec3(0.86, 0.89, 0.93), smoothstep(0.55, -0.75, q.y));
  c = mix(c, vec3(0.05, 0.06, 0.1), exp(-pow((q.y - 0.42 - q.x * 0.16) / 0.13, 2.0)) * 0.92);
  c = mix(c, vec3(0.1, 0.12, 0.18), smoothstep(0.62, 0.98, length(q)) * 0.7);
  float window = box(q - vec2(-0.36, -0.42), vec2(0.2, 0.19), 0.03);
  window *= 1.0 - box(q - vec2(-0.36, -0.42), vec2(0.012, 0.3), 0.01);
  window *= 1.0 - box(q - vec2(-0.36, -0.42), vec2(0.3, 0.012), 0.01);
  return c + window * 0.95;
}
float dome(vec2 p) {
  vec2 f = fluid(p);
  float t = clamp((f.x - 0.5) / 0.4, 0.0, 1.0);
  return 0.034 * sqrt(t * (2.0 - t)) + 0.075 * smoothstep(0.0, 1.15, f.y);
}
float star(vec2 p, float r) {
  float a = atan(p.x, -p.y), s = 6.2831853 / 5.0;
  a = abs(mod(a + s * 0.5, s) - s * 0.5);
  vec2 q = length(p) * vec2(sin(a), cos(a));
  vec2 tip = vec2(0.0, r), dip = r * 0.42 * vec2(sin(s * 0.5), cos(s * 0.5));
  vec2 e = dip - tip;
  return ((q.x - tip.x) * e.y - (q.y - tip.y) * e.x) / -length(e);
}

vec3 ground(vec2 p, float px) {
  float r = length(p);
  vec3 c = mix(vec3(0.045, 0.1, 0.2), vec3(0.025, 0.055, 0.125), smoothstep(0.1, 1.0, r));
  vec3 print = vec3(0.17, 0.3, 0.46);
  float rays = abs(fract(atan(p.y, p.x) / 6.2831853 * 72.0) - 0.5) / 72.0 * 6.2831853 * r;
  float tick = 1.0 - smoothstep(0.0015, 0.0015 + px, rays);
  c = mix(c, print, tick * 0.5 * step(0.925, r) * step(r, 0.965));
  for (int i = 0; i < 3; i++) {
    float line = abs(r - (0.405 + 0.24 * float(i)));
    float dash = smoothstep(0.42, 0.5, abs(fract(atan(p.y, p.x) / 6.2831853 * (24.0 + 16.0 * float(i))) - 0.5) * 2.0);
    c = mix(c, print, (1.0 - smoothstep(0.0022, 0.0022 + px, line)) * dash * 0.75);
  }
  float cup = 1.0 - smoothstep(${CUP} - 0.02, ${CUP}, r);
  vec3 target = mix(vec3(0.93, 0.7, 0.24), vec3(0.8, 0.5, 0.13), smoothstep(0.0, ${CUP}, length(p - vec2(-0.06, -0.09))));
  target = mix(target, vec3(0.78, 0.17, 0.12), 1.0 - smoothstep(-px, px, star(p, 0.17)));
  c = mix(c, target * (1.0 + uWon * 0.25), cup);
  return c * (0.97 + 0.06 * hash(floor(p * 420.0)));
}

void main() {
  vec2 p = vAt;
  float r = length(p);
  float px = fwidth(p.x) * 1.2;
  vec3 light = normalize(LIGHT + vec3(uTilt * -0.25, 0.0));
  vec3 c;

  float hit = -1.0;
  vec2 q = p;
  for (int i = 0; i < 12; i++) {
    float t = float(i) / 11.0;
    q = p + uTilt * DEEP * t;
    if (walls(q) < 0.0) { hit = t; break; }
  }
  vec2 base = p + uTilt * DEEP;
  float open = walls(base);

  c = ground(base, px);
  float shade = 0.0;
  for (int i = 1; i <= 8; i++) shade += 1.0 - smoothstep(-0.004, 0.014, walls(base + light.xy * 0.011 * float(i)));
  c *= 1.0 - 0.6 * min(shade / 5.0, 1.0);
  c *= mix(0.55, 1.0, smoothstep(0.0, 0.05, open));
  c *= mix(0.45, 1.0, smoothstep(0.99, 0.84, length(base + light.xy * 0.05)));

  vec2 wet = p + uTilt * DEEP * 0.75;
  c *= 1.0 - 0.72 * smoothstep(0.08, 0.95, fluid(wet + light.xy * 0.035).y);
  c *= 1.0 - 0.5 * smoothstep(0.1, 0.6, fluid(wet + light.xy * 0.012).x);

  vec2 f = fluid(wet);
  float cover = smoothstep(0.5 - fwidth(f.x), 0.5 + fwidth(f.x), f.x);
  if (cover > 0.003) {
    float e = 0.0045;
    vec2 slope = vec2(dome(wet + vec2(e, 0.0)) - dome(wet - vec2(e, 0.0)), dome(wet + vec2(0.0, e)) - dome(wet - vec2(0.0, e))) / (2.0 * e);
    vec3 n = normalize(vec3(-slope, 1.0));
    vec3 ref = reflect(vec3(0.0, 0.0, -1.0), n);
    vec3 metal = room(ref);
    vec2 seen = wet + ref.xy * 0.11;
    vec3 around = mix(ground(seen, 0.004) * 1.4, vec3(0.93, 0.89, 0.78) * 0.85, 1.0 - smoothstep(0.0, 0.01, walls(seen)));
    metal = mix(metal, around, 0.55 * smoothstep(0.55, 0.95, length(ref.xy)));
    metal *= mix(0.62, 1.0, smoothstep(0.0, 0.06, open));
    c = mix(c, metal, cover);
  }

  if (hit >= 0.0 && r < 1.0) {
    vec2 g = normalize(vec2(walls(q + vec2(0.004, 0.0)) - walls(q - vec2(0.004, 0.0)), walls(q + vec2(0.0, 0.004)) - walls(q - vec2(0.0, 0.004))) + 1e-5);
    float side = dot(g, light.xy);
    vec3 ivory = vec3(0.95, 0.91, 0.81);
    if (hit > 0.0) c = ivory * (0.42 + 0.22 * side) * (1.0 - 0.45 * hit);
    else {
      float bevel = smoothstep(-0.011, 0.0, walls(p));
      c = ivory * (0.9 + 0.2 * side * bevel);
      c += pow(max(side, 0.0), 3.0) * bevel * 0.25;
    }
  }

  float lid = smoothstep(1.0, 0.98, r);
  vec2 g = p + uTilt * 0.34;
  float glare = smoothstep(0.98, 0.9, length(p)) * smoothstep(0.93, 1.02, length(p - vec2(0.27, 0.36) + uTilt * 0.16));
  float streak = box(vec2(g.x * 0.77 + g.y * 0.64 + 0.32, 0.0), vec2(0.055, 1.0), 0.012) + 0.6 * box(vec2(g.x * 0.77 + g.y * 0.64 + 0.2, 0.0), vec2(0.016, 1.0), 0.01);
  c += lid * (glare * 0.13 + streak * 0.045 * smoothstep(1.0, 0.6, r));

  if (r > 0.985) {
    float u = (r - 0.985) / 0.155;
    float across = clamp(u * 2.0 - 1.0, -1.0, 1.0);
    vec2 out2 = p / r;
    vec3 n = normalize(vec3(out2 * across * 1.05, sqrt(max(1.0 - across * across * 0.86, 0.02))));
    vec3 ref = reflect(vec3(0.0, 0.0, -1.0), n);
    vec3 tin = vec3(0.83, 0.13, 0.1) * (0.34 + 0.8 * max(dot(n, light), 0.0));
    tin += room(ref) * (0.05 + 0.3 * pow(1.0 - n.z, 2.0));
    tin += pow(max(dot(ref, light), 0.0), 42.0) * 0.85;
    float stripe = 1.0 - smoothstep(0.045, 0.045 + px * 8.0, abs(u - 0.5));
    tin = mix(tin, vec3(0.96, 0.83, 0.5) * (0.4 + 0.72 * max(dot(n, light), 0.0)), stripe);
    tin *= mix(0.35, 1.0, smoothstep(0.0, 0.1, u));
    c = mix(c, tin, smoothstep(0.985, 0.985 + px, r));
  }
  float alpha = 1.0 - smoothstep(1.14 - px, 1.14, r);
  c = pow(clamp(c, 0.0, 1.0), vec3(0.92));
  color = vec4(c * alpha, alpha);
}`;

type Report = (share: number, seconds: number, won: boolean) => void;

function createToy(canvas: HTMLCanvasElement, stage: HTMLElement, body: HTMLElement, shadow: HTMLElement, auto: boolean, report: Report) {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!context || !(context.getExtension("EXT_color_buffer_float") || context.getExtension("EXT_color_buffer_half_float"))) return null;
  const gl = context;

  function program(vs: string, fs: string) {
    const made = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader));
      gl.attachShader(made, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(made);
    return made;
  }
  function texture(size: number, format: number, layout: number, type: number, data: Float32Array | null) {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texImage2D(gl.TEXTURE_2D, 0, format, size, size, 0, layout, type, data);
    for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, gl.LINEAR);
    for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
    return made;
  }

  const splatProgram = program(SPLAT_VS, SPLAT_FS);
  const toyProgram = program(TOY_VS, TOY_FS);
  const at = (from: WebGLProgram, name: string) => gl.getUniformLocation(from, name);
  const uPixels = at(splatProgram, "uPixels");
  const uRadius = at(splatProgram, "uRadius");
  const uWeight = at(splatProgram, "uWeight");
  const uTilt = at(toyProgram, "uTilt");
  const uWon = at(toyProgram, "uWon");

  const FIELD = 640;
  const MAP = 640;
  const map = new Float32Array(MAP * MAP);
  for (let j = 0; j < MAP; j++) {
    for (let i = 0; i < MAP; i++) {
      map[j * MAP + i] = wallAt(((i + 0.5) / MAP - 0.5) * 2 * EXTENT, ((j + 0.5) / MAP - 0.5) * 2 * EXTENT).distance;
    }
  }
  const wallMap = texture(MAP, gl.R16F, gl.RED, gl.FLOAT, map);
  const field = texture(FIELD, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, null);
  const target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, field, 0);
  const points = new Float32Array(COUNT * 2);
  const buffer = gl.createBuffer();
  const pointArray = gl.createVertexArray();
  const emptyArray = gl.createVertexArray();
  gl.bindVertexArray(pointArray);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, points.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const mercury = createMercury();
  const tilt = { x: 0, y: 0, vx: 0, vy: 0 };
  const wish = { x: 0, y: 0 };
  let guided = auto;
  let clock = 0;
  let playing = 0;
  let settled = 0;
  let won = false;
  let glow = 0;
  let share = -1;
  let shownSecond = -1;

  function restart() {
    mercury.pour(60);
    playing = settled = 0;
    won = false;
    share = shownSecond = -1;
  }

  function draw() {
    for (let i = 0; i < COUNT; i++) {
      points[i * 2] = mercury.x[i] / GRAIN;
      points[i * 2 + 1] = mercury.y[i] / GRAIN;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, FIELD, FIELD);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(splatProgram);
    gl.bindVertexArray(pointArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, points);
    gl.uniform1f(uPixels, FIELD);
    for (const [radius, red, green] of [[2.8, 1, 0], [5.6, 0, 1]]) {
      const weight = 3 / (Math.PI * radius * radius);
      gl.uniform1f(uRadius, radius / GRAIN);
      gl.uniform4f(uWeight, red * weight, green * weight, 0, 0);
      gl.drawArrays(gl.POINTS, 0, COUNT);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(toyProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, field);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, wallMap);
    gl.uniform1i(at(toyProgram, "uFluid"), 0);
    gl.uniform1i(at(toyProgram, "uWalls"), 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(uTilt, tilt.x, tilt.y);
    gl.uniform1f(uWon, glow);
    gl.bindVertexArray(emptyArray);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    body.style.transform = `rotateX(${(-tilt.y * 15).toFixed(2)}deg) rotateY(${(tilt.x * 15).toFixed(2)}deg)`;
    shadow.style.transform = `translate(${(3 - tilt.x * 3).toFixed(2)}%, ${(6 - tilt.y * 3).toFixed(2)}%)`;
  }

  function advance(dt: number) {
    clock += dt;
    if (guided) {
      wish.x = Math.cos(clock * 0.8 + 1.2) * 0.62;
      wish.y = Math.sin(clock * 0.8 + 1.2) * 0.62;
    }
    tilt.vx += ((wish.x - tilt.x) * 120 - tilt.vx * 17) * dt;
    tilt.vy += ((wish.y - tilt.y) * 120 - tilt.vy * 17) * dt;
    tilt.x += tilt.vx * dt;
    tilt.y += tilt.vy * dt;
    for (let k = 0; k < 6; k++) mercury.step(dt / 6, tilt.x, tilt.y);
    const inside = mercury.inCup();
    settled = inside === COUNT ? settled + dt : 0;
    if (!won && !guided) playing += dt;
    if (settled > 0.5 && !won) {
      won = true;
      share = -1;
    }
    glow += ((won ? 1 : 0) - glow) * (1 - Math.exp(-dt * 4));
    const percent = Math.floor((inside / COUNT) * 100);
    const second = Math.floor(playing);
    if (percent !== share || second !== shownSecond) {
      share = percent;
      shownSecond = second;
      report(won ? 100 : percent, second, won);
    }
  }

  let frame = 0;
  let last = 0;
  let visible = false;
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const dt = clamp((now - last) / 1000, 0.001, 1 / 30);
    last = now;
    advance(dt);
    draw();
  }
  const sizes = new ResizeObserver(() => {
    const size = Math.max(1, body.clientWidth) * Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.height = Math.round(size);
    draw();
  });
  const views = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    cancelAnimationFrame(frame);
    last = performance.now();
    if (visible) frame = requestAnimationFrame(tick);
  });
  mercury.pour(0);
  for (let i = 0; i < 120; i++) mercury.step(1 / 360, 0, 0);
  sizes.observe(body);
  views.observe(stage);

  return {
    aim(tx: number, ty: number) {
      const length = Math.max(1, Math.hypot(tx, ty));
      guided = false;
      wish.x = tx / length;
      wish.y = ty / length;
    },
    pour: restart,
    stop() {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      views.disconnect();
      gl.deleteTexture(field);
      gl.deleteTexture(wallMap);
      gl.deleteFramebuffer(target);
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(pointArray);
      gl.deleteVertexArray(emptyArray);
      gl.deleteProgram(splatProgram);
      gl.deleteProgram(toyProgram);
    },
  };
}

type MotionPermission = { requestPermission?: () => Promise<"granted" | "denied"> };
const KEYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function MercuryMaze({ thumbnail = false }: { thumbnail?: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const toyRef = useRef<ReturnType<typeof createToy>>(null);
  const keysRef = useRef(new Set<string>());
  const [state, setState] = useState({ share: 0, seconds: 0, won: false });
  const [supported, setSupported] = useState(true);
  const [motion, setMotion] = useState<"off" | "on" | "denied">("off");

  useEffect(() => {
    const stage = stageRef.current;
    const body = bodyRef.current;
    const shadow = shadowRef.current;
    const canvas = canvasRef.current;
    if (!stage || !body || !shadow || !canvas) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    toyRef.current = createToy(canvas, stage, body, shadow, !still, (share, seconds, won) => {
      if (!thumbnail) setState({ share, seconds, won });
    });
    const missing = toyRef.current ? 0 : requestAnimationFrame(() => setSupported(false));
    return () => {
      cancelAnimationFrame(missing);
      toyRef.current?.stop();
      toyRef.current = null;
    };
  }, [thumbnail]);

  useEffect(() => {
    if (motion !== "on") return;
    let level: { beta: number; gamma: number } | null = null;
    const listen = (event: DeviceOrientationEvent) => {
      if (event.beta === null || event.gamma === null) return;
      level ??= { beta: event.beta, gamma: event.gamma };
      toyRef.current?.aim((event.gamma - level.gamma) / 24, (event.beta - level.beta) / 24);
    };
    window.addEventListener("deviceorientation", listen);
    return () => window.removeEventListener("deviceorientation", listen);
  }, [motion]);

  const aim = (event: React.PointerEvent<HTMLDivElement>) => {
    if (motion === "on" || (event.pointerType !== "mouse" && event.type === "pointermove" && !event.currentTarget.hasPointerCapture(event.pointerId))) return;
    const box = event.currentTarget.getBoundingClientRect();
    const half = Math.min(box.width, box.height) * 0.42;
    toyRef.current?.aim((event.clientX - box.left - box.width / 2) / half, (event.clientY - box.top - box.height * 0.46) / half);
  };
  const press = (event: React.KeyboardEvent, down: boolean) => {
    if (!KEYS[event.key]) return;
    event.preventDefault();
    if (down) keysRef.current.add(event.key);
    else keysRef.current.delete(event.key);
    let tx = 0;
    let ty = 0;
    for (const key of keysRef.current) {
      tx += KEYS[key][0];
      ty += KEYS[key][1];
    }
    toyRef.current?.aim(tx * 0.8, ty * 0.8);
  };
  const askMotion = async () => {
    const source = window.DeviceOrientationEvent as unknown as MotionPermission | undefined;
    try {
      const answer = source?.requestPermission ? await source.requestPermission() : source ? "granted" : "denied";
      setMotion(answer === "granted" ? "on" : "denied");
    } catch {
      setMotion("denied");
    }
  };

  return (
    <div
      ref={stageRef}
      className={`${thumbnail ? "pointer-events-none mx-auto aspect-video max-w-md rounded-xl" : "craft-fill not-prose min-h-[34rem]"} relative w-full overflow-hidden bg-[#cfdadd] select-none dark:bg-[#1a2226]`}
    >
      <div
        tabIndex={thumbnail ? undefined : 0}
        role={thumbnail ? undefined : "application"}
        aria-label={thumbnail ? undefined : "Mercury ring puzzle. Use the arrow keys to tilt the toy and roll the mercury into the middle."}
        className="group absolute inset-0 touch-none outline-none"
        style={{ perspective: 1300 }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          aim(event);
        }}
        onPointerMove={aim}
        onPointerUp={(event) => {
          if (event.pointerType !== "mouse" && motion !== "on") toyRef.current?.aim(0, 0);
        }}
        onPointerCancel={() => toyRef.current?.aim(0, 0)}
        onPointerLeave={() => motion !== "on" && toyRef.current?.aim(0, 0)}
        onKeyDown={(event) => press(event, true)}
        onKeyUp={(event) => press(event, false)}
        onBlur={() => {
          if (keysRef.current.size) toyRef.current?.aim(0, 0);
          keysRef.current.clear();
        }}
      >
        <div
          className={`absolute left-1/2 aspect-square -translate-x-1/2 -translate-y-1/2 ${thumbnail ? "top-1/2 h-[88%]" : "top-[46%] w-[min(94%,42rem,76svh)]"}`}
        >
          <div ref={shadowRef} className="absolute inset-[4%] rounded-full bg-[#0b1a22]/45 blur-2xl dark:bg-black/70" />
          <div ref={bodyRef} className="absolute inset-0 rounded-full group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-foreground">
            <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
          </div>
        </div>
      </div>
      {!supported && <p className="absolute inset-0 grid place-items-center text-sm">This toy needs WebGL 2.</p>}
      {!thumbnail && supported && (
        <div data-og-hide className="pointer-events-none absolute inset-x-0 bottom-5 flex flex-col items-center gap-3 px-4 text-center text-[#1b2b33] dark:text-[#d9e4e8]">
          <p className="text-sm font-medium tabular-nums" aria-live={state.won ? "polite" : "off"}>
            {state.won ? `Every drop in, ${state.seconds} seconds` : state.seconds > 2 || state.share > 0 ? `${state.share}% in the cup` : "Tilt the toy. Roll every drop into the middle."}
          </p>
          <div className="pointer-events-auto flex gap-2">
            <button
              type="button"
              onClick={() => toyRef.current?.pour()}
              className="h-11 rounded-full bg-[#1b2b33] px-5 text-sm font-medium text-white transition-transform active:scale-[0.97] dark:bg-[#d9e4e8] dark:text-[#131a1d]"
            >
              {state.won ? "Play again" : "Start over"}
            </button>
            <button
              type="button"
              disabled={motion === "denied"}
              onClick={() => (motion === "on" ? setMotion("off") : void askMotion())}
              className="hidden h-11 rounded-full border border-current/30 px-5 text-sm font-medium transition-transform active:scale-[0.97] disabled:opacity-60 pointer-coarse:block"
            >
              {motion === "on" ? "Use touch" : motion === "denied" ? "Motion is blocked" : "Tilt your phone"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
