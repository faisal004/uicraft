"use client";

import { type FormEvent, type KeyboardEvent, type PointerEvent as SunEvent, useEffect, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import * as THREE from "three";

type Code = { size: number; dark: Uint8Array };
type View = { width: number; height: number; top: number; bottom: number };
type Setup = {
  renderer: THREE.WebGLRenderer;
  still: boolean;
  thumbnail: boolean;
  report: (on: boolean, formed: boolean) => void;
  sun: () => HTMLElement | null;
};
type World = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  setCode: (code: Code) => void;
  act: (on: boolean) => void;
  update: (dt: number, view: View) => void;
  press: (x: number, y: number) => void;
  drag: (dx: number, dy: number) => void;
  release: () => void;
  dispose: () => void;
  turn: (to: number) => void;
  now: () => number;
};

const DEFAULT_LINK = "https://www.uicraft.in";
const LONGEST = 106;
const DEPTH = 0.66;
const NOON = 0.42;
const DUSK = 0.955;
const DAWN = 0.045;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));

function framing(size: number, { width, height, top, bottom }: View) {
  const room = Math.max(120, height - top - bottom);
  const full = Math.max(((size + 4) * height) / room, ((size + 5) * height) / width);
  return { full, nudge: ((bottom - top) / 2 / height) * full };
}

function aim(camera: THREE.PerspectiveCamera, target: THREE.Vector3, pitch: number, yaw: number, extent: number, fov: number, aspect: number) {
  const distance = extent / 2 / Math.tan((fov * Math.PI) / 360);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  camera.fov = fov;
  camera.aspect = aspect;
  camera.near = Math.max(0.5, distance - 120);
  camera.far = distance + 320;
  camera.position.set(target.x + cp * sy * distance, target.y + sp * distance, target.z + cp * cy * distance);
  camera.up.set(-sp * sy, cp, -sp * cy);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  return distance;
}

function normalizeLink(text: string) {
  const value = text.trim();
  if (!value) return DEFAULT_LINK;
  return /^[\w-]+(\.[\w-]+)+([/?#:].*)?$/.test(value) ? `https://${value}` : value;
}

function linkLength(text: string) {
  return new TextEncoder().encode(normalizeLink(text)).length;
}

function encode(text: string): Code | null {
  const bytes = Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join("");
  for (let version = 3; version <= 6; version++) {
    for (const level of ["H", "Q", "M"] as const) {
      try {
        const qr = qrcode(version as TypeNumber, level);
        qr.addData(bytes, "Byte");
        qr.make();
        const size = qr.getModuleCount();
        return { size, dark: Uint8Array.from({ length: size * size }, (_, i) => (qr.isDark(Math.floor(i / size), i % size) ? 1 : 0)) };
      } catch {}
    }
  }
  return null;
}

const VERTEX = `
varying vec2 vSeat;
void main() { vSeat = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAGMENT = `
precision highp float;
varying vec2 vSeat;
uniform vec3 uEye, uRight, uUp, uAhead, uSun, uGlow, uShade;
uniform vec2 uLens, uPixel;
uniform float uSize, uLow, uTime;
float leaves = 1.0;
uniform sampler2D uCode;
const float DEPTH = ${DEPTH.toFixed(2)};
const float HALF = 0.455;
const float TALL = 2.4;

float speck(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + vec2(1, 1)), f.x), f.y);
}
float skim(vec2 p) {
  vec2 swirl = p + (vec2(cloud(p * 0.23), cloud(p * 0.23 + 19.0)) - 0.5) * 5.0;
  return cloud(swirl * vec2(0.55, 2.1)) * 0.52 + cloud(swirl.yx * vec2(0.8, 3.4) + 5.0) * 0.24 + cloud(p * 5.0 + 7.0) * 0.16 + cloud(p * 15.0) * 0.08;
}
float leaf(vec2 p, float blur) {
  float hidden = 0.0;
  vec2 cell = floor(p), f = fract(p) - 0.5;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y); float s = speck(cell + o + 0.5), q = speck(cell + o + 23.0);
    if (cloud((cell + o) * 0.34 + 4.0) < 0.47) continue;
    vec2 d = f - o - (vec2(s, q) - 0.5) * 0.7;
    float a = 0.5 + (q - 0.5) * 1.9 + (mod(cell.x + o.x, 2.0) - 0.5) * 1.1 + 0.16 * sin(uTime * (0.7 + s * 0.6) + s * 20.0);
    d = vec2(cos(a) * d.x + sin(a) * d.y, cos(a) * d.y - sin(a) * d.x);
    float wide = 0.2 * (1.0 - pow(abs(d.x) / 0.62, 1.7));
    hidden = max(hidden, smoothstep(blur, -blur, abs(d.y) - wide) * smoothstep(0.66, 0.5, abs(d.x)));
  }
  return hidden;
}
float dapple(vec2 p) {
  if (uLow > 0.45) return 1.0;
  vec2 q = p * 0.2 + uSun.xz / max(uSun.y, 0.2) * 1.4 + vec2(sin(uTime * 0.35), cos(uTime * 0.28)) * 0.07;
  float near_ = leaf(q, 0.1), far_ = leaf(q * 0.62 + 7.3, 0.2);
  return 1.0 - max(near_ * 0.72, far_ * 0.6) * (1.0 - smoothstep(0.02, 0.45, uLow));
}
float pock(vec2 p) {
  vec2 cell = floor(p); float s = speck(cell + 3.0);
  if (s < 0.72) return 0.0;
  return smoothstep(0.16, 0.05, length(fract(p) - 0.5 - (vec2(speck(cell + 9.0), speck(cell + 17.0)) - 0.5) * 0.6) + (1.0 - s) * 0.3);
}

vec3 plaster(vec2 spot, vec3 normal, float lit, float open) {
  float e = 0.03;
  float here = skim(spot);
  vec2 slope = vec2(skim(spot + vec2(e, 0)) - here, skim(spot + vec2(0, e)) - here) / e;
  vec3 up = abs(normal.y) > 0.5 ? vec3(-slope.x, 0.0, -slope.y) : vec3(0.0, -slope.x, 0.0);
  vec3 n = normalize(normal + up * 0.015);
  float facing = max(dot(n, uSun), 0.0) / max(uSun.y, 0.16);
  facing = min(facing, 1.22);
  float dent = pock(spot * 1.3);
  vec3 light = uShade * open * (1.0 + 0.08 * (here - 0.5)) + uGlow * lit * facing * leaves;
  float stain = cloud(spot * 0.17 + 30.0);
  float line = abs(cloud(spot * 0.31 + vec2(cloud(spot * 1.9), cloud(spot * 1.9 + 8.0)) * 0.35) - 0.5);
  float crack = smoothstep(0.0035, 0.0, line) * smoothstep(0.5, 0.62, cloud(spot * 0.21 + 12.0));
  light *= mix(vec3(1.0), vec3(0.985, 0.955, 0.91), smoothstep(0.45, 0.8, stain) * 0.8);
  return light * (0.97 + 0.06 * here) * (1.0 - dent * 0.16) * (1.0 - crack * 0.22);
}

float boxShadow(vec3 p, float half_) {
  vec3 inv = 1.0 / (uSun + vec3(1e-5));
  vec3 a = (vec3(-half_, -TALL, -half_) - p) * inv, b = (vec3(half_, 0.0, half_) - p) * inv;
  vec3 lo = min(a, b), hi = max(a, b);
  float gap = min(min(hi.x, hi.y), hi.z) - max(max(lo.x, lo.y), lo.z);
  return 1.0 - smoothstep(-0.05, 0.25 + 0.05 * max(max(abs(p.x), abs(p.z)) - half_, 0.0), gap);
}

vec3 look(vec2 seat) {
  vec3 ray = normalize(uAhead + uRight * seat.x * uLens.x + uUp * seat.y * uLens.y);
  float edge = uSize * 0.5 + 4.0;
  vec3 inv = 1.0 / ray;
  vec3 a = (vec3(-edge, -TALL, -edge) - uEye) * inv, b = (vec3(edge, 0.0, edge) - uEye) * inv;
  vec3 lo = min(a, b), hi = max(a, b);
  float enter = max(max(lo.x, lo.y), lo.z), leave = min(min(hi.x, hi.y), hi.z);
  if (enter > leave) {
    vec3 p = uEye + ray * ((-TALL - uEye.y) / ray.y);
    vec2 away = max(abs(p.xz) - edge, 0.0);
    float open = 0.62 + 0.38 * smoothstep(0.0, 3.6, length(away));
    return plaster(p.xz * 0.6 + 40.0, vec3(0, 1, 0), boxShadow(p, edge), open) * 0.95;
  }
  vec3 p = uEye + ray * enter;
  if (lo.y < enter - 1e-4) {
    vec3 n = lo.x > lo.z ? vec3(-sign(ray.x), 0, 0) : vec3(0, 0, -sign(ray.z));
    float low = (p.y + TALL) / TALL;
    return plaster(vec2(p.x + p.z, p.y * 1.3) + 11.0, n, step(0.0, dot(n, uSun)), 0.55 + 0.3 * low);
  }
  float rim = edge - max(abs(p.x), abs(p.z));
  vec3 n = vec3(0, 1, 0);
  float round_ = 0.12 + 0.12 * cloud(p.xz * 1.9);
  if (rim < round_) n = normalize(vec3(0, 1, 0) + (abs(p.x) > abs(p.z) ? vec3(sign(p.x), 0, 0) : vec3(0, 0, sign(p.z))) * (1.0 - rim / round_) * 0.6);
  vec2 grid = p.xz + uSize * 0.5;
  vec2 cell = floor(grid);
  float deep = 0.0;
  if (min(cell.x, cell.y) >= 0.0 && max(cell.x, cell.y) < uSize) deep = texture2D(uCode, (cell + 0.5) / uSize).r * DEPTH;
  vec2 f = fract(grid) - 0.5;
  float lip = max(abs(f.x), abs(f.y)) - HALF;
  if (deep < 0.004 || lip > 0.0) {
    if (deep > 0.1) {
      float chip = 0.012 + 0.05 * smoothstep(0.5, 0.85, cloud(grid * 2.6 + 3.0));
      float worn = 1.0 - smoothstep(0.0, chip, lip);
      vec2 toPit = abs(f.x) > abs(f.y) ? vec2(-sign(f.x), 0.0) : vec2(0.0, -sign(f.y));
      n = normalize(n + vec3(toPit.x, 0.0, toPit.y) * worn * 0.55);
    }
    return plaster(p.xz, n, 1.0, 1.0);
  }
  vec2 wall = (sign(ray.xz) * HALF - f) / ray.xz;
  float fall = -deep / ray.y;
  float t = min(fall, min(wall.x, wall.y));
  vec3 q = vec3(f.x, 0.0, f.y) + ray * t;
  vec3 face = t == fall ? vec3(0, 1, 0) : wall.x < wall.y ? vec3(-sign(ray.x), 0, 0) : vec3(0, 0, -sign(ray.z));
  vec2 out_ = (sign(uSun.xz) * HALF - q.xz) / (uSun.xz + vec2(1e-5));
  float exit_ = min(out_.x, out_.y);
  float clear_ = q.y + uSun.y * exit_;
  float lit = smoothstep(-0.02 - 0.05 * exit_, 0.02 + 0.05 * exit_, clear_) * step(-0.001, dot(face, uSun));
  vec2 near_ = HALF - abs(q.xz);
  float corner = smoothstep(0.0, 0.42, near_.x) * smoothstep(0.0, 0.42, near_.y);
  float sunk = clamp(-q.y / DEPTH, 0.0, 1.0);
  float open = mix(1.0, 0.62 + 0.3 * corner, sunk) * mix(1.0, 0.74, uLow * sunk);
  open = mix(1.5, open, clamp(uLow * 1.6, 0.0, 1.0));
  if (face.y < 0.5) open = mix(1.72 - 0.12 * sunk, open, clamp(uLow * 1.6, 0.0, 1.0));
  return plaster(p.xz + ray.xz * t + 3.0, face, lit, open);
}

void main() {
  vec3 ahead = normalize(uAhead + uRight * vSeat.x * uLens.x + uUp * vSeat.y * uLens.y);
  leaves = dapple((uEye - ahead * uEye.y / ahead.y).xz);
  vec3 color = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 shift = vec2(i == 0 || i == 3 ? -0.125 : 0.375, i < 2 ? -0.25 : 0.25) + vec2(i == 0 ? -0.25 : 0.0, 0.0);
    color += min(look(vSeat + shift * uPixel * 2.0), vec3(1.15));
  }
  color *= 0.25;
  color *= 1.0 - 0.06 * dot(vSeat, vSeat) * 0.5;
  color *= 1.0 + (speck(gl_FragCoord.xy) - 0.5) * 0.05;
  gl_FragColor = vec4(pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;

function createWorld({ still, thumbnail, report, sun }: Setup): World {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 1, 1, 900);
  const uniforms = {
    uEye: { value: new THREE.Vector3() },
    uRight: { value: new THREE.Vector3() },
    uUp: { value: new THREE.Vector3() },
    uAhead: { value: new THREE.Vector3() },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uGlow: { value: new THREE.Color() },
    uShade: { value: new THREE.Color() },
    uLens: { value: new THREE.Vector2() },
    uPixel: { value: new THREE.Vector2() },
    uSize: { value: 29 },
    uLow: { value: 0 },
    uTime: { value: 0 },
    uCode: { value: new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat) },
  };
  const geometry = new THREE.PlaneGeometry(2, 2);
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, depthTest: false });
  const screen = new THREE.Mesh(geometry, material);
  screen.frustumCulled = false;
  scene.add(screen);

  const noonGlow = new THREE.Color(0.5, 0.475, 0.42);
  const duskGlow = new THREE.Color(0.86, 0.6, 0.35);
  const noonShade = new THREE.Color(0.37, 0.39, 0.42);
  const duskShade = new THREE.Color(0.052, 0.045, 0.085);
  const target = new THREE.Vector3();
  let pits = new Float32Array(1);
  let goal: Uint8Array = new Uint8Array(1);
  let size = 29;
  let day = NOON;
  let aimAt: number | null = NOON;
  let held = false;
  let time = 0;
  let rest = 0;
  let evening = true;
  let shownOn = false;
  let shownFormed = false;

  const lowness = () => smooth(0.62, 0.2, Math.sin(Math.PI * day));

  return {
    scene,
    camera,
    setCode: (code) => {
      if (code.size !== size || pits.length === 1) {
        size = code.size;
        pits = new Float32Array(size * size);
        uniforms.uCode.value.dispose();
        uniforms.uCode.value = new THREE.DataTexture(new Uint8Array(size * size), size, size, THREE.RedFormat);
        uniforms.uCode.value.unpackAlignment = 1;
      }
      goal = code.dark;
      shownFormed = false;
    },
    act: (on) => {
      aimAt = on ? (day < 0.5 && !thumbnail && day < NOON - 0.02 ? DAWN : DUSK) : NOON;
      evening = on;
    },
    turn: (to) => {
      aimAt = clamp(to, 0, 1);
    },
    now: () => aimAt ?? day,
    press: () => {
      held = true;
      aimAt = day;
    },
    drag: (dx) => {
      if (held) aimAt = clamp((aimAt ?? day) + dx * 0.0016, 0, 1);
    },
    release: () => {
      held = false;
    },
    update: (dt, view) => {
      time += dt;
      if (thumbnail) {
        rest += dt;
        if (rest > 4.5) {
          rest = 0;
          evening = !evening;
          aimAt = evening ? DUSK : NOON;
        }
      }
      if (aimAt !== null) day = still ? aimAt : damp(day, aimAt, held ? 14 : 2.2, dt);
      const low = lowness();
      const lift = (9 + 65 * Math.sin(Math.PI * day)) * (Math.PI / 180);
      const across = new THREE.Vector2(-Math.cos(Math.PI * day), 0.3).normalize();
      uniforms.uSun.value.set(across.x * Math.cos(lift), Math.sin(lift), across.y * Math.cos(lift));
      uniforms.uGlow.value.lerpColors(noonGlow, duskGlow, low);
      uniforms.uShade.value.lerpColors(noonShade, duskShade, low);
      uniforms.uLow.value = low;
      uniforms.uTime.value = still ? 0 : time;
      uniforms.uSize.value = size;

      const texture = uniforms.uCode.value;
      const data = texture.image.data as Uint8Array;
      let settled = true;
      for (let i = 0; i < pits.length; i++) {
        const next = still ? goal[i] : damp(pits[i], goal[i], 3.4 + ((i * 7) % 11) * 0.25, dt);
        pits[i] = Math.abs(next - goal[i]) < 0.004 ? goal[i] : next;
        if (pits[i] !== goal[i]) settled = false;
        data[i] = Math.round(pits[i] * 255);
      }
      texture.needsUpdate = true;

      const { full, nudge } = framing(size + 2, view);
      const aspect = view.width / view.height;
      const sway = still ? 0 : Math.sin(time * 0.25) * 0.05 * (1 - low);
      const pitch = lerp(0.9, Math.PI / 2, low);
      target.set(0, 0, nudge);
      aim(camera, target, pitch, lerp(0.42, 0, low) + sway, full * lerp(thumbnail ? 0.8 : 1.16, 1, low), 20, aspect);
      camera.updateMatrixWorld();
      uniforms.uEye.value.copy(camera.position);
      camera.matrixWorld.extractBasis(uniforms.uRight.value, uniforms.uUp.value, uniforms.uAhead.value);
      uniforms.uAhead.value.negate();
      const tan = Math.tan((camera.fov * Math.PI) / 360);
      uniforms.uLens.value.set(tan * aspect, tan);
      uniforms.uPixel.value.set(1 / view.width, 1 / view.height).multiplyScalar(0.55);

      const disc = sun();
      if (disc) {
        const reach = aspect < 1 ? 0.4 : 0.44;
        const base = aspect < 1 ? 0.8 : 0.62;
        const x = view.width * (0.5 - Math.cos(Math.PI * day) * reach);
        const y = view.height * (base - Math.sin(Math.PI * day) * (base - 0.13));
        disc.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
        disc.style.setProperty("--sun", `hsl(${lerp(44, 22, low)} 100% ${lerp(62, 57, low)}%)`);
        const hours = 6 + day * 12;
        disc.setAttribute("aria-valuenow", String(Math.round(day * 100)));
        disc.setAttribute("aria-valuetext", `${Math.floor(hours)}:${String(Math.floor((hours % 1) * 60)).padStart(2, "0")}`);
      }

      const formed = low > 0.985 && settled;
      const on = low > 0.5;
      if (formed !== shownFormed || (on !== shownOn && (aimAt === null || Math.abs(aimAt - day) < 0.2))) {
        shownFormed = formed;
        shownOn = on;
        report(on, formed);
      }
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
      uniforms.uCode.value.dispose();
    },
  };
}

export function SundialQr({ thumbnail = false }: { thumbnail?: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World | null>(null);
  const sunRef = useRef<HTMLDivElement>(null);
  const [link, setLink] = useState(DEFAULT_LINK);
  const [on, setOn] = useState(false);
  const [formed, setFormed] = useState(false);
  const tooLong = linkLength(link) > LONGEST;

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const code = encode(DEFAULT_LINK);
    if (!stage || !canvas || !code) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    } catch {
      return;
    }
    const world = createWorld({
      renderer,
      still: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      thumbnail,
      report: (nextOn, nextFormed) => {
        if (thumbnail) return;
        setOn(nextOn);
        setFormed(nextFormed);
      },
      sun: () => sunRef.current,
    });
    worldRef.current = world;
    world.setCode(code);

    const view: View = { width: 1, height: 1, top: thumbnail ? 4 : 30, bottom: thumbnail ? 4 : 112 };
    let pixelRatio = Math.min(window.devicePixelRatio || 1, thumbnail ? 1.5 : 2);
    let slowFrames = 0;
    let frame = 0;
    let last = 0;
    let running = false;
    let visible = false;

    const resize = () => {
      view.width = Math.max(1, stage.clientWidth);
      view.height = Math.max(1, stage.clientHeight);
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(view.width, view.height, false);
      world.update(0, view);
      renderer.render(world.scene, world.camera);
    };
    const tick = (now: number) => {
      const elapsed = now - last;
      last = now;
      world.update(Math.min(0.04, elapsed / 1000), view);
      renderer.render(world.scene, world.camera);
      slowFrames = elapsed > 24 && elapsed < 200 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5);
      if (slowFrames > 40 && pixelRatio > 1) {
        slowFrames = 0;
        pixelRatio = Math.max(1, pixelRatio * 0.8);
        resize();
      }
      frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(frame);
    };
    const start = () => {
      if (running || !visible || document.hidden) return;
      running = true;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };

    const pointer = { id: -1, x: 0, y: 0 };
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0 || pointer.id !== -1) return;
      canvas.setPointerCapture(event.pointerId);
      Object.assign(pointer, { id: event.pointerId, x: event.clientX, y: event.clientY });
      const box = canvas.getBoundingClientRect();
      world.press(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointer.id) return;
      world.drag(event.clientX - pointer.x, event.clientY - pointer.y);
      Object.assign(pointer, { x: event.clientX, y: event.clientY });
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== pointer.id) return;
      pointer.id = -1;
      world.release();
    };

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
      else stop();
    });
    visibility.observe(stage);
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);
    if (!thumbnail) {
      canvas.addEventListener("pointerdown", onDown);
      canvas.addEventListener("pointermove", onMove);
      canvas.addEventListener("pointerup", onUp);
      canvas.addEventListener("pointercancel", onUp);
    }

    return () => {
      stop();
      worldRef.current = null;
      resizeObserver.disconnect();
      visibility.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      world.dispose();
      renderer.dispose();
    };
  }, [thumbnail]);

  const sentLink = useRef(DEFAULT_LINK);
  const applyLink = (value: string) => {
    const next = normalizeLink(value);
    const code = next === sentLink.current ? null : encode(next);
    if (!code) return;
    sentLink.current = next;
    setFormed(false);
    worldRef.current?.setCode(code);
  };
  const applyRef = useRef(applyLink);
  useEffect(() => {
    applyRef.current = applyLink;
  });
  useEffect(() => {
    if (thumbnail) return;
    const timer = window.setTimeout(() => applyRef.current(link), 600);
    return () => window.clearTimeout(timer);
  }, [link, thumbnail]);

  const toggle = (next: boolean) => {
    applyLink(link);
    setFormed(false);
    setOn(next);
    worldRef.current?.act(next);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (tooLong) return;
    if (on) applyLink(link);
    else toggle(true);
  };

  const turnSun = (event: KeyboardEvent) => {
    const world = worldRef.current;
    const step = { ArrowRight: 0.04, ArrowUp: 0.04, ArrowLeft: -0.04, ArrowDown: -0.04 }[event.key];
    if (!world || !step) return;
    event.preventDefault();
    world.turn(world.now() + step);
  };
  const holdSun = (event: SunEvent) => {
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveSun = (event: SunEvent) => {
    const box = stageRef.current?.getBoundingClientRect();
    if (!box || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const reach = box.width < box.height ? 0.4 : 0.44;
    const across = clamp((0.5 - (event.clientX - box.left) / box.width) / reach, -1, 1);
    worldRef.current?.turn(Math.acos(across) / Math.PI);
  };

  return (
    <div
      ref={stageRef}
      className={thumbnail ? "" : "craft-fill not-prose"}
      style={{
        position: "relative",
        width: "100%",
        overflow: "hidden",
        background: "#ece9e3",
        ...(thumbnail
          ? { maxWidth: "28rem", marginInline: "auto", aspectRatio: "16 / 9", pointerEvents: "none", borderRadius: 12 }
          : { minHeight: "34rem" }),
      }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={on ? "A plaster block at sunset, its pits full of shadow that form a QR code" : "A white plaster block with square pits, in daylight"}
        className={thumbnail ? "" : "cursor-ew-resize"}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", touchAction: "none" }}
      />
      <div
        ref={sunRef}
        role="slider"
        tabIndex={thumbnail ? -1 : 0}
        aria-label="Sun"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={50}
        aria-hidden={thumbnail}
        onKeyDown={turnSun}
        onPointerDown={holdSun}
        onPointerMove={moveSun}
        className="absolute left-0 top-0 grid cursor-grab touch-none place-items-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-[#23262e] active:cursor-grabbing"
        style={{ width: thumbnail ? 20 : 64, height: thumbnail ? 20 : 64 }}
      >
        <div
          className="rounded-full"
          style={{
            width: "62%",
            height: "62%",
            background: "radial-gradient(circle, #fffdf4 0%, #fff3cf 38%, var(--sun) 100%)",
            boxShadow: "0 0 12px 3px color-mix(in srgb, var(--sun) 80%, white), 0 0 44px 14px color-mix(in srgb, var(--sun) 50%, transparent), 0 0 130px 50px color-mix(in srgb, var(--sun) 26%, transparent)",
          }}
        />
      </div>
      {!thumbnail && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 px-4 pb-5 text-[#23262e]">
          <div aria-live="polite" className="flex h-7 items-center text-[13px] font-medium">
            {(tooLong || formed || !on) && (
              <p className="rounded-full bg-white px-3 py-1 leading-5 shadow-[0_0_0_1px_rgb(35_38_46/0.08)]">
                {tooLong ? (
                  "That link is too long. Try a shorter one."
                ) : formed ? (
                  <>
                    <span className="pointer-coarse:hidden">Point your phone camera at it</span>
                    <span className="hidden pointer-coarse:inline">Scan it with another phone</span>
                  </>
                ) : (
                  "Drag the sun down to the horizon"
                )}
              </p>
            )}
          </div>
          <form
            onSubmit={submit}
            className="pointer-events-auto flex w-full max-w-sm items-center gap-1 rounded-full bg-white p-1 shadow-[0_0_0_1px_rgb(35_38_46/0.08),0_8px_24px_-8px_rgb(35_38_46/0.25)] has-[input:focus-visible]:shadow-[0_0_0_2px_#23262e,0_8px_24px_-8px_rgb(35_38_46/0.25)]"
          >
            <input
              value={link}
              onChange={(event) => setLink(event.target.value)}
              aria-label="Link for the QR code"
              aria-invalid={tooLong}
              placeholder="Your link"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="h-10 min-w-0 flex-1 bg-transparent px-4 text-base outline-none placeholder:text-[#23262e]/50 sm:text-sm"
            />
            <button
              type="button"
              disabled={tooLong}
              onClick={() => toggle(!on)}
              className="h-10 shrink-0 rounded-full bg-[#23262e] px-4 text-sm font-medium text-white transition-transform duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#23262e] active:scale-[0.97] disabled:opacity-50"
            >
              {on ? "Back to noon" : "Let the sun set"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
