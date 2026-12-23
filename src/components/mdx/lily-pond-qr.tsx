"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import * as THREE from "three";

type Code = { size: number; dark: Uint8Array };
type View = { width: number; height: number; top: number; bottom: number };
type Setup = {
  renderer: THREE.WebGLRenderer;
  still: boolean;
  thumbnail: boolean;
  report: (on: boolean, formed: boolean) => void;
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
};

const DEFAULT_LINK = "https://www.uicraft.in";
const LONGEST = 106;
const CAPACITY = 1100;
const WAVES = 6;
const SPEED = 13;
const HOLD = 18;
const FLOWERS = 10;
const KOI = 7;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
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

const WATER_VERTEX = `
varying vec3 vSpot;
void main() { vec4 spot = modelMatrix * vec4(position, 1.0); vSpot = spot.xyz; gl_Position = projectionMatrix * viewMatrix * spot; }`;

const WATER_FRAGMENT = `
precision highp float;
varying vec3 vSpot;
uniform float uTime;
uniform vec3 uWaves[${WAVES}];
float speck(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + vec2(1, 1)), f.x), f.y);
}
float web(vec2 p) {
  float near = 1.0, second = 1.0;
  vec2 cell = floor(p), f = fract(p);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y); float s = speck(cell + o);
    vec2 away = o + 0.5 + 0.42 * vec2(sin(uTime * 0.5 + s * 30.0), cos(uTime * 0.43 + s * 51.0)) - f;
    float d = dot(away, away);
    if (d < near) { second = near; near = d; } else if (d < second) second = d;
  }
  return smoothstep(0.16, 0.0, sqrt(second) - sqrt(near));
}
void main() {
  vec2 p = vSpot.xz;
  vec2 slope = vec2(cloud(p * 0.7 + uTime * 0.12), cloud(p * 0.7 + 40.0 - uTime * 0.1)) - 0.5;
  slope *= 0.35;
  float crest = 0.0;
  for (int i = 0; i < ${WAVES}; i++) {
    float age = uTime - uWaves[i].z;
    if (age < 0.0 || age > 6.0) continue;
    vec2 away = p - uWaves[i].xy; float d = length(away);
    float x = d - age * ${SPEED.toFixed(1)};
    float packet = exp(-x * x * 0.35) * exp(-age * 0.55) * smoothstep(0.0, 0.25, age);
    slope += away / max(d, 0.01) * cos(x * 3.2) * packet * 1.5;
    crest += sin(x * 3.2) * packet;
  }
  vec3 toEye = normalize(cameraPosition - vSpot);
  vec3 normal = normalize(vec3(-slope.x * 0.35, 1.0, -slope.y * 0.35));
  float depth = cloud(p * 0.06 + 3.0) * 0.6 + cloud(p * 0.15) * 0.4;
  vec3 color = mix(vec3(0.74, 0.845, 0.80), vec3(0.87, 0.925, 0.885), smoothstep(0.2, 0.8, depth));
  color += web(p * 0.42 + slope * 0.5) * 0.022;
  color += web(p * 0.2 + 8.0 + slope * 0.4) * 0.022;
  color += dot(slope, vec2(-0.55, -0.7)) * 0.13;
  color += crest * 0.05;
  float graze = pow(1.0 - max(dot(normal, toEye), 0.0), 3.0);
  color = mix(color, vec3(0.95, 0.96, 0.95), graze * 0.8);
  vec3 sun = normalize(vec3(-0.5, 0.75, -0.45));
  color += pow(max(dot(normal, normalize(sun + toEye)), 0.0), 900.0) * 0.12;
  gl_FragColor = vec4(color, 1.0);
}`;

function padTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d")!;
  const fill = context.createRadialGradient(128, 128, 4, 128, 128, 128);
  fill.addColorStop(0, "#b9d49a");
  fill.addColorStop(0.12, "#8fb27c");
  fill.addColorStop(0.75, "#7fa572");
  fill.addColorStop(0.93, "#6c9264");
  fill.addColorStop(1, "#a08463");
  context.fillStyle = fill;
  context.fillRect(0, 0, 256, 256);
  context.strokeStyle = "rgb(214 232 180 / 0.5)";
  context.lineCap = "round";
  for (let i = 0; i < 18; i++) {
    const angle = 0.2 + (i / 17) * (Math.PI * 2 - 0.4);
    const x = (r: number, a: number) => 128 + Math.cos(a) * r;
    const y = (r: number, a: number) => 128 + Math.sin(a) * r;
    context.lineWidth = 2.2;
    context.beginPath();
    context.moveTo(128, 128);
    context.lineTo(x(76, angle), y(76, angle));
    context.stroke();
    context.lineWidth = 1.2;
    for (const fork of [-0.12, 0.12]) {
      context.beginPath();
      context.moveTo(x(76, angle), y(76, angle));
      context.lineTo(x(118, angle + fork), y(118, angle + fork));
      context.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function padGeometry() {
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const rings = [[0, 0.02], [0.45, 0], [0.86, 0.012], [0.96, 0.05], [1, 0.1]];
  const steps = 44;
  rings.forEach(([radius, lift]) => {
    for (let i = 0; i <= steps; i++) {
      const angle = 0.13 + (i / steps) * (Math.PI * 2 - 0.26);
      const wave = 1 + Math.sin(angle * 5) * 0.012 * radius;
      const x = Math.cos(angle) * radius * wave;
      const z = Math.sin(angle) * radius * wave;
      positions.push(x, lift * (1 + 0.5 * Math.sin(angle * 3 + 1)), z);
      uvs.push(0.5 + x * 0.495, 0.5 + z * 0.495);
    }
  });
  for (let ring = 0; ring < rings.length - 1; ring++) {
    for (let i = 0; i < steps; i++) {
      const a = ring * (steps + 1) + i;
      const b = a + steps + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function lotusGeometry() {
  const positions: number[] = [];
  const colors: number[] = [];
  const base = new THREE.Color("#fff6ef");
  const tip = new THREE.Color("#e98aa8");
  const color = new THREE.Color();
  const layers = [[13, 1, 0.32], [11, 0.86, 0.72], [8, 0.68, 1.08], [5, 0.48, 1.3]];
  layers.forEach(([count, length, tilt], layer) => {
    for (let petal = 0; petal < count; petal++) {
      const turn = ((petal + layer * 0.5) / count) * Math.PI * 2;
      const at = (along: number, across: number) => {
        const wide = Math.sin(Math.PI * Math.pow(along, 0.8)) * 0.17 + (1 - along) * 0.03;
        const curl = tilt + along * 0.35;
        const out = Math.cos(curl) * along * length;
        const up = Math.sin(curl) * along * length * 0.8 + Math.abs(across) * 0.05;
        const side = across * wide * length;
        positions.push(Math.cos(turn) * out - Math.sin(turn) * side, up + 0.04, Math.sin(turn) * out + Math.cos(turn) * side);
        color.lerpColors(base, tip, Math.pow(along, 1.6)).multiplyScalar(0.72 + 0.28 * along);
        colors.push(color.r, color.g, color.b);
      };
      const steps = [0, 0.25, 0.5, 0.75, 1];
      for (let i = 0; i < 4; i++) {
        for (const [a, b] of [[-1, 0], [0, 1]]) {
          at(steps[i], a);
          at(steps[i + 1], a);
          at(steps[i + 1], b);
          at(steps[i], a);
          at(steps[i + 1], b);
          at(steps[i], b);
        }
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function koiGeometry() {
  const outline = [[1, 0.02], [0.94, 0.1], [0.8, 0.17], [0.55, 0.21], [0.25, 0.19], [-0.1, 0.13], [-0.45, 0.065], [-0.62, 0.05], [-0.8, 0.13], [-1.05, 0.2], [-0.98, 0.02]];
  const positions: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => [a, b, c, a, c, d].forEach(([x, z]) => positions.push(x, 0, z));
  for (let i = 0; i < outline.length - 1; i++) {
    const [x0, w0] = outline[i];
    const [x1, w1] = outline[i + 1];
    quad([x0, -w0], [x1, -w1], [x1, w1], [x0, w0]);
  }
  for (const side of [-1, 1]) quad([0.55, 0.17 * side], [0.42, 0.42 * side], [0.2, 0.38 * side], [0.34, 0.17 * side]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function blurTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d")!;
  const fill = context.createRadialGradient(32, 32, 14, 32, 32, 32);
  fill.addColorStop(0, "rgb(24 62 66 / 1)");
  fill.addColorStop(1, "rgb(24 62 66 / 0)");
  context.fillStyle = fill;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function createWorld({ renderer, still, thumbnail, report }: Setup): World {
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#dceae6");
  const camera = new THREE.PerspectiveCamera(20, 1, 1, 900);
  const sun = new THREE.DirectionalLight("#fff3dc", 2.3);
  sun.position.set(-5, 8, -4);
  scene.add(new THREE.HemisphereLight("#f4fbff", "#9fc0b4", 1.5), sun);

  const uniforms = { uTime: { value: 0 }, uWaves: { value: Array.from({ length: WAVES }, () => new THREE.Vector3(0, 0, -99)) } };
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({ uniforms, vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT }),
  );
  scene.add(water);

  const leaf = padTexture();
  const blur = blurTexture();
  const padMaterial = new THREE.MeshStandardMaterial({ map: leaf, roughness: 0.6, side: THREE.DoubleSide });
  const pads = new THREE.InstancedMesh(padGeometry(), padMaterial, CAPACITY);
  const shadows = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2.3, 2.3).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: blur, transparent: true, opacity: 0.2, depthWrite: false }),
    CAPACITY,
  );
  const lotusMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6, emissive: "#c77f92", emissiveIntensity: 0.32 });
  const lotuses = new THREE.InstancedMesh(lotusGeometry(), lotusMaterial, FLOWERS);
  const hearts = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 12, 8).scale(1, 0.7, 1), new THREE.MeshStandardMaterial({ color: "#e9b63a", roughness: 0.8 }), FLOWERS);
  const koiUniforms = { uSwim: uniforms.uTime };
  const koiMaterial = new THREE.ShaderMaterial({
    uniforms: koiUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 aLook; uniform float uSwim; varying vec2 vBody; varying vec3 vLook;
      void main() {
        vBody = position.xz; vLook = aLook;
        vec3 p = position; float tail = 1.0 - (p.x + 1.05) / 2.05;
        p.z += sin(uSwim * 5.0 + aLook.x * 40.0 + tail * 3.2) * 0.2 * tail * tail;
        gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vBody; varying vec3 vLook;
      float speck(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float patch_ = smoothstep(0.42, 0.52, cloud(vBody * vec2(2.6, 3.4) + vLook.x * 30.0));
        vec3 color = mix(vec3(0.99, 0.95, 0.9), mix(vec3(0.95, 0.45, 0.2), vec3(0.96, 0.66, 0.28), vLook.y), patch_);
        color *= 1.0 - 0.18 * smoothstep(0.06, 0.2, abs(vBody.y));
        gl_FragColor = vec4(mix(color, vec3(0.76, 0.89, 0.86), 0.24), 0.86);
      }`,
  });
  const koiShape = koiGeometry();
  const school = Array.from({ length: thumbnail ? 4 : KOI }, () => ({ x: rand(-14, 14), z: rand(-9, 9), heading: rand(0, 6), turn: 0, speed: rand(1, 1.8), size: rand(1.1, 1.7), aim: new THREE.Vector2(), rest: 0 }));
  koiShape.setAttribute("aLook", new THREE.InstancedBufferAttribute(new Float32Array(school.flatMap(() => [Math.random(), Math.random(), 0])), 3));
  const koi = new THREE.InstancedMesh(koiShape, koiMaterial, school.length);
  const layers = [koi, shadows, pads, lotuses, hearts];
  layers.forEach((mesh, order) => {
    mesh.frustumCulled = false;
    mesh.renderOrder = order + 1;
    scene.add(mesh);
  });

  type Pad = { x: number; z: number; vx: number; vz: number; hx: number; hz: number; tx: number; tz: number; r: number; angle: number; spin: number; y: number; when: number; kicked: boolean; decor: boolean; flower: number; grow: number };
  let list: Pad[] = [];
  let size = 29;
  let code: Code | null = null;
  let area = { w: 26, h: 16 };
  let time = 0;
  let gathered = false;
  let since = 99;
  let formedAt = -1;
  let rise = 0;
  let wave = 0;
  let aspect = 1.6;
  let dirty = false;
  const tilt = { yaw: 0, pitch: 0, held: false };
  const target = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const caster = new THREE.Raycaster();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  const scatter = (count: number) => {
    const pitch = Math.sqrt((area.w * area.h * 4) / count);
    const cols = Math.ceil((area.w * 2) / pitch);
    const rows = Math.ceil(count / cols);
    const spots = Array.from({ length: cols * rows }, (_, i) => ({
      x: -area.w + (((i % cols) + 0.5 + rand(-0.42, 0.42)) / cols) * area.w * 2,
      z: -area.h + ((Math.floor(i / cols) + 0.5 + rand(-0.42, 0.42)) / rows) * area.h * 2,
    }));
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [spots[i], spots[j]] = [spots[j], spots[i]];
    }
    return spots;
  };

  const populate = () => {
    if (!code) return;
    size = code.size;
    const full = size + 9;
    area = aspect > 1 ? { w: (full * Math.min(aspect, 2)) / 2, h: full / 2 } : { w: full / 2, h: full / 2 / Math.max(aspect, 0.5) };
    const goals: { x: number; z: number; r: number }[] = [];
    const half = (size - 1) / 2;
    for (const [col, row] of [[3, 3], [size - 4, 3], [3, size - 4]]) goals.push({ x: col - half, z: row - half, r: 1.68 });
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        const eye = [[3, 3], [size - 4, 3], [3, size - 4]].some(([c, r]) => Math.abs(col - c) < 2 && Math.abs(row - r) < 2);
        if (code.dark[row * size + col] && !eye) goals.push({ x: col - half, z: row - half, r: rand(0.55, 0.585) });
      }
    }
    const fresh = list.length === 0;
    const spots = scatter(goals.length);
    const loose = list.filter((pad) => !pad.decor && pad.r < 1);
    const large = list.filter((pad) => !pad.decor && pad.r >= 1);
    const grown = goals.map((goal, i): Pad => {
      const spot = spots[i % spots.length];
      const old = goal.r > 1 ? large.pop() : loose.pop();
      if (old) return Object.assign(old, { hx: spot.x, hz: spot.z, r: goal.r });
      return { ...spot, vx: 0, vz: 0, hx: spot.x, hz: spot.z, tx: 0, tz: 0, r: goal.r, angle: rand(0, 6.3), spin: rand(-0.12, 0.12), y: goal.r > 1 ? 0.22 : rand(0.02, 0.09), when: 0, kicked: true, decor: false, flower: -1, grow: fresh ? 1 : 0 };
    });
    const free = new Set(grown.slice(3));
    goals.forEach((goal, i) => {
      let best = grown[i];
      if (i > 2) {
        let nearest = Infinity;
        free.forEach((pad) => {
          const away = (pad.x - goal.x) ** 2 + (pad.z - goal.z) ** 2;
          if (away < nearest) {
            nearest = away;
            best = pad;
          }
        });
        free.delete(best);
      }
      best.tx = goal.x;
      best.tz = goal.z;
    });
    const edge = size / 2 + 3.4;
    const decor = Array.from({ length: FLOWERS }, (_, i): Pad => {
      const side = i % 2 ? 1 : -1;
      const slide = ((Math.floor(i / 2) + 0.5) / (FLOWERS / 2)) * 2 - 1;
      const wide = aspect > 1;
      const far = wide ? Math.max(edge + 1.6, area.w * rand(0.78, 0.96)) : Math.max(edge + 1.6, area.h * rand(0.72, 0.9));
      const x = wide ? side * far : slide * area.w * 0.85;
      const z = wide ? slide * area.h * 0.86 : side * far;
      const near = [(((i * 7) % FLOWERS) / (FLOWERS - 1) - 0.5) * area.w * 1.1, (((i * 3 + 1) % FLOWERS) / (FLOWERS - 1) - 0.5) * area.h * 1.1];
      return { x: near[0], z: near[1], vx: 0, vz: 0, hx: near[0], hz: near[1], tx: x, tz: z, r: rand(1.15, 1.75), angle: rand(0, 6.3), spin: rand(-0.03, 0.03), y: 0.24, when: 0, kicked: true, decor: true, flower: i, grow: 1 };
    });
    list = [...grown, ...decor].slice(0, CAPACITY);
    list.forEach((pad, i) => {
      color.setHSL(rand(0.37, 0.43), rand(0.42, 0.58), pad.decor ? rand(0.26, 0.32) : rand(0.17, 0.225));
      pads.setColorAt(i, color);
    });
    if (pads.instanceColor) pads.instanceColor.needsUpdate = true;
    dirty = false;
  };

  const ripple = (x: number, z: number) => {
    uniforms.uWaves.value[wave].set(x, z, time);
    wave = (wave + 1) % WAVES;
  };
  const gather = (x: number, z: number) => {
    ripple(x, z);
    gathered = true;
    since = 0;
    formedAt = -1;
    list.forEach((pad) => {
      const away = Math.hypot(pad.x - x, pad.z - z);
      pad.when = away / SPEED;
      pad.kicked = false;
      if (still) Object.assign(pad, { x: pad.tx, z: pad.tz, vx: 0, vz: 0, when: 0, kicked: true });
    });
    report(true, false);
  };
  const part = () => {
    gathered = false;
    since = 0;
    formedAt = -1;
    const spots = scatter(list.length);
    list.forEach((pad, i) => {
      if (pad.decor) return;
      pad.hx = lerp(pad.tx * 1.5, spots[i].x, 0.6);
      pad.hz = lerp(pad.tz * 1.2, spots[i].z, 0.6);
      if (still) Object.assign(pad, { x: pad.hx, z: pad.hz });
    });
    report(false, false);
  };

  return {
    scene,
    camera,
    setCode: (next) => {
      code = next;
      dirty = true;
    },
    act: (on) => {
      if (on) gather(rand(-4, 4), rand(-3, 3));
      else part();
    },
    press: (x, y) => {
      caster.setFromCamera(new THREE.Vector2(x, y), camera);
      const spot = caster.ray.intersectPlane(floor, new THREE.Vector3());
      tilt.held = true;
      if (!spot) return;
      if (gathered && formedAt > 0) {
        ripple(spot.x, spot.z);
        formedAt = time;
      } else gather(spot.x, spot.z);
    },
    drag: (dx, dy) => {
      tilt.yaw = clamp(tilt.yaw - dx * 0.004, -0.8, 0.8);
      tilt.pitch = clamp(tilt.pitch + Math.abs(dy) * 0.002, 0, 0.7);
    },
    release: () => {
      tilt.held = false;
    },
    update: (dt, view) => {
      aspect = view.width / view.height;
      if (dirty) {
        const again = gathered;
        populate();
        if (again) gather(0, 0);
      }
      time += dt;
      since += dt;
      uniforms.uTime.value = time;
      if (thumbnail && !gathered && since > 3) gather(rand(-6, 6), rand(-4, 4));
      if (gathered && formedAt > 0 && time - formedAt > (thumbnail ? 4 : HOLD) && !tilt.held && !still) part();

      let worst = 0;
      const waves = uniforms.uWaves.value;
      let flower = 0;
      list.forEach((pad, i) => {
        if (gathered && !pad.kicked && since > pad.when) {
          pad.kicked = true;
          const last = waves[(wave + WAVES - 1) % WAVES];
          const away = Math.hypot(pad.x - last.x, pad.z - last.y) || 1;
          const push = pad.decor ? 0.4 : 3;
          pad.vx += ((pad.x - last.x) / away) * push;
          pad.vz += ((pad.z - last.y) / away) * push;
          pad.spin += rand(-0.7, 0.7) * (pad.decor ? 0.1 : 1);
        }
        const called = gathered && pad.kicked;
        const gx = called ? pad.tx : pad.hx + (still ? 0 : Math.sin(time * 0.17 + i) * 0.7);
        const gz = called ? pad.tz : pad.hz + (still ? 0 : Math.cos(time * 0.13 + i * 1.7) * 0.7);
        const pull = called ? 6.5 : 0.09;
        const drag = called ? 4.4 : 0.85;
        pad.vx += ((gx - pad.x) * pull - pad.vx * drag) * dt;
        pad.vz += ((gz - pad.z) * pull - pad.vz * drag) * dt;
        pad.x += pad.vx * dt;
        pad.z += pad.vz * dt;
        pad.spin = damp(pad.spin, called ? 0 : Math.sin(i * 3.3) * 0.05, 0.9, dt);
        pad.angle += pad.spin * dt;
        pad.grow = damp(pad.grow, 1, 3, dt);
        worst = Math.max(worst, Math.abs(pad.x - pad.tx), Math.abs(pad.z - pad.tz));
        let bob = 0;
        waves.forEach((spot) => {
          const age = time - spot.z;
          if (age > 5) return;
          const x = Math.hypot(pad.x - spot.x, pad.z - spot.y) - age * SPEED;
          bob += Math.sin(x * 1.6) * Math.exp(-x * x * 0.3 - age * 0.55);
        });
        dummy.position.set(pad.x, pad.y + 0.04 + bob * 0.12, pad.z);
        dummy.rotation.set(bob * 0.22, pad.angle, bob * 0.16);
        dummy.scale.setScalar(pad.r * pad.grow);
        dummy.updateMatrix();
        pads.setMatrixAt(i, dummy.matrix);
        if (pad.flower >= 0 && pad.flower % 3 !== 1) {
          dummy.position.y += 0.1;
          dummy.scale.setScalar(pad.r * 0.62);
          dummy.updateMatrix();
          lotuses.setMatrixAt(flower, dummy.matrix);
          dummy.position.y += 0.2;
          dummy.updateMatrix();
          hearts.setMatrixAt(flower, dummy.matrix);
          flower++;
        }
        dummy.position.set(pad.x + 0.16, 0.012, pad.z + 0.2);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(pad.r * pad.grow);
        dummy.updateMatrix();
        shadows.setMatrixAt(i, dummy.matrix);
      });
      pads.count = shadows.count = list.length;
      lotuses.count = hearts.count = flower;

      school.forEach((fish, i) => {
        fish.rest -= dt;
        const wide = aspect > 1;
        if (fish.rest < 0 || (gathered && since < 0.1)) {
          fish.rest = rand(3, 7);
          const side = Math.random() < 0.5 ? -1 : 1;
          const outer = size / 2 + rand(4, 8);
          if (gathered) fish.aim.set(wide ? side * outer : rand(-area.w, area.w), wide ? rand(-area.h, area.h) : side * outer);
          else fish.aim.set(rand(-area.w, area.w) * 0.9, rand(-area.h, area.h) * 0.8);
        }
        const want = Math.atan2(-(fish.aim.y - fish.z), fish.aim.x - fish.x);
        const gap = Math.atan2(Math.sin(want - fish.heading), Math.cos(want - fish.heading));
        fish.turn = damp(fish.turn, clamp(gap, -1, 1) * (gathered ? 2.4 : 1), 2, dt);
        fish.heading += fish.turn * dt;
        const speed = fish.speed * (gathered && since < 4 ? 4 : 1) * (still ? 0 : 1);
        fish.x += Math.cos(fish.heading) * speed * dt;
        fish.z -= Math.sin(fish.heading) * speed * dt;
        dummy.position.set(fish.x, 0.006, fish.z);
        dummy.rotation.set(0, fish.heading, 0);
        dummy.scale.setScalar(fish.size);
        dummy.updateMatrix();
        koi.setMatrixAt(i, dummy.matrix);
      });
      layers.forEach((mesh) => (mesh.instanceMatrix.needsUpdate = true));

      const climbing = gathered && since > 0.9;
      rise = still ? (gathered ? 1 : 0) : clamp(rise + (climbing ? dt / 3 : gathered ? 0 : -dt / 5), 0, 1);
      if (!tilt.held) {
        tilt.yaw = damp(tilt.yaw, 0, 3, dt);
        tilt.pitch = damp(tilt.pitch, 0, 3, dt);
      }
      const k = smoother(rise);
      const { full, nudge } = framing(size, view);
      target.set(0, 0, nudge * k);
      aim(camera, target, lerp(0.72, Math.PI / 2, k) - tilt.pitch * k, lerp(0.22, 0, k) + tilt.yaw + (still ? 0 : (1 - k) * Math.sin(time * 0.1) * 0.05), full * lerp(thumbnail ? 0.45 : 0.6, 1, k), lerp(28, 14, k), aspect);

      if (gathered && formedAt < 0 && worst < 0.09 && rise === 1) {
        formedAt = time;
        report(true, true);
      }
    },
    dispose: () => {
      [water, ...layers].forEach((mesh) => {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      });
      layers.forEach((mesh) => mesh.dispose());
      leaf.dispose();
      blur.dispose();
    },
  };
}

export function LilyPondQr({ thumbnail = false }: { thumbnail?: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World | null>(null);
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

  return (
    <div
      ref={stageRef}
      className={thumbnail ? "" : "craft-fill not-prose"}
      style={{
        position: "relative",
        width: "100%",
        overflow: "hidden",
        background: "#dceae6",
        ...(thumbnail
          ? { maxWidth: "28rem", marginInline: "auto", aspectRatio: "16 / 9", pointerEvents: "none", borderRadius: 12 }
          : { minHeight: "34rem" }),
      }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={on ? "Lily pads drifting into a QR code on pale water" : "Lily pads and koi drifting on a pale pond"}
        className={thumbnail ? "" : "cursor-pointer"}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", touchAction: "none" }}
      />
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
                  "Touch the water"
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
              {on ? "Let them drift" : "Drop a pebble"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
