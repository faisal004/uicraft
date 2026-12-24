"use client";

import { useEffect, useRef, useState } from "react";

const LENGTH = 13;
const NECK = 2.8;
const TUBE = 9.1;
const LOWEST = 35;
const HIGHEST = 42;
const FIRST_MARK = 0.9;
const PER_DEGREE = 8 / 7;
const COLD = 33.6;
const MAX_BEADS = 10;

type Bead = { from: number; to: number; speed: number };

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const expansion = (degrees: number) => clamp((degrees - LOWEST) * PER_DEGREE + FIRST_MARK, 0, TUBE);
const reading = (top: number) => LOWEST + (top - FIRST_MARK) / PER_DEGREE;

function createColumn(degrees: number) {
  const beads: Bead[] = [];
  const state = { bulb: degrees, gap: 0 };
  const total = () => beads.reduce((sum, bead) => sum + bead.to - bead.from, 0);

  function step(dt: number, warm: number, jolt: number) {
    if (warm > state.bulb) state.bulb += (warm - state.bulb) * (1 - Math.exp(-dt * 0.3));
    else state.bulb += (COLD - state.bulb) * (1 - Math.exp(-dt * 0.7));

    const wanted = expansion(state.bulb);
    const push = wanted - total();
    if (push > 0) {
      if (beads[0] && beads[0].from < 0.03) beads[0].to += push;
      else beads.unshift({ from: 0, to: push, speed: 0 });
    }

    const hard = Math.abs(jolt);
    const sliding = hard > 55;
    for (const bead of beads) {
      if (sliding) bead.speed += (-jolt - 0.55 * hard) * dt;
      bead.speed *= Math.exp(-dt * (sliding ? 32 : 45));
      bead.from += bead.speed * dt;
      bead.to += bead.speed * dt;
    }
    if (hard > 110) {
      for (let i = beads.length - 1; i >= 0; i--) {
        const bead = beads[i];
        if (beads.length >= MAX_BEADS || bead.to - bead.from < 0.9 || Math.random() > dt * 7) continue;
        const cut = bead.from + (bead.to - bead.from) * (0.3 + Math.random() * 0.5);
        beads.splice(i + 1, 0, { from: cut + 0.05, to: bead.to + 0.05, speed: bead.speed + 1.5 + Math.random() * 2 });
        bead.to = cut;
      }
    }

    let room = Math.max(0, total() - wanted);
    let floor = 0;
    for (const bead of beads) {
      if (bead.from < floor) {
        const over = floor - bead.from;
        if (floor === 0 && sliding) {
          const swallowed = Math.min(over, room, bead.to - bead.from);
          room -= swallowed;
          bead.from += swallowed;
        }
        const lift = floor - bead.from;
        bead.from += lift;
        bead.to += lift;
        if (lift > 1e-6) bead.speed = Math.max(bead.speed, 0);
      }
      floor = bead.to;
    }
    let roof = TUBE;
    for (let i = beads.length - 1; i >= 0; i--) {
      const bead = beads[i];
      if (bead.to > roof) {
        const drop = bead.to - roof;
        bead.to -= drop;
        bead.from = Math.max(0, bead.from - drop);
        bead.speed = Math.min(bead.speed, 0);
      }
      roof = bead.from;
    }
    for (let i = beads.length - 1; i >= 0; i--) {
      if (beads[i].to - beads[i].from < 0.012) beads.splice(i, 1);
      else if (i > 0 && beads[i].from - beads[i - 1].to < 0.025) {
        beads[i - 1].to = beads[i].to;
        beads[i - 1].speed = (beads[i - 1].speed + beads[i].speed) / 2;
        beads.splice(i, 1);
      }
    }
    state.gap = Math.max(0, total() - wanted);
  }

  return { beads, state, step, top: () => beads.at(-1)?.to ?? 0 };
}

const VS = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
uniform vec2 uSize, uAt, uAxis, uTouch;
uniform float uDpr, uUnit, uGap, uWarm, uDark;
uniform int uCount;
uniform vec2 uBeads[${MAX_BEADS}];
uniform sampler2D uScale;
out vec4 color;

const vec3 LIGHT = vec3(-0.42, -0.62, 0.66);

float box(vec2 p, vec2 size, float soft) {
  vec2 d = abs(p) - size;
  return 1.0 - smoothstep(-soft, soft, max(d.x, d.y));
}
vec2 toLocal(vec2 p) {
  vec2 d = (p - uAt) / uUnit;
  return vec2(dot(d, uAxis) + ${(LENGTH / 2).toFixed(2)}, dot(d, vec2(-uAxis.y, uAxis.x)));
}
vec2 toWorld(vec2 v) { return uAxis * v.x + vec2(-uAxis.y, uAxis.x) * v.y; }
float waist(float x) { return mix(0.42, 0.8, smoothstep(1.7, 3.1, x)) - 0.05 * smoothstep(11.9, 12.3, x); }
float glass(vec2 q) {
  float x = clamp(q.x, 0.42, 12.2);
  return length(vec2(q.x - x, q.y)) - waist(x);
}
float bulb(vec2 q) {
  float end = 1.62 - min(uGap * 0.12, 0.5);
  float x = clamp(q.x, 0.45, end);
  float d = length(vec2(q.x - x, q.y)) - 0.32;
  float neck = max(abs(q.y) - mix(0.2, 0.05, smoothstep(1.6, 2.2, q.x)), abs(q.x - 1.95) - 0.78);
  if (uGap > 0.02) {
    float stop = mix(2.5, 1.95, min(uGap, 1.0));
    float r = mix(0.2, 0.05, smoothstep(1.6, 2.2, stop));
    neck = max(neck, length(vec2(max(q.x - stop + r, 0.0), q.y)) - r);
  }
  float k = 0.16, h = max(k - abs(d - neck), 0.0) / k;
  return min(d, neck) - h * h * k * 0.25;
}
float column(vec2 q) {
  float d = 1e3;
  for (int i = 0; i < uCount; i++) {
    vec2 b = uBeads[i] + ${NECK.toFixed(1)};
    float r = min(0.088, (b.y - b.x) * 0.5);
    float x = clamp(q.x, b.x + r, b.y - r);
    d = min(d, length(vec2(q.x - x, q.y)) - r);
  }
  return d;
}
vec3 room(vec3 r) {
  vec2 q = r.xy;
  vec3 c = mix(vec3(0.26, 0.3, 0.33), vec3(0.88, 0.91, 0.94), smoothstep(0.55, -0.7, q.y));
  c = mix(c, vec3(0.05, 0.07, 0.08), exp(-pow((q.y - 0.38 - q.x * 0.12) / 0.15, 2.0)) * 0.9);
  c = mix(c, vec3(0.1, 0.13, 0.16), smoothstep(0.7, 1.0, length(q)) * 0.65);
  float window = box(q - vec2(-0.3, -0.42), vec2(0.24, 0.17), 0.04);
  window *= 1.0 - box(q - vec2(-0.3, -0.42), vec2(0.014, 0.3), 0.012);
  return c + window;
}
vec3 paper(vec2 p) {
  vec3 base = mix(vec3(0.83, 0.905, 0.875), vec3(0.062, 0.1, 0.09), uDark);
  vec3 ink = mix(vec3(0.42, 0.66, 0.58), vec3(0.2, 0.36, 0.31), uDark);
  vec2 q = (p - uSize * 0.5) / 22.0;
  vec2 thin = abs(fract(q) - 0.5), bold = abs(fract(q / 5.0) - 0.5);
  float a = 1.0 - smoothstep(0.0, 0.035, 0.5 - max(thin.x, thin.y));
  float b = 1.0 - smoothstep(0.0, 0.012, 0.5 - max(bold.x, bold.y));
  vec2 c = p / uSize - vec2(0.4, 0.3);
  return mix(base, ink, a * 0.2 + b * 0.35) * (1.05 - 0.3 * dot(c, c));
}
vec3 metal(float d, vec2 slope, float size) {
  float k = clamp(1.0 + d / size, 0.0, 0.985);
  vec3 n = vec3(toWorld(slope) * k, sqrt(1.0 - k * k));
  return room(reflect(vec3(0.0, 0.0, -1.0), n));
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 q = toLocal(p);
  float px = 1.0 / (uUnit * uDpr);
  vec3 ember = vec3(1.0, 0.42, 0.16);
  float glow = uWarm * exp(-dot(p - uTouch, p - uTouch) / (uUnit * uUnit * 3.2));

  vec3 c = paper(p);
  float below = glass(toLocal(p + LIGHT.xy * uUnit * 0.62));
  float touch = glass(toLocal(p + LIGHT.xy * uUnit * 0.18));
  float dim = mix(0.34, 0.55, uDark);
  c *= 1.0 - dim * smoothstep(0.42, -0.5, below);
  c *= 1.0 - 0.3 * smoothstep(0.14, -0.1, touch);
  vec2 s = toLocal(p + LIGHT.xy * uUnit * 0.6);
  c += mix(vec3(0.2, 0.24, 0.2), vec3(0.06, 0.09, 0.08), uDark) * exp(-pow((s.y + 0.08) / 0.17, 2.0)) * smoothstep(2.6, 3.4, s.x) * smoothstep(12.4, 11.8, s.x);
  c = mix(c, c * vec3(1.12, 0.72, 0.5) + vec3(0.05, 0.02, 0.0), glow * 0.85 * (1.0 - uDark));
  c += ember * glow * 0.3 * uDark;

  float d = glass(q);
  float cover = 1.0 - smoothstep(-px, px, d);
  if (cover > 0.0) {
    float w = waist(clamp(q.x, 0.42, 12.2));
    float x = clamp(q.x, 0.42, 12.2);
    vec2 radial = vec2(q.x - x, q.y) / w;
    float bend = min(length(radial), 0.995);
    vec3 n = vec3(toWorld(radial), sqrt(1.0 - bend * bend));
    vec3 inside = paper(p - n.xy * uUnit * 0.9 * bend) * mix(vec3(0.93, 0.98, 0.97), vec3(1.35, 1.5, 1.45), uDark);
    inside *= mix(1.0, 0.5, pow(bend, 5.0));

    vec2 lens = vec2(q.x, q.y * mix(0.96, 0.8, smoothstep(0.2, 1.0, bend)));
    float strip = box(lens - vec2(7.52, 0.0), vec2(4.52, 0.5), px * 1.5);
    vec3 enamel = vec3(0.95, 0.95, 0.91) * (0.98 - 0.22 * bend * bend);
    vec4 print = texture(uScale, vec2((lens.x - 3.0) / 9.04, lens.y + 0.5));
    enamel = mix(enamel, print.rgb / max(print.a, 0.001), print.a);
    float bore = 1.0 - smoothstep(0.075, 0.075 + px * 2.0, abs(q.y));
    enamel *= 1.0 - 0.17 * bore;
    enamel *= 1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.14, q.y - 0.07)) * step(0.07, q.y);
    inside = mix(inside, enamel, strip);
    float hollow = bore * step(2.1, q.x) * step(q.x, 3.0);
    inside = mix(inside, inside * 0.72, hollow);

    float e = 0.012;
    float m = bulb(q);
    if (m < px) {
      vec2 g = normalize(vec2(bulb(q + vec2(e, 0.0)) - m, bulb(q + vec2(0.0, e)) - m) + 1e-5);
      vec3 silver = metal(m, g, mix(0.33, 0.06, smoothstep(1.6, 2.3, q.x)));
      silver += ember * uWarm * 0.3 * smoothstep(0.1, 0.9, bend);
      inside = mix(inside, silver, 1.0 - smoothstep(-px, px, m));
    }
    float t = column(q);
    if (t < px) {
      vec2 g = normalize(vec2(column(q + vec2(e, 0.0)) - t, column(q + vec2(0.0, e)) - t) + 1e-5);
      inside = mix(inside, metal(t, g, 0.1) * 0.94 + 0.05, 1.0 - smoothstep(-px, px, t));
    }

    vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
    float rim = pow(1.0 - n.z, 3.0);
    inside = mix(inside, room(r) * mix(1.0, 0.7, uDark), 0.08 + 0.5 * rim);
    float streak = box(vec2(q.x - 7.3, dot(radial, vec2(0.0, 1.0)) - (uAxis.x > 0.5 ? -0.66 : -0.62)), vec2(4.5, 0.085), 0.05);
    streak *= 1.0 - 0.8 * box(vec2(q.x - 9.6, 0.0), vec2(0.05, 9.0), 0.04);
    inside += streak * 0.62;
    inside += box(vec2(q.x - 7.6, radial.y - 0.8), vec2(4.2, 0.03), 0.04) * 0.22;
    inside += pow(max(dot(r, normalize(LIGHT)), 0.0), 60.0) * 0.8;
    inside += ember * glow * 0.22;
    c = mix(c, inside, cover);
  }
  color = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

function drawScale(upright: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const along = canvas.width / 9.04;
  const across = canvas.height;
  for (let k = 0; k <= (HIGHEST - LOWEST) * 10; k++) {
    const x = (NECK - 3 + FIRST_MARK + (k / 10) * PER_DEGREE) * along;
    const whole = k % 10 === 0;
    const half = k % 5 === 0;
    const degrees = LOWEST + k / 10;
    ctx.fillStyle = degrees === 37 ? "#c9281c" : "#17231f";
    ctx.fillRect(x - (whole ? 2.5 : 1.25), across * 0.5 - across * 0.12 - across * (whole ? 0.25 : half ? 0.18 : 0.11), whole ? 5 : 2.5, across * (whole ? 0.25 : half ? 0.18 : 0.11));
    if (!whole) continue;
    ctx.save();
    ctx.translate(x, across * 0.79);
    if (upright) ctx.rotate(Math.PI / 2);
    ctx.font = "600 66px ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(degrees), 0, 3);
    ctx.restore();
  }
  return canvas;
}

function createThermometer(canvas: HTMLCanvasElement, stage: HTMLElement, mode: "intro" | "loop" | "still", report: (degrees: number) => void) {
  const context = canvas.getContext("webgl2", { alpha: false, antialias: false });
  if (!context) return null;
  const gl = context;
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  const names = ["uSize", "uAt", "uAxis", "uTouch", "uDpr", "uUnit", "uGap", "uWarm", "uDark", "uCount", "uBeads"] as const;
  const u = Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)])) as Record<(typeof names)[number], WebGLUniformLocation | null>;
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const column = createColumn(mode === "still" ? 36.8 : COLD);
  const packed = new Float32Array(MAX_BEADS * 2);
  let width = 1;
  let height = 1;
  let dpr = 1;
  let unit = 60;
  let rest = 0;
  let upright: boolean | null = null;
  const pull = { x: 0, y: 0, vx: 0, vy: 0, toX: 0, toY: 0 };
  const swing = { a: 0, v: 0 };
  const touch = { x: 0, y: 0 };
  let grab: { x: number; y: number; side: number } | null = null;
  let warming = false;
  let warmth = 0;
  let shakeFrom = -10;
  let clock = 0;
  let touched = false;
  let shown = NaN;

  const place = () => ({ x: width / 2 + pull.x, y: height * 0.43 + pull.y, a: rest + swing.a });
  function local(px: number, py: number) {
    const at = place();
    const dx = (px - at.x) / unit;
    const dy = (py - at.y) / unit;
    return { x: dx * Math.cos(at.a) + dy * Math.sin(at.a) + LENGTH / 2, y: -dx * Math.sin(at.a) + dy * Math.cos(at.a) };
  }
  function bulbAt() {
    const at = place();
    const along = (1.05 - LENGTH / 2) * unit;
    return { x: at.x + Math.cos(at.a) * along, y: at.y + Math.sin(at.a) * along };
  }

  function draw() {
    const at = place();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.uSize, width, height);
    gl.uniform2f(u.uAt, at.x, at.y);
    gl.uniform2f(u.uAxis, Math.cos(at.a), Math.sin(at.a));
    gl.uniform2f(u.uTouch, touch.x, touch.y);
    gl.uniform1f(u.uDpr, dpr);
    gl.uniform1f(u.uUnit, unit);
    gl.uniform1f(u.uGap, column.state.gap);
    gl.uniform1f(u.uWarm, warmth);
    gl.uniform1f(u.uDark, document.documentElement.classList.contains("dark") ? 1 : 0);
    column.beads.forEach((bead, i) => {
      packed[i * 2] = bead.from;
      packed[i * 2 + 1] = bead.to;
    });
    gl.uniform1i(u.uCount, Math.min(column.beads.length, MAX_BEADS));
    gl.uniform2fv(u.uBeads, packed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function advance(dt: number) {
    clock += dt;
    let warm = warming;
    if (!touched && mode !== "still") {
      const t = mode === "loop" ? clock % 11 : clock;
      warm = t > 0.6 && t < 2.15;
      if (mode === "loop" && t > 7 && clock - shakeFrom > 3) shakeFrom = clock;
    }
    if (warm && !warming) Object.assign(touch, bulbAt());
    warmth += ((warm ? 1 : 0) - warmth) * (1 - Math.exp(-dt * (warm ? 6 : 3)));

    const shaking = clock - shakeFrom;
    let toX = grab ? pull.toX : 0;
    let toY = grab ? pull.toY : 0;
    let twist = 0;
    if (shaking < 1.5) {
      const strength = Math.sin((shaking / 1.5) * Math.PI) * unit * 1.15;
      const wave = Math.sin(shaking * 27);
      toX = Math.cos(rest) * wave * strength;
      toY = Math.sin(rest) * wave * strength;
      twist = wave * 0.05;
    }
    const sub = dt / 4;
    for (let k = 0; k < 4; k++) {
      const stiff = shaking < 1.5 ? 44 : 30;
      const ax = (toX - pull.x) * stiff * stiff - pull.vx * 1.5 * stiff;
      const ay = (toY - pull.y) * stiff * stiff - pull.vy * 1.5 * stiff;
      pull.vx += ax * sub;
      pull.vy += ay * sub;
      pull.x += pull.vx * sub;
      pull.y += pull.vy * sub;
      const crossways = -pull.vx * Math.sin(rest) + pull.vy * Math.cos(rest);
      const lean = clamp((grab ? -grab.side : 0) * crossways * 0.00009, -0.3, 0.3) + twist;
      swing.v += ((lean - swing.a) * 260 - swing.v * 20) * sub;
      swing.a += swing.v * sub;
      const at = rest + swing.a;
      column.step(sub, warm ? 42.6 : 0, (ax * Math.cos(at) + ay * Math.sin(at)) / unit);
    }
    const degrees = Math.round(reading(column.top()) * 10) / 10;
    if (degrees !== shown) {
      shown = degrees;
      report(degrees);
    }
  }

  let frame = 0;
  let last = 0;
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const dt = clamp((now - last) / 1000, 0.001, 1 / 30);
    last = now;
    advance(dt);
    draw();
  }
  const sizes = new ResizeObserver(() => {
    width = Math.max(1, stage.clientWidth);
    height = Math.max(1, stage.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const tall = height > width * 1.1;
    unit = tall ? Math.min((height * 0.73) / LENGTH, width / 4.4) : Math.min((width * 0.84) / LENGTH, height / 5);
    rest = tall ? -Math.PI / 2 + 0.07 : -0.2;
    if (tall !== upright) {
      upright = tall;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawScale(tall));
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    draw();
  });
  const views = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    last = performance.now();
    if (entry.isIntersecting) frame = requestAnimationFrame(tick);
  });
  sizes.observe(stage);
  views.observe(stage);

  return {
    hit(px: number, py: number): "bulb" | "glass" | null {
      const q = local(px, py);
      if (q.x < -0.5 || q.x > LENGTH + 0.4 || Math.abs(q.y) > 1.15) return null;
      return q.x < 2.5 ? "bulb" : "glass";
    },
    warm(on: boolean, at?: { x: number; y: number }) {
      touched = true;
      warming = on;
      if (on) Object.assign(touch, at ?? bulbAt());
    },
    grab(px: number, py: number) {
      touched = true;
      grab = { x: px - pull.x, y: py - pull.y, side: clamp((local(px, py).x - LENGTH / 2) / 3, -1, 1) };
      pull.toX = pull.x;
      pull.toY = pull.y;
    },
    drag(px: number, py: number) {
      if (warming) Object.assign(touch, { x: px, y: py });
      if (!grab) return;
      pull.toX = clamp(px - grab.x, -width * 0.45, width * 0.45);
      pull.toY = clamp(py - grab.y, -height * 0.4, height * 0.4);
    },
    release() {
      grab = null;
      warming = false;
    },
    shake() {
      touched = true;
      shakeFrom = clock;
    },
    stop() {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      views.disconnect();
      gl.deleteTexture(texture);
      gl.deleteVertexArray(array);
      gl.deleteProgram(program);
    },
  };
}

function describe(degrees: number) {
  if (degrees < LOWEST) return "Hold the bulb to warm it up";
  const value = `${Math.min(degrees, HIGHEST).toFixed(1)} °C`;
  if (degrees < 36) return `${value}, a little cold`;
  if (degrees < 37.6) return `${value}, you are fine`;
  if (degrees < 39) return `${value}, a fever`;
  return `${value}, go back to bed`;
}

export function MercuryThermometer({ thumbnail = false }: { thumbnail?: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const toolRef = useRef<ReturnType<typeof createThermometer>>(null);
  const [degrees, setDegrees] = useState(0);
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    toolRef.current = createThermometer(canvas, stage, still ? "still" : thumbnail ? "loop" : "intro", (next) => {
      if (!thumbnail) setDegrees(next);
    });
    const missing = toolRef.current ? 0 : requestAnimationFrame(() => setSupported(false));
    return () => {
      cancelAnimationFrame(missing);
      toolRef.current?.stop();
      toolRef.current = null;
    };
  }, [thumbnail]);

  const spot = (event: React.PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  return (
    <div
      ref={stageRef}
      className={`${thumbnail ? "pointer-events-none mx-auto aspect-video max-w-md rounded-xl" : "craft-fill not-prose min-h-[32rem]"} relative w-full overflow-hidden bg-[#d4e7df] select-none dark:bg-[#101a17]`}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="A glass fever thermometer with mercury inside"
        className="absolute inset-0 h-full w-full touch-none"
        style={{ WebkitTouchCallout: "none" }}
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          const at = spot(event);
          const part = toolRef.current?.hit(at.x, at.y);
          if (!part) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          if (part === "bulb") toolRef.current?.warm(true, at);
          else toolRef.current?.grab(at.x, at.y);
          event.currentTarget.style.cursor = part === "bulb" ? "pointer" : "grabbing";
        }}
        onPointerMove={(event) => {
          const at = spot(event);
          toolRef.current?.drag(at.x, at.y);
          if (event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const part = toolRef.current?.hit(at.x, at.y);
          event.currentTarget.style.cursor = part === "bulb" ? "pointer" : part ? "grab" : "";
        }}
        onPointerUp={(event) => {
          toolRef.current?.release();
          event.currentTarget.style.cursor = "";
        }}
        onPointerCancel={() => toolRef.current?.release()}
      />
      {!supported && <p className="absolute inset-0 grid place-items-center text-sm">This thermometer needs WebGL 2.</p>}
      {!thumbnail && supported && (
        <div data-og-hide className="pointer-events-none absolute inset-x-0 bottom-5 flex flex-col items-center gap-3 px-4 text-center text-[#12241d] dark:text-[#dcebe4]">
          <p className="text-sm font-medium tabular-nums">{describe(degrees)}</p>
          <div className="pointer-events-auto flex gap-2">
            <button
              type="button"
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                toolRef.current?.warm(true);
              }}
              onPointerUp={() => toolRef.current?.release()}
              onPointerCancel={() => toolRef.current?.release()}
              onKeyDown={(event) => {
                if (event.key !== " " && event.key !== "Enter") return;
                event.preventDefault();
                if (!event.repeat) toolRef.current?.warm(true);
              }}
              onKeyUp={() => toolRef.current?.release()}
              onBlur={() => toolRef.current?.warm(false)}
              onContextMenu={(event) => event.preventDefault()}
              className="h-11 touch-none rounded-full bg-[#12241d] px-5 text-sm font-medium text-white transition-transform active:scale-[0.97] dark:bg-[#dcebe4] dark:text-[#101a17]"
            >
              Hold to warm
            </button>
            <button
              type="button"
              onClick={() => toolRef.current?.shake()}
              className="h-11 rounded-full border border-current/30 px-5 text-sm font-medium transition-transform active:scale-[0.97]"
            >
              Shake it down
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
