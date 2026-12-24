"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Cell = { x: number; z: number };
type Code = { size: number; cells: Cell[] };
type Api = { setRain: (on: boolean) => void; setCode: (code: Code) => void };
type Walker = {
  x: number;
  z: number;
  tx: number;
  tz: number;
  heading: number;
  pace: number;
  stride: number;
  moving: number;
  open: number;
  openSpeed: number;
  delay: number;
  settle: number;
  height: number;
  lift: number;
  scale: number;
  leaving: boolean;
  lane: number;
  way: number;
  look: number;
  accent: THREE.Color;
  coat: THREE.Color;
  legs: THREE.Color;
  skin: THREE.Color;
  hair: THREE.Color;
  canopy: THREE.Color;
};

const DEFAULT_LINK = "https://www.uicraft.in";
const MIN_VERSION = 3;
const MAX_VERSION = 6;
const CAPACITY = 1000;
const PASSERSBY = 44;
const GATHER = 4.4;
const RISE = 5.6;
const GARDEN = 3.9;
const PEOPLE = "/models/umbrella-people.glb";
const PLAZA = "/models/umbrella-plaza.glb";
const PIGEONS = 38;
const SIDES = [
  { x: 0, z: -1, turn: 0, cafe: -6.4, name: "CAFÉ LUMIÈRE", model: "cafe_a", cloth: "#1f5a48", ink: "#e8c98a" },
  { x: -1, z: 0, turn: Math.PI / 2, cafe: -11, name: "PETIT MATIN", model: "cafe_b", cloth: "#a33a30", ink: "#f0dcae" },
  { x: 0, z: 1, turn: Math.PI, cafe: -3, name: "BOULANGERIE", model: "cafe_b", cloth: "#2f4a6b", ink: "#f0dcae" },
  { x: 1, z: 0, turn: -Math.PI / 2, cafe: 2, name: "CAFÉ DU PARC", model: "cafe_a", cloth: "#c08a2e", ink: "#e8c98a" },
];
const LOOKS = ["overcoat", "trench", "puffer", "dresscoat", "flatcap", "hoodie", "suit", "skirt", "child"];
const CHILD = 8;
const HEIGHTS = [[1.08, 1.17], [1.01, 1.09], [1.07, 1.16], [1.0, 1.08], [1.03, 1.1], [1.05, 1.14], [1.08, 1.17], [1.0, 1.08], [0.72, 0.82]];
const BONES = ["body", "head", "thighL", "shinL", "footL", "thighR", "shinR", "footR", "upperL", "foreL", "handL", "upperR", "foreR", "handR"];
const SHOULDER = [-0.104, 0.812, -0.004];
const ELBOW = [-0.13, 0.645, -0.008];
const WRIST = [-0.137, 0.502, 0.006];
const GRIP = [-0.137, 0.452, 0.012];

const COATS = ["#1f2229", "#2b2f3a", "#2c3342", "#ab9170", "#8a7860", "#6b6f76", "#a9a49b", "#565e52", "#74403a", "#d3cabb", "#3f3835", "#b08d4e", "#64727f"];
const TROUSERS = ["#1b1d23", "#292c35", "#434852", "#4a433b", "#6a6256", "#15161a"];
const SCARVES = ["#b23a2e", "#d9c7a3", "#4c6a86", "#c98d2b", "#7c8b6c", "#e7e2d8"];
const SKINS = ["#e9bd9a", "#cf9570", "#9c6241", "#6b3f28", "#deaa84", "#f0cbb0"];
const HAIRS = ["#17110f", "#2b1c15", "#4a2d1c", "#101014", "#8a6238"];
const RAINCOATS = ["#d6a326", "#b8402f", "#3f6f8c"];
const CANOPIES = ["#14171f", "#14171f", "#191c24", "#10131a", "#1a2133", "#152221", "#24151c"];

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const backOut = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));

function normalizeLink(text: string) {
  const value = text.trim();
  if (!value) return DEFAULT_LINK;
  return /^[\w-]+(\.[\w-]+)+([/?#:].*)?$/.test(value) ? `https://${value}` : value;
}

function encode(text: string): Code | null {
  const bytes = Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join("");
  for (let version = MIN_VERSION; version <= MAX_VERSION; version++) {
    for (const level of ["H", "Q", "M"] as const) {
      try {
        const qr = qrcode(version as TypeNumber, level);
        qr.addData(bytes, "Byte");
        qr.make();
        const size = qr.getModuleCount();
        const cells: Cell[] = [];
        for (let row = 0; row < size; row++) {
          for (let col = 0; col < size; col++) {
            const finder = (row < 7 && (col < 7 || col >= size - 7)) || (row >= size - 7 && col < 7);
            if (!finder && qr.isDark(row, col)) cells.push({ x: col - (size - 1) / 2, z: row - (size - 1) / 2 });
          }
        }
        return { size, cells };
      } catch {}
    }
  }
  return null;
}

function tinted(geometry: THREE.BufferGeometry, color: string) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  const { r, g, b } = new THREE.Color(color);
  const count = flat.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  flat.deleteAttribute("uv");
  return flat;
}

function join(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return merged;
}

function rod(from: [number, number, number], to: [number, number, number], start: number, end: number, sides = 5) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const direction = b.clone().sub(a);
  const geometry = new THREE.CylinderGeometry(end, start, direction.length(), sides);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()));
  const middle = a.add(b).multiplyScalar(0.5);
  return geometry.translate(middle.x, middle.y, middle.z);
}

function canopyGeometry() {
  const ribs = 8;
  const rings = 6;
  const across = 4;
  const point = (ring: number, rib: number, step: number): [number, number, number] => {
    const t = ring / rings;
    const u = (step / across) * 2 - 1;
    const angle = ((rib + step / across + 0.5) * Math.PI * 2) / ribs;
    const radius = 0.59 * Math.sin((t * Math.PI) / 2.15) * (1 - 0.095 * (1 - u * u));
    return [Math.cos(angle) * radius, -0.27 * t ** 2.1 - 0.02 * t * (1 - u * u) * (1 - t * 1.7), Math.sin(angle) * radius];
  };
  const parts: THREE.BufferGeometry[] = [];
  for (let rib = 0; rib < ribs; rib++) {
    const positions: number[] = [];
    const index: number[] = [];
    for (let ring = 0; ring <= rings; ring++) {
      for (let step = 0; step <= across; step++) {
        positions.push(...point(ring, rib, step));
        if (ring === rings || step === across) continue;
        const a = ring * (across + 1) + step;
        const c = a + across + 1;
        if (ring > 0) index.push(a, a + 1, c);
        index.push(a + 1, c + 1, c);
      }
    }
    const panel = new THREE.BufferGeometry();
    panel.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    panel.setIndex(index);
    panel.computeVertexNormals();
    parts.push(tinted(panel, "#ffffff"));
    const [mx, my, mz] = point(3, rib, 0);
    const [ex, ey, ez] = point(rings, rib, 0);
    parts.push(tinted(rod([0, -0.02, 0], [mx, my - 0.012, mz], 0.004, 0.004, 3), "#c8ccd4"));
    parts.push(tinted(rod([mx, my - 0.012, mz], [ex, ey - 0.004, ez], 0.004, 0.003, 3), "#c8ccd4"));
  }
  return join(parts);
}

function handleGeometry() {
  const curve = new THREE.CatmullRomCurve3(
    [
      [0, 0.05, 0],
      [0, 0, 0],
      [0, -0.055, 0],
      [0, -0.088, 0.012],
      [0, -0.1, 0.034],
      [0, -0.088, 0.056],
      [0, -0.066, 0.061],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  );
  return join([
    tinted(new THREE.CylinderGeometry(0.0065, 0.0065, 0.5, 5).translate(0, 0.27, 0), "#8b9099"),
    tinted(new THREE.CylinderGeometry(0.004, 0.011, 0.07, 6).translate(0, 0.53, 0), "#6d7078"),
    tinted(new THREE.TubeGeometry(curve, 16, 0.0108, 8), "#6b3f22"),
  ]);
}

const RIG = `
  attribute vec2 aLook; attribute vec4 aBone; attribute vec4 aWeight; attribute vec4 aPose;
  vec3 turn(vec3 p, vec3 a) {
    vec3 c = cos(a); vec3 s = sin(a);
    p.yz = vec2(c.x * p.y - s.x * p.z, s.x * p.y + c.x * p.z);
    p.xy = vec2(c.z * p.x - s.z * p.y, s.z * p.x + c.z * p.y);
    p.xz = vec2(c.y * p.x + s.y * p.z, c.y * p.z - s.y * p.x);
    return p;
  }
  void bend(float bone, vec3 p, vec3 n, out vec3 q, out vec3 m) {
    float swing = sin(aPose.x); float lead = cos(aPose.x); float pace = aPose.y; float raise = aPose.z;
    q = p; m = n;
    if (bone < 0.5) return;
    if (bone < 1.5) {
      vec3 look = vec3(0.04 * sin(aPose.w * 0.23), 0.3 * sin(aPose.w * 0.31), 0.0);
      vec3 neck = vec3(0.0, 0.865, -0.01);
      q = neck + turn(p - neck, look); m = turn(n, look);
      return;
    }
    if (bone < 7.5) {
      float side = bone < 4.5 ? 1.0 : -1.0;
      float part = bone < 4.5 ? bone - 2.0 : bone - 5.0;
      vec3 hip = vec3(0.047 * side, 0.52, 0.0);
      vec3 knee = vec3(0.05 * side, 0.285, 0.004);
      vec3 ankle = vec3(0.05 * side, 0.048, -0.006);
      vec3 thigh = vec3(-swing * side * 0.46 * pace, 0.0, 0.0);
      vec3 shin = vec3(thigh.x + 0.06 * pace + max(0.0, lead * side) * 0.95 * pace, 0.0, 0.0);
      vec3 foot = vec3(clamp(shin.x * 0.7, -0.3, 0.8), 0.0, 0.0);
      if (part < 0.5) { q = hip + turn(p - hip, thigh); m = turn(n, thigh); return; }
      vec3 at = hip + turn(knee - hip, thigh);
      if (part < 1.5) { q = at + turn(p - knee, shin); m = turn(n, shin); return; }
      at += turn(ankle - knee, shin);
      q = at + turn(p - ankle, foot); m = turn(n, foot);
      return;
    }
    float side = bone < 10.5 ? 1.0 : -1.0;
    float part = bone < 10.5 ? bone - 8.0 : bone - 11.0;
    vec3 flip = vec3(-side, 1.0, 1.0);
    vec3 shoulder = vec3(-0.104, 0.812, -0.004) * flip;
    vec3 elbow = vec3(-0.13, 0.645, -0.008) * flip;
    vec3 wrist = vec3(-0.137, 0.502, 0.006) * flip;
    vec3 upper; vec3 fore; vec3 hand;
    if (side > 0.0) {
      upper = vec3(swing * 0.36 * pace, 0.0, 0.02);
      fore = vec3(upper.x - 0.16 - max(0.0, -swing) * 0.22 * pace, 0.0, 0.0);
      hand = vec3(fore.x * 0.4, 0.0, 0.0);
    } else {
      float sway = -swing * 0.2 * pace;
      upper = vec3(mix(sway, -0.12, raise), 0.0, mix(-0.02, 0.06, raise));
      fore = vec3(mix(sway - 0.2, -2.15, raise), 0.24 * raise, 0.0);
      hand = vec3(mix(sway + 0.42, -1.5707963 + sin(aPose.w) * 0.018, raise), 0.0, 0.0);
    }
    if (part < 0.5) { q = shoulder + turn(p - shoulder, upper); m = turn(n, upper); return; }
    vec3 at = shoulder + turn(elbow - shoulder, upper);
    if (part < 1.5) { q = at + turn(p - elbow, fore); m = turn(n, fore); return; }
    at += turn(wrist - elbow, fore);
    q = at + turn(p - wrist, hand); m = turn(n, hand);
  }
  void pose(vec3 p, vec3 n, out vec3 q, out vec3 m) {
    q = vec3(0.0); m = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      if (aWeight[i] <= 0.0) continue;
      vec3 a; vec3 b;
      bend(aBone[i], p, n, a, b);
      q += a * aWeight[i]; m += b * aWeight[i];
    }
  }`;

function turned([x, y, z]: number[], [ax, ay, az]: number[]) {
  let c = Math.cos(ax);
  let s = Math.sin(ax);
  [y, z] = [c * y - s * z, s * y + c * z];
  c = Math.cos(az);
  s = Math.sin(az);
  [x, y] = [c * x - s * y, s * x + c * y];
  c = Math.cos(ay);
  s = Math.sin(ay);
  return [c * x + s * z, y, c * z - s * x];
}

function holding(swing: number, pace: number, raise: number, breath: number) {
  const sway = -swing * 0.2 * pace;
  const upper = [lerp(sway, -0.12, raise), 0, lerp(-0.02, 0.06, raise)];
  const fore = [lerp(sway - 0.2, -2.15, raise), 0.24 * raise, 0];
  const hand = lerp(sway + 0.42, -Math.PI / 2 + Math.sin(breath) * 0.018, raise);
  const arm = turned([0, 1, 2].map((i) => ELBOW[i] - SHOULDER[i]), upper);
  const forearm = turned([0, 1, 2].map((i) => WRIST[i] - ELBOW[i]), fore);
  const palm = turned([0, 1, 2].map((i) => GRIP[i] - WRIST[i]), [hand, 0, 0]);
  return { x: SHOULDER[0] + arm[0] + forearm[0] + palm[0], y: SHOULDER[1] + arm[1] + forearm[1] + palm[1], z: SHOULDER[2] + arm[2] + forearm[2] + palm[2], tilt: hand };
}

const HOLD = holding(0, 0, 1, 0);

function personGeometry(source: THREE.SkinnedMesh) {
  const geometry = new THREE.InstancedBufferGeometry();
  const { index, attributes } = source.geometry;
  const order = source.skeleton.bones.map((bone) => BONES.indexOf(bone.name));
  const bones = new Float32Array(attributes.skinIndex.count * 4);
  for (let i = 0; i < attributes.skinIndex.count; i++) {
    for (let j = 0; j < 4; j++) bones[i * 4 + j] = Math.max(0, order[attributes.skinIndex.getComponent(i, j)]);
  }
  geometry.setIndex(index);
  geometry.setAttribute("position", attributes.position);
  geometry.setAttribute("normal", attributes.normal);
  geometry.setAttribute("aLook", attributes.uv);
  geometry.setAttribute("aBone", new THREE.BufferAttribute(bones, 4));
  geometry.setAttribute("aWeight", attributes.skinWeight);
  return geometry;
}

function stoneTextures(detail: number) {
  const make = () => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = detail;
    return canvas;
  };
  const color = make();
  const relief = make();
  const paint = color.getContext("2d")!;
  const bump = relief.getContext("2d")!;
  const rows = 8;
  const slab = detail / rows;
  paint.fillStyle = "#8f887d";
  paint.fillRect(0, 0, detail, detail);
  bump.fillStyle = "#1c1c1c";
  bump.fillRect(0, 0, detail, detail);
  const gap = Math.max(1, detail / 460);
  for (let row = 0; row < rows; row++) {
    for (let col = -1; col < rows / 2 + 1; col++) {
      const x = (col + (row % 2) * 0.5) * slab * 2;
      const seed = Math.sin((((col + 4) % 4) + 1) * 127.1 + row * 311.7) * 43758.5453;
      const tone = seed - Math.floor(seed);
      paint.fillStyle = `hsl(${34 + tone * 8} ${6 + tone * 7}% ${83 + tone * 9}%)`;
      paint.fillRect(x + gap, row * slab + gap, slab * 2 - gap * 2, slab - gap * 2);
      const level = Math.round(165 + tone * 40);
      bump.fillStyle = `rgb(${level} ${level} ${level})`;
      bump.fillRect(x + gap, row * slab + gap, slab * 2 - gap * 2, slab - gap * 2);
    }
  }
  const specks = (detail * detail) / 26;
  for (let i = 0; i < specks; i++) {
    const x = Math.random() * detail;
    const y = Math.random() * detail;
    const size = rand(0.6, 1.9) * (detail / 1024);
    paint.fillStyle = Math.random() < 0.55 ? `rgb(92 84 74 / ${rand(0.05, 0.24)})` : `rgb(255 253 248 / ${rand(0.08, 0.35)})`;
    paint.fillRect(x, y, size, size);
    bump.fillStyle = `rgb(${Math.random() < 0.5 ? "0 0 0" : "255 255 255"} / 0.08)`;
    bump.fillRect(x, y, size, size);
  }
  return [color, relief].map((canvas, index) => {
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.setScalar(100);
    texture.anisotropy = 12;
    if (index === 0) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  });
}

function slateTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d")!;
  for (let row = 0; row < 16; row++) {
    for (let col = -1; col < 17; col++) {
      const x = (col + (row % 2) * 0.5) * 16;
      context.fillStyle = `hsl(${rand(200, 220)} ${rand(4, 9)}% ${rand(34, 58)}%)`;
      context.fillRect(x, row * 16, 16, 16);
      context.fillStyle = "rgb(0 0 0 / 0.5)";
      context.fillRect(x, row * 16 + 13.5, 16, 2.5);
      context.fillRect(x, row * 16, 1, 16);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function foliage(count: number, size: number, place: (spot: THREE.Vector3, normal: THREE.Vector3) => number) {
  const positions = new Float32Array(count * 18);
  const normals = new Float32Array(count * 18);
  const colors = new Float32Array(count * 18);
  const spot = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const tone = new THREE.Color();
  const corners = [
    [-1, 0],
    [0, -0.55],
    [1, 0],
    [-1, 0],
    [1, 0],
    [0, 0.55],
  ];
  for (let leaf = 0; leaf < count; leaf++) {
    const light = place(spot, normal);
    side.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).cross(normal).normalize();
    up.crossVectors(normal, side).addScaledVector(normal, rand(-0.9, 0.9)).normalize();
    const reach = size * rand(0.7, 1.3);
    tone.setHSL(rand(0.22, 0.29), rand(0.02, 0.18), clamp(light * rand(0.72, 1), 0, 1));
    corners.forEach(([a, b], corner) => {
      const at = (leaf * 6 + corner) * 3;
      positions[at] = spot.x + (side.x * a + up.x * b) * reach;
      positions[at + 1] = spot.y + (side.y * a + up.y * b) * reach;
      positions[at + 2] = spot.z + (side.z * a + up.z * b) * reach;
      normals.set([normal.x, normal.y, normal.z], at);
      colors.set([tone.r, tone.g, tone.b], at);
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function treeGeometries(leaves: number) {
  const puffs: [number, number, number, number][] = [
    [0, 3.55, 0, 0.95],
    [0.72, 2.95, 0.2, 0.78],
    [-0.62, 3.0, 0.42, 0.8],
    [-0.2, 2.85, -0.75, 0.76],
    [0.42, 3.25, -0.5, 0.72],
    [0.1, 2.75, 0.72, 0.66],
    [-0.75, 2.7, -0.25, 0.6],
  ];
  const crown = foliage(leaves, 0.14, (spot, normal) => {
    const [x, y, z, radius] = pick(puffs);
    normal.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
    const depth = Math.cbrt(rand(0.15, 1.1));
    spot.set(x, y, z).addScaledVector(normal, radius * depth);
    normal.set(spot.x, (spot.y - 2.8) * 1.1, spot.z).normalize().lerp(new THREE.Vector3(0, 1, 0), 0.2).normalize();
    return clamp(0.3 + (spot.y - 2.1) * 0.24 + (depth - 0.8) * 0.9, 0.16, 0.86);
  });
  const wood = join([
    rod([0, 0, 0], [0.04, 1.3, 0.02], 0.15, 0.1, 9),
    rod([0.04, 1.3, 0.02], [0, 3.3, 0], 0.1, 0.04, 7),
    ...puffs.slice(1).map(([x, y, z], index) => rod([0.03, 1.5 + index * 0.11, 0.01], [x * 0.9, y, z * 0.9], 0.05, 0.018, 5)),
  ]);
  return { crown, wood };
}

function hedgeGeometry(leaves: number) {
  const runs = [
    { x: 0, z: -3, w: 7, d: 1 },
    { x: 0, z: 3, w: 7, d: 1 },
    { x: -3, z: 0, w: 1, d: 5 },
    { x: 3, z: 0, w: 1, d: 5 },
  ];
  const tall = 0.6;
  return foliage(leaves, 0.052, (spot, normal) => {
    const run = Math.random() < 0.58 ? runs[Math.random() < 0.5 ? 0 : 1] : runs[Math.random() < 0.5 ? 2 : 3];
    const top = run.w * run.d;
    const walls = 2 * (run.w + run.d) * tall;
    const inset = rand(-0.03, 0.012);
    if (Math.random() < top / (top + walls)) {
      spot.set(run.x + rand(-0.49, 0.49) * run.w, tall + inset, run.z + rand(-0.49, 0.49) * run.d);
      normal.set(rand(-0.35, 0.35), 1, rand(-0.35, 0.35)).normalize();
      return rand(0.42, 0.72);
    }
    const wide = Math.random() < run.w / (run.w + run.d);
    const sign = Math.random() < 0.5 ? -1 : 1;
    const y = rand(0.02, tall);
    if (wide) spot.set(run.x + rand(-0.49, 0.49) * run.w, y, run.z + sign * (run.d / 2 + inset - 0.02));
    else spot.set(run.x + sign * (run.w / 2 + inset - 0.02), y, run.z + rand(-0.49, 0.49) * run.d);
    normal.set(wide ? rand(-0.3, 0.3) : sign, rand(0, 0.5), wide ? sign : rand(-0.3, 0.3)).normalize();
    return 0.2 + (y / tall) * 0.36;
  });
}

function bushGeometry(leaves: number) {
  return foliage(leaves, 0.045, (spot, normal) => {
    normal.set(rand(-1, 1), rand(-0.4, 1), rand(-1, 1)).normalize();
    spot.copy(normal).multiplyScalar(rand(0.12, 0.2));
    spot.y += 0.12;
    return clamp(0.32 + spot.y * 1.3, 0.2, 0.75);
  });
}

function litterGeometry(leaves: number) {
  return foliage(leaves, 0.055, (spot, normal) => {
    const angle = rand(0, Math.PI * 2);
    const reach = Math.sqrt(Math.random()) * 1.9;
    spot.set(Math.cos(angle) * reach, 0.03, Math.sin(angle) * reach);
    normal.set(rand(-0.1, 0.1), 1, rand(-0.1, 0.1)).normalize();
    return rand(0.45, 0.75);
  });
}

function signTexture(text: string, ink: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 128;
  const context = canvas.getContext("2d")!;
  context.fillStyle = ink;
  context.font = "600 84px Georgia, 'Times New Roman', serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.letterSpacing = "14px";
  context.fillText(text, 519, 68, 960);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function daylight(renderer: THREE.WebGLRenderer) {
  const room = new THREE.Scene();
  const geometry = new THREE.SphereGeometry(50, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `varying vec3 vWay; void main() { vWay = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vWay; void main() {
      float h = vWay.y;
      vec3 sky = mix(vec3(1.05, 1.02, 0.96), vec3(0.62, 0.74, 0.9), smoothstep(0.0, 0.8, h));
      vec3 floor = vec3(0.5, 0.47, 0.43);
      vec3 c = mix(floor, sky, smoothstep(-0.06, 0.06, h));
      c += vec3(3.0, 2.5, 1.8) * smoothstep(0.9, 1.0, dot(vWay, normalize(vec3(-0.75, 0.55, 0.4))));
      gl_FragColor = vec4(c, 1.0); }`,
  });
  room.add(new THREE.Mesh(geometry, material));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room);
  pmrem.dispose();
  geometry.dispose();
  material.dispose();
  return target;
}

function assign(walkers: Walker[], cells: Cell[]) {
  const order = walkers.map((_, index) => index).sort(() => Math.random() - 0.5);
  const free = cells.slice();
  const chosen = new Map<number, Cell>();
  for (const index of order) {
    const walker = walkers[index];
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < free.length; i++) {
      const distance = (free[i].x - walker.x) ** 2 + (free[i].z - walker.z) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    }
    chosen.set(index, free[best]);
    free[best] = free[free.length - 1];
    free.pop();
  }
  const cost = (walker: Walker, cell: Cell) => (cell.x - walker.x) ** 2 + (cell.z - walker.z) ** 2;
  for (let round = 0; round < 60000; round++) {
    const i = Math.floor(Math.random() * walkers.length);
    const j = Math.floor(Math.random() * walkers.length);
    const a = chosen.get(i)!;
    const b = chosen.get(j)!;
    if (cost(walkers[i], b) + cost(walkers[j], a) < cost(walkers[i], a) + cost(walkers[j], b)) {
      chosen.set(i, b);
      chosen.set(j, a);
    }
  }
  walkers.forEach((walker, index) => {
    const cell = chosen.get(index)!;
    walker.tx = cell.x;
    walker.tz = cell.z;
  });
}

function crosses(x0: number, z0: number, x1: number, z1: number, cx: number, cz: number, half: number) {
  let enter = 0;
  let exit = 1;
  for (const [from, delta] of [
    [x0 - cx, x1 - x0],
    [z0 - cz, z1 - z0],
  ]) {
    if (Math.abs(delta) < 1e-6) {
      if (Math.abs(from) >= half) return false;
      continue;
    }
    const a = (-half - from) / delta;
    const b = (half - from) / delta;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
  }
  return enter < exit;
}

export function UmbrellaQr({ thumbnail = false }: { thumbnail?: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const apiRef = useRef<Api | null>(null);
  const [link, setLink] = useState(DEFAULT_LINK);
  const [raining, setRaining] = useState(false);
  const [formed, setFormed] = useState(false);
  const tooLong = encodeLength(link) > 106;

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    } catch {
      return;
    }
    let pixelRatio = Math.min(window.devicePixelRatio || 1, thumbnail ? 1.5 : 2);
    let slowFrames = 0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];
    const keep = <T extends THREE.BufferGeometry>(geometry: T) => {
      geometries.push(geometry);
      return geometry;
    };
    const paint = <T extends THREE.Material>(material: T) => {
      materials.push(material);
      return material;
    };

    const dryAir = new THREE.Color("#ece2d3");
    const wetAir = new THREE.Color("#ccd5dc");
    const dryStone = new THREE.Color("#e9e0d2");
    const wetStone = new THREE.Color("#dfe4e8");
    const drySun = new THREE.Color("#ffdcae");
    const wetSun = new THREE.Color("#edf3fb");

    const scene = new THREE.Scene();
    const air = dryAir.clone();
    const fog = new THREE.Fog(air, 30, 90);
    scene.background = air;
    scene.fog = fog;
    const environment = daylight(renderer);
    scene.environment = environment.texture;
    const camera = new THREE.PerspectiveCamera(30, 1, 1, 900);

    const sky = new THREE.HemisphereLight("#ffffff", "#d9d3ca", 1.9);
    const sun = new THREE.DirectionalLight(drySun, 2.3);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(thumbnail ? 1024 : 3072);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 1.6;
    const reach = 30;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 120 });
    scene.add(sky, sun, sun.target);

    const [stone, relief] = stoneTextures(thumbnail ? 512 : 1024);
    const slate = slateTexture();
    textures.push(stone, relief, slate);
    const mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    const mirrorCamera = new THREE.PerspectiveCamera();
    const groundUniforms = {
      uMirror: { value: mirror.texture },
      uMirrorMatrix: { value: new THREE.Matrix4() },
      uWet: { value: 0 },
      uTime: { value: 0 },
    };
    const groundMaterial = paint(
      new THREE.MeshStandardMaterial({ map: stone, bumpMap: relief, bumpScale: 1.2, color: dryStone, roughness: 0.86, envMapIntensity: 0.55 }),
    );
    groundMaterial.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, groundUniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform mat4 uMirrorMatrix; varying vec4 vMirror; varying vec3 vSpot;")
        .replace("#include <fog_vertex>", "#include <fog_vertex>\nvSpot = (modelMatrix * vec4(transformed, 1.0)).xyz; vMirror = uMirrorMatrix * vec4(vSpot, 1.0);");
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform sampler2D uMirror; uniform float uWet; uniform float uTime; varying vec4 vMirror; varying vec3 vSpot;
          float speck(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float cloud(vec2 p) {
            vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + vec2(1, 1)), f.x), f.y);
          }
          float layers(vec2 p) { return cloud(p) * 0.55 + cloud(p * 2.1 + 3.7) * 0.3 + cloud(p * 4.3 + 9.1) * 0.15; }
          vec3 ring(vec2 p, float seed) {
            vec2 cell = floor(p);
            float beat = uTime * 1.5 + speck(cell + seed) * 9.0;
            float turn = floor(beat);
            float age = fract(beat);
            vec2 away = fract(p) - (vec2(speck(cell + turn + seed), speck(cell - turn + seed * 2.0)) * 0.4 + 0.3);
            float d = length(away);
            float crest = smoothstep(0.04, 0.0, abs(d - age * 0.28)) * (1.0 - age) * (1.0 - age);
            return vec3(away / max(d, 0.001) * crest, crest);
          }`,
        )
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
          float broad = layers(vSpot.xz * 0.16);
          float puddle = smoothstep(0.47, 0.6, layers(vSpot.xz * 0.34 + 4.0));
          diffuseColor.rgb *= 0.9 + broad * 0.2;
          diffuseColor.rgb *= 1.0 - uWet * puddle * 0.07;`,
        )
        .replace(
          "#include <opaque_fragment>",
          `vec3 drip = (ring(vSpot.xz * 1.9, 1.0) + ring(vSpot.xz * 1.35 + 7.3, 4.0) + ring(vSpot.xz * 2.7 + 2.1, 9.0)) * uWet;
          vec3 toEye = normalize(cameraPosition - vSpot);
          float graze = pow(1.0 - clamp(toEye.y, 0.0, 1.0), 1.6);
          vec2 seat = vMirror.xy / vMirror.w;
          vec2 warp = drip.xy * 0.03 + (vec2(layers(vSpot.xz * 9.0), layers(vSpot.xz * 9.0 + 20.0)) - 0.5) * mix(0.02, 0.004, puddle);
          float smear = mix(0.02, 0.0035, puddle);
          vec3 shine = vec3(0.0);
          if (uWet * graze > 0.004) for (int i = 0; i < 7; i++) {
            float slide = float(i) - 3.0;
            shine += texture2D(uMirror, seat + warp + vec2(sin(slide * 2.4) * 0.12, slide * 0.4) * smear).rgb;
          }
          shine /= 7.0;
          outgoingLight *= 1.0 - uWet * smoothstep(0.03, 0.45, graze) * mix(0.3, 0.48, puddle);
          float gloss = uWet * smoothstep(0.02, 0.62, graze) * mix(0.4, 0.86, puddle);
          outgoingLight = mix(outgoingLight, shine, clamp(gloss, 0.0, 0.92));
          outgoingLight += drip.z * mix(0.03, 0.13, graze);
          #include <opaque_fragment>`,
        );
    };
    const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(400, 400)), groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const leafMaterial = paint(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.62, envMapIntensity: 0.5 }));
    const hedgeMaterial = paint(leafMaterial.clone());
    hedgeMaterial.color.set("#5f8a55");
    const coreMaterial = paint(new THREE.MeshStandardMaterial({ color: "#14251a", roughness: 1 }));
    const roofMaterial = paint(new THREE.MeshStandardMaterial({ map: slate, bumpMap: slate, bumpScale: 1.5, color: "#80868c", roughness: 0.5 }));
    const trimMaterial = paint(new THREE.MeshStandardMaterial({ color: "#efe9dd", roughness: 0.55 }));
    const darkMaterial = paint(new THREE.MeshStandardMaterial({ color: "#1d2326", roughness: 0.42, metalness: 0.5 }));
    const coreGeometry = keep(
      join([
        new THREE.BoxGeometry(6.93, 0.56, 0.93).translate(0, 0.28, -3),
        new THREE.BoxGeometry(6.93, 0.56, 0.93).translate(0, 0.28, 3),
        new THREE.BoxGeometry(0.93, 0.56, 5.1).translate(-3, 0.28, 0),
        new THREE.BoxGeometry(0.93, 0.56, 5.1).translate(3, 0.28, 0),
      ]),
    );
    const roofGeometry = keep(new THREE.BufferGeometry());
    {
      const levels = [
        [1.53, 1.72],
        [1.05, 1.95],
        [0.55, 2.28],
        [0.0, 2.75],
      ];
      const positions: number[] = [];
      const uvs: number[] = [];
      for (let face = 0; face < 4; face++) {
        const cos = Math.round(Math.cos((face * Math.PI) / 2));
        const sin = Math.round(Math.sin((face * Math.PI) / 2));
        const at = (across: number, level: number) => {
          const [half, y] = levels[level];
          const x = across * half;
          positions.push(x * cos + half * sin, y, -x * sin + half * cos);
          uvs.push(x * 0.5, level * 0.42);
        };
        for (let level = 0; level < 3; level++) {
          at(-1, level);
          at(1, level);
          at(1, level + 1);
          at(-1, level);
          at(1, level + 1);
          at(-1, level + 1);
        }
      }
      roofGeometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      roofGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      roofGeometry.computeVertexNormals();
    }
    const posts = [-1.2, 1.2].flatMap((x) => [-1.2, 1.2].map((z) => [x, z]));
    const trimGeometry = keep(
      join([
        new THREE.BoxGeometry(2.96, 0.1, 2.96).translate(0, 1.66, 0),
        new THREE.BoxGeometry(2.6, 0.14, 2.6).translate(0, 1.55, 0),
        new THREE.BoxGeometry(2.9, 0.07, 2.9).translate(0, 0.035, 0),
        new THREE.BoxGeometry(2.7, 0.07, 2.7).translate(0, 0.105, 0),
        ...posts.flatMap(([x, z]) => [
          new THREE.CylinderGeometry(0.055, 0.068, 1.36, 14).translate(x, 0.82, z),
          new THREE.BoxGeometry(0.2, 0.09, 0.2).translate(x, 0.185, z),
          new THREE.BoxGeometry(0.19, 0.07, 0.19).translate(x, 1.46, z),
        ]),
      ]),
    );
    const bars: THREE.BufferGeometry[] = [new THREE.SphereGeometry(0.07, 12, 9).translate(0, 2.82, 0), new THREE.CylinderGeometry(0.012, 0.03, 0.3, 8).translate(0, 2.98, 0)];
    for (const [ax, az, bx, bz] of [
      [-1.2, -1.2, 1.2, -1.2],
      [-1.2, -1.2, -1.2, 1.2],
      [1.2, -1.2, 1.2, 1.2],
    ]) {
      bars.push(rod([ax, 0.5, az], [bx, 0.5, bz], 0.016, 0.016), rod([ax, 0.22, az], [bx, 0.22, bz], 0.01, 0.01));
      for (let bar = 1; bar < 16; bar++) {
        const x = lerp(ax, bx, bar / 16);
        const z = lerp(az, bz, bar / 16);
        bars.push(rod([x, 0.22, z], [x, 0.5, z], 0.007, 0.007, 4));
      }
    }
    const railGeometry = keep(join(bars));
    const leafyGeometry = keep(hedgeGeometry(thumbnail ? 5000 : 15000));
    const gardens = [
      [-1, -1],
      [1, -1],
      [-1, 1],
    ].map(([sx, sz]) => {
      const group = new THREE.Group();
      for (const [geometry, material] of [
        [coreGeometry, coreMaterial],
        [leafyGeometry, hedgeMaterial],
        [roofGeometry, roofMaterial],
        [trimGeometry, trimMaterial],
        [railGeometry, darkMaterial],
      ] as const) {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = geometry !== leafyGeometry;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      scene.add(group);
      return { group, sx, sz };
    });

    const dummy = new THREE.Object3D();
    const treeSpots: [number, number, number][] = [];
    for (let ring = 0; ring < 3; ring++) {
      for (let along = -7; along <= 7; along++) {
        const out = 12 + ring * 5.5;
        const slide = along * 5 + (ring % 2) * 2.5;
        treeSpots.push([slide, out, 0], [slide, -out, 0], [slide, out, 1], [slide, -out, 1]);
      }
    }
    const tree = treeGeometries(thumbnail ? 600 : 1700);
    const trunkMaterial = paint(new THREE.MeshStandardMaterial({ color: "#6a5b4d", roughness: 0.95 }));
    const crowns = new THREE.InstancedMesh(keep(tree.crown), leafMaterial, treeSpots.length);
    const trunks = new THREE.InstancedMesh(keep(tree.wood), trunkMaterial, treeSpots.length);
    crowns.castShadow = trunks.castShadow = true;
    crowns.receiveShadow = true;
    crowns.frustumCulled = trunks.frustumCulled = false;

    const litter = new THREE.InstancedMesh(keep(litterGeometry(thumbnail ? 20 : 60)), leafMaterial, treeSpots.length);
    litter.frustumCulled = false;
    litter.receiveShadow = true;
    scene.add(litter);

    const solid = paint(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, envMapIntensity: 0.8, side: THREE.DoubleSide }));
    const glass = paint(new THREE.MeshStandardMaterial({ color: "#3b2a1c", emissive: "#ff9d4a", emissiveIntensity: 0.25, roughness: 0.08, metalness: 0.1 }));
    const bushes = new THREE.InstancedMesh(keep(bushGeometry(thumbnail ? 90 : 260)), hedgeMaterial, SIDES.length * 6);
    bushes.frustumCulled = false;
    bushes.castShadow = true;
    scene.add(bushes);
    const furniture: { name: string; mesh: THREE.InstancedMesh }[] = [];
    const cafes: THREE.Group[] = [];
    const besides: Record<string, number[][]> = {
      bench: [[-6.3, 10.1], [6.8, 10.1], [-11.6, 10.1]],
      bin: [[-7.3, 10.2], [7.8, 10.2]],
      planter: [[4.7, 10.4], [-4.5, 10.4]],
      rack: [[-9.2, 10.4]],
      cart: [[10.6, 10.7]],
    };
    const furnish = (size: number) => {
      const put = (mesh: THREE.InstancedMesh, index: number, side: (typeof SIDES)[number], along: number, out: number, lift = 0) => {
        const far = size / 2 + out;
        dummy.position.set(side.x * far + (side.z ? along : 0), lift, side.z * far + (side.x ? along : 0));
        dummy.rotation.set(0, side.turn, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
      };
      SIDES.forEach((side, index) => {
        const far = size / 2 + 12.9;
        cafes[index]?.position.set(side.x * far + (side.z ? side.cafe : 0), 0, side.z * far + (side.x ? side.cafe : 0));
        const flip = side.z > 0 || side.x < 0 ? -1 : 1;
        [-4.9, -4.5, -4.1, 4.3, 4.7, 5.1].forEach((along, slot) => put(bushes, index * 6 + slot, side, side.cafe + along * 1, 10.4, 0.32));
        furniture.forEach(({ name, mesh }) => {
          const spots = besides[name];
          spots.forEach(([along, out], slot) => put(mesh, index * spots.length + slot, side, side.cafe + along * (name === "planter" ? 1 : flip), out));
        });
      });
      [bushes, ...furniture.map(({ mesh }) => mesh)].forEach((mesh) => (mesh.instanceMatrix.needsUpdate = true));
    };

    const lampSpots = [-1, 1].flatMap((side) => [-0.9, -0.3, 0.3, 0.9].flatMap((along) => [[along, side], [side, along]]));
    const lampGeometry = keep(
      join([
        new THREE.CylinderGeometry(0.03, 0.045, 2.2, 10).translate(0, 1.1, 0),
        new THREE.CylinderGeometry(0.075, 0.1, 0.24, 12).translate(0, 0.12, 0),
        new THREE.CylinderGeometry(0.07, 0.04, 0.08, 12).translate(0, 2.22, 0),
        new THREE.ConeGeometry(0.15, 0.11, 12).translate(0, 2.58, 0),
      ]),
    );
    const glowMaterial = paint(new THREE.MeshStandardMaterial({ color: "#fff3dd", emissive: "#ffc985", emissiveIntensity: 0.2, roughness: 0.3 }));
    const lamps = new THREE.InstancedMesh(lampGeometry, darkMaterial, lampSpots.length);
    const globes = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.125, 14, 10).translate(0, 2.4, 0)), glowMaterial, lampSpots.length);
    lamps.castShadow = true;
    lamps.frustumCulled = globes.frustumCulled = false;
    scene.add(lamps, globes);
    const treeLooks = treeSpots.map(() => ({
      size: rand(0.85, 1.25),
      turn: rand(0, 6),
      color: new THREE.Color(pick(["#7f9a55", "#8da45c", "#6d8a50", "#c79a45", "#a8a254", "#768f52"])),
    }));
    const litterLooks = treeSpots.map(() => new THREE.Color(pick(["#c98f3a", "#b5702e", "#a8904a", "#c7a552"])));
    const plantTrees = (size: number) => {
      furnish(size);
      treeSpots.forEach(([slide, out, side], index) => {
        const { size: grow, turn, color } = treeLooks[index];
        const far = Math.sign(out) * (size / 2 + Math.abs(out));
        const front = SIDES.find((place) => (side ? place.x : place.z) === Math.sign(out))!;
        const inside = (side === 1 && Math.abs(slide) > size / 2 + 9) || (Math.abs(out) < 13 && Math.abs(slide - front.cafe) < 5.4);
        const x = side ? far : slide;
        const z = side ? slide : far;
        dummy.position.set(x, 0, z);
        dummy.rotation.set(0, turn, 0);
        dummy.scale.setScalar(inside ? 0 : grow);
        dummy.updateMatrix();
        trunks.setMatrixAt(index, dummy.matrix);
        crowns.setMatrixAt(index, dummy.matrix);
        crowns.setColorAt(index, color);
        litter.setMatrixAt(index, dummy.matrix);
        litter.setColorAt(index, litterLooks[index]);
      });
      lampSpots.forEach(([x, z], index) => {
        const edge = size / 2 + 9.6;
        const front = SIDES.find((place) => (Math.abs(x) === 1 ? place.x === x : place.z === z))!;
        const blocked = Math.abs((Math.abs(x) === 1 ? z : x) * edge - front.cafe) < 4.2;
        dummy.position.set(x * edge, 0, z * edge);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(blocked ? 0 : 1);
        dummy.updateMatrix();
        lamps.setMatrixAt(index, dummy.matrix);
        globes.setMatrixAt(index, dummy.matrix);
      });
      lamps.instanceMatrix.needsUpdate = globes.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = litter.instanceMatrix.needsUpdate = trunks.instanceMatrix.needsUpdate = true;
    };
    scene.add(crowns, trunks);

    const canopyMaterial = paint(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }));
    const metal = paint(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.2 }));
    const contact = paint(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: `varying vec2 vUv; void main() { vUv = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec2 vUv; void main() { float d = 1.0 - smoothstep(0.0, 0.5, length(vUv)); gl_FragColor = vec4(0.12, 0.1, 0.09, d * d * 0.5); }`,
      }),
    );
    const crowdMesh = (geometry: THREE.BufferGeometry, material: THREE.Material, count = CAPACITY) => {
      const mesh = new THREE.InstancedMesh(keep(geometry), material, count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    };
    type Crew = { mesh: THREE.InstancedMesh; pose: THREE.InstancedBufferAttribute; tints: THREE.InstancedBufferAttribute[]; filled: number };
    const peopleMaterial = paint(new THREE.MeshStandardMaterial({ roughness: 0.82, envMapIntensity: 0.75 }));
    peopleMaterial.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>${RIG}
          attribute vec3 aCoat; attribute vec3 aLegs; attribute vec3 aSkin; attribute vec3 aHair; attribute vec3 aAccent;
          varying vec3 vTint; varying vec3 vRest; varying float vCloth;`)
        .replace("#include <beginnormal_vertex>", `vec3 posed; vec3 facing; pose(position, normal, posed, facing); vec3 objectNormal = normalize(facing);
          float region = floor(aLook.x + 0.5); float shade = aLook.y;
          vTint = region < 0.5 ? aCoat : region < 1.5 ? aLegs : region < 2.5 ? aSkin : region < 3.5 ? aHair : region < 4.5 ? aAccent : region < 5.5 ? vec3(0.016, 0.013, 0.012) : vec3(0.72, 0.69, 0.64);
          vTint *= region > 1.5 && region < 2.5 ? pow(vec3(shade), vec3(0.75, 1.15, 1.3)) : vec3(shade);
          vCloth = region < 1.5 || (region > 3.5 && region < 4.5) ? 1.0 : 0.0; vRest = position;`)
        .replace("#include <begin_vertex>", "vec3 transformed = posed;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>
          varying vec3 vTint; varying vec3 vRest; varying float vCloth;
          float fleck(vec3 p) { p = fract(p * vec3(12.9898, 78.233, 37.719)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }`)
        .replace("#include <color_fragment>", `diffuseColor.rgb *= vTint * (1.0 + vCloth * (fleck(floor(vRest * 420.0)) - 0.5) * 0.16);`);
    };
    const peopleDepth = paint(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
    peopleDepth.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>${RIG}`)
        .replace("#include <begin_vertex>", "vec3 transformed; vec3 unused; pose(position, normal, transformed, unused);");
    };
    let crews: { near: Crew; far: Crew }[] = [];
    let disposed = false;
    const enlist = (source: THREE.SkinnedMesh, count: number): Crew => {
      const geometry = keep(personGeometry(source));
      const extra = (name: string, itemSize: number) => {
        const attribute = new THREE.InstancedBufferAttribute(new Float32Array(count * itemSize), itemSize);
        attribute.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute(name, attribute);
        return attribute;
      };
      const pose = extra("aPose", 4);
      const tints = ["aCoat", "aLegs", "aSkin", "aHair", "aAccent"].map((name) => extra(name, 3));
      const mesh = new THREE.InstancedMesh(geometry, peopleMaterial, count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.customDepthMaterial = peopleDepth;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      return { mesh, pose, tints, filled: 0 };
    };
    const reveal = () => {
      canvas.style.opacity = "1";
    };
    const birds = Array.from({ length: thumbnail ? 14 : PIGEONS }, (_, index) => {
      const [cx, cz] = [[2.5, 6.5], [-2.5, 3.5], [5.5, 1.5], [0.5, -1.5]][index % 4];
      const away = rand(0, Math.PI * 2);
      return { x: cx + rand(-1.3, 1.3), z: cz + rand(-1.1, 1.1), heading: rand(0, 6), next: rand(0, 3), hop: 0, peck: rand(0, 6), flight: 0, delay: rand(0, 0.7), speed: rand(0.38, 0.55), dx: Math.cos(away), dz: Math.sin(away) };
    });
    let flock: { bodies: THREE.InstancedMesh; wings: THREE.InstancedMesh } | null = null;
    const fly = (dt: number) => {
      if (!flock) return;
      const { bodies, wings } = flock;
      birds.forEach((bird, index) => {
        if (still) bird.flight = raindrops ? 1 : 0;
        else if (raindrops && since > bird.delay) bird.flight = Math.min(1, bird.flight + dt * bird.speed);
        else if (!raindrops && since > 3 + bird.delay * 3) bird.flight = Math.max(0, bird.flight - dt * bird.speed);
        if (bird.flight === 0 && !still) {
          bird.next -= dt;
          if (bird.next < 0) {
            bird.next = rand(0.8, 3.4);
            bird.hop = Math.random() < 0.55 ? rand(0.4, 1) : 0;
            bird.heading += rand(-1.3, 1.3);
          }
          bird.hop = Math.max(0, bird.hop - dt);
          const pace = bird.hop > 0 ? 0.28 * dt : 0;
          bird.x += Math.sin(bird.heading) * pace;
          bird.z += Math.cos(bird.heading) * pace;
        }
        const f = bird.flight;
        const flying = f > 0;
        const go = f * f * (2.2 - 1.2 * f);
        const nod = flying ? -0.35 : bird.hop > 0 ? Math.sin(time * 16 + index) * 0.06 : Math.max(0, Math.sin(time * 2.4 + bird.peck)) ** 6 * 0.75;
        dummy.position.set(bird.x + bird.dx * go * 26, Math.sin(Math.min(1, f * 1.6) * Math.PI * 0.5) * 9 * f, bird.z + bird.dz * go * 26);
        dummy.rotation.set(nod, flying ? Math.atan2(bird.dx, bird.dz) : bird.heading, 0, "YXZ");
        dummy.scale.setScalar(f === 1 ? 0 : 1.5);
        dummy.updateMatrix();
        bodies.setMatrixAt(index, dummy.matrix);
        const beat = flying ? Math.sin(time * 34 + index) * 0.95 + 0.2 : 0;
        for (const side of [1, -1]) {
          local.compose(place.set(0.021 * side, flying ? 0.082 : 0.075, 0), twist.setFromEuler(euler.set(flying ? 0 : -0.12, 0, flying ? beat * side : -1.35 * side)), grow.set(side * (flying ? 1 : 0.42), 1, flying ? 1 : 1.35));
          local.premultiply(dummy.matrix);
          wings.setMatrixAt(index * 2 + (side > 0 ? 0 : 1), local);
        }
      });
      dummy.rotation.order = "XYZ";
      bodies.instanceMatrix.needsUpdate = wings.instanceMatrix.needsUpdate = true;
    };

    const scenery: THREE.InstancedMesh[] = [];
    new GLTFLoader().load(PLAZA, ({ scene: file }) => {
      if (disposed) return;
      const parts = (name: string) => {
        const found: THREE.Mesh[] = [];
        file.getObjectByName(name)?.traverse((node) => {
          if ((node as THREE.Mesh).isMesh) found.push(node as THREE.Mesh);
        });
        found.forEach((mesh) => keep(mesh.geometry));
        return found;
      };
      const finish = (mesh: THREE.Mesh, cloth: THREE.Material) => {
        const kind = (mesh.material as THREE.Material).name;
        return kind === "glass" ? glass : kind === "glow" ? glowMaterial : kind === "cloth" ? cloth : solid;
      };
      const signShape = keep(new THREE.PlaneGeometry(4.6, 0.575));
      SIDES.forEach((side) => {
        const group = new THREE.Group();
        const cloth = paint(new THREE.MeshStandardMaterial({ color: side.cloth, vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
        parts(side.model).forEach((source) => {
          const mesh = new THREE.Mesh(source.geometry, finish(source, cloth));
          mesh.castShadow = mesh.receiveShadow = true;
          group.add(mesh);
        });
        const letters = signTexture(side.name, side.ink);
        textures.push(letters);
        const sign = new THREE.Mesh(signShape, paint(new THREE.MeshStandardMaterial({ map: letters, transparent: true, roughness: 0.4, emissive: side.ink, emissiveMap: letters, emissiveIntensity: 0.25 })));
        sign.position.set(0, 2.36, 1.275);
        group.add(sign);
        group.rotation.y = side.turn;
        cafes.push(group);
        scene.add(group);
      });
      const cartCloth = paint(new THREE.MeshStandardMaterial({ color: "#a33a30", vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
      for (const [name, spots] of Object.entries(besides)) {
        parts(name).forEach((source) => {
          const mesh = new THREE.InstancedMesh(source.geometry, finish(source, cartCloth), spots.length * SIDES.length);
          mesh.castShadow = mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          furniture.push({ name, mesh });
          scenery.push(mesh);
        });
      }
      const [bodies, wings] = ["pigeon", "wing"].map((name) => {
        const mesh = new THREE.InstancedMesh(parts(name)[0].geometry, solid, birds.length * (name === "wing" ? 2 : 1));
        mesh.castShadow = true;
        mesh.frustumCulled = false;
        scenery.push(mesh);
        return mesh;
      });
      flock = { bodies, wings };
      scene.add(...scenery);
      furnish(size);
      fly(0);
    });
    new GLTFLoader().load(
      PEOPLE,
      ({ scene: file }) => {
        if (disposed) return;
        const find = (name: string) => {
          let found: THREE.SkinnedMesh | undefined;
          file.traverse((node) => {
            if ((node as THREE.SkinnedMesh).isSkinnedMesh && (node.name === name || node.parent?.name === name)) found = node as THREE.SkinnedMesh;
          });
          return found!;
        };
        crews = LOOKS.map((name) => ({ near: enlist(find(name), 220), far: enlist(find(`${name}_far`), CAPACITY) }));
        reveal();
      },
      undefined,
      reveal,
    );

    const canopies = crowdMesh(canopyGeometry(), canopyMaterial);
    const sticks = crowdMesh(handleGeometry(), metal);
    const contacts = crowdMesh(new THREE.PlaneGeometry(0.62, 0.62).rotateX(-Math.PI / 2).translate(0, 0.012, 0), contact);
    contacts.castShadow = false;
    sticks.castShadow = false;
    canopies.receiveShadow = true;
    const crowdMeshes = [canopies, sticks, contacts];

    const rainCount = thumbnail ? 900 : 3200;
    const drops = new Float32Array(rainCount * 6);
    const ends = new Float32Array(rainCount * 2);
    for (let i = 0; i < rainCount; i++) {
      const x = rand(-26, 26);
      const y = rand(0, 18);
      const z = rand(-26, 26);
      drops.set([x, y, z, x, y, z], i * 6);
      ends[i * 2 + 1] = 1;
    }
    const rainGeometry = keep(new THREE.BufferGeometry());
    rainGeometry.setAttribute("position", new THREE.BufferAttribute(drops, 3));
    rainGeometry.setAttribute("end", new THREE.BufferAttribute(ends, 1));
    const rainUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 } };
    const rain = new THREE.LineSegments(
      rainGeometry,
      paint(
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: rainUniforms,
          vertexShader: `attribute float end; uniform float uTime; varying float vEnd;
            void main() { vec3 p = position; p.y = mod(p.y - uTime * 21.0, 18.0) + end * (0.45 + fract(position.x * 7.3) * 0.7); p.x += end * 0.07; vEnd = end; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
          fragmentShader: `uniform float uOpacity; varying float vEnd; void main() { gl_FragColor = vec4(0.5, 0.57, 0.64, uOpacity * (1.0 - vEnd * 0.8)); }`,
        }),
      ),
    );
    rain.frustumCulled = false;
    scene.add(rain);

    const tilt = { yaw: 0, pitch: 0, dragging: false, x: 0, y: 0 };
    let nearby = 0;
    let code = encode(DEFAULT_LINK)!;
    let size = code.size;
    let raindrops = false;
    let since = 0;
    let rise = 0;
    let wet = 0;
    let time = 0;
    let gatherLeft = 0;
    let announced = false;
    let width = 1;
    let height = 1;
    let walkers: Walker[] = [];

    const insideGarden = (x: number, z: number) =>
      gardens.some(({ sx, sz }) => Math.abs(x - sx * (code.size / 2 - 3.5)) < GARDEN && Math.abs(z - sz * (code.size / 2 - 3.5)) < GARDEN);
    const wander = (walker: Walker) => {
      const half = code.size / 2 + 2.5;
      do {
        walker.tx = rand(-half, half);
        walker.tz = rand(-half, half);
      } while (insideGarden(walker.tx, walker.tz));
    };
    const rimSpot = () => {
      const out = code.size / 2 + 12;
      const angle = rand(0, Math.PI * 2);
      return { x: Math.cos(angle) * out * 1.2, z: Math.sin(angle) * out * 1.2 };
    };
    const lap = (walker: Walker) => {
      const edge = code.size / 2 + walker.lane;
      const corners = [
        [-edge, -edge],
        [edge, -edge],
        [edge, edge],
        [-edge, edge],
      ];
      return corners[walker.way % 4];
    };
    const createWalker = (lane = 0): Walker => {
      const look = Math.random() < 0.05 ? CHILD : Math.floor(rand(0, CHILD));
      const tone = Math.floor(rand(0, SKINS.length));
      const hair = look === 4 ? "#9a9892" : tone === 2 || tone === 3 ? pick(HAIRS.slice(0, 2)) : pick(HAIRS);
      return {
      x: 0,
      z: 0,
      tx: 0,
      tz: 0,
      heading: rand(-Math.PI, Math.PI),
      pace: rand(0.65, 1.15),
      stride: rand(0, 6),
      moving: 1,
      open: 0,
      openSpeed: 0,
      delay: rand(0.1, 2),
      settle: 0,
      height: rand(HEIGHTS[look][0], HEIGHTS[look][1]),
      lift: rand(-0.02, 0.02),
      scale: 1,
      leaving: false,
      lane,
      way: Math.floor(rand(0, 4)),
      look,
      accent: new THREE.Color(pick(SCARVES)),
      coat: new THREE.Color(pick(look === CHILD ? RAINCOATS : COATS)).offsetHSL(0, rand(-0.04, 0), rand(-0.02, 0.03)),
      legs: new THREE.Color(pick(TROUSERS)),
      skin: new THREE.Color(SKINS[tone]),
      hair: new THREE.Color(hair),
      canopy: new THREE.Color(pick(CANOPIES)),
      };
    };
    const recolor = () => {
      walkers.forEach((walker, i) => canopies.setColorAt(i, walker.canopy));
      crowdMeshes.forEach((mesh) => {
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      });
    };
    const gather = () => {
      const crowd = walkers.filter((walker) => !walker.lane && !walker.leaving);
      assign(crowd, code.cells);
      gatherLeft = GATHER;
      announced = false;
      if (still) {
        gatherLeft = 0;
        crowd.forEach((walker) => Object.assign(walker, { x: walker.tx, z: walker.tz }));
      }
    };
    const populate = (instant: boolean) => {
      const crowd = walkers.filter((walker) => !walker.lane && !walker.leaving);
      crowd
        .sort(() => Math.random() - 0.5)
        .slice(code.cells.length)
        .forEach((walker) => {
          const rim = rimSpot();
          Object.assign(walker, { leaving: true, tx: rim.x, tz: rim.z });
        });
      for (let i = crowd.length; i < code.cells.length && walkers.length < CAPACITY; i++) {
        const walker = createWalker();
        if (instant) {
          wander(walker);
          walker.x = walker.tx;
          walker.z = walker.tz;
        } else {
          Object.assign(walker, rimSpot());
          walker.open = raindrops ? 1 : 0;
        }
        wander(walker);
        walkers.push(walker);
      }
      recolor();
    };

    for (let i = 0; i < PASSERSBY; i++) {
      const walker = createWalker(rand(5.6, 9));
      const [ax, az] = lap(walker);
      walker.way++;
      const [bx, bz] = lap(walker);
      const along = Math.random();
      walker.x = lerp(ax, bx, along);
      walker.z = lerp(az, bz, along);
      walkers.push(walker);
    }
    populate(true);
    const red = walkers.find((walker) => !walker.lane);
    if (red) {
      red.canopy.set("#a3101a");
      red.coat.set("#d8cdb9");
    }
    recolor();
    plantTrees(size);

    const buckets = new Map<number, number[]>();
    const bucketOf = (x: number, z: number) => Math.floor(x + 100) * 1000 + Math.floor(z + 100);

    const walk = (dt: number) => {
      buckets.clear();
      walkers.forEach((walker, index) => {
        const key = bucketOf(walker.x, walker.z);
        const bucket = buckets.get(key);
        if (bucket) bucket.push(index);
        else buckets.set(key, [index]);
      });

      walkers.forEach((walker, index) => {
        if (walker.lane) {
          const [x, z] = lap(walker);
          walker.tx = x;
          walker.tz = z;
        }
        const gathering = raindrops && !walker.lane && !walker.leaving;
        let gx = walker.tx;
        let gz = walker.tz;
        for (const { sx, sz } of gardens) {
          const cx = sx * (code.size / 2 - 3.5);
          const cz = sz * (code.size / 2 - 3.5);
          if (!crosses(walker.x, walker.z, walker.tx, walker.tz, cx, cz, GARDEN)) continue;
          let best = Infinity;
          for (const ox of [-1, 1]) {
            for (const oz of [-1, 1]) {
              const x = cx + ox * (GARDEN + 0.15);
              const z = cz + oz * (GARDEN + 0.15);
              if (crosses(walker.x, walker.z, x, z, cx, cz, GARDEN - 0.02)) continue;
              const near = Math.hypot(x - walker.x, z - walker.z);
              const blocked = crosses(x, z, walker.tx, walker.tz, cx, cz, GARDEN - 0.02);
              const total = near + Math.hypot(walker.tx - x, walker.tz - z) + (blocked ? 12 : 0);
              if (near > 0.12 && total < best) {
                best = total;
                gx = x;
                gz = z;
              }
            }
          }
        }

        const dx = gx - walker.x;
        const dz = gz - walker.z;
        const distance = Math.hypot(dx, dz);
        const total = distance + Math.hypot(walker.tx - gx, walker.tz - gz);
        let speed = walker.pace * (walker.lane && raindrops ? 1.5 : 1);
        if (gathering || walker.leaving) speed = Math.max(1.5, total / Math.max(0.35, gatherLeft - (index % 10) * 0.08));
        const step = Math.min(distance, speed * dt);

        if (total < 0.03 && gathering) {
          walker.x = walker.tx;
          walker.z = walker.tz;
          walker.moving = damp(walker.moving, 0, 10, dt);
          walker.settle = damp(walker.settle, 1, 7, dt);
        } else {
          let px = 0;
          let pz = 0;
          if (!gathering && !walker.leaving) {
            for (let ox = -1; ox <= 1; ox++) {
              for (let oz = -1; oz <= 1; oz++) {
                const bucket = buckets.get(bucketOf(walker.x + ox, walker.z + oz));
                if (!bucket) continue;
                for (const other of bucket) {
                  if (other === index) continue;
                  const ax = walker.x - walkers[other].x;
                  const az = walker.z - walkers[other].z;
                  const gap = Math.hypot(ax, az);
                  if (gap > 0.7 || gap < 1e-4) continue;
                  px += (ax / gap) * (0.7 - gap);
                  pz += (az / gap) * (0.7 - gap);
                }
              }
            }
          }
          const nx = walker.x + (dx / (distance || 1)) * step + px * dt * 2.2;
          const nz = walker.z + (dz / (distance || 1)) * step + pz * dt * 2.2;
          if (gathering || !insideGarden(nx, nz) || insideGarden(walker.x, walker.z)) {
            walker.x = nx;
            walker.z = nz;
          } else {
            walker.x += (dx / (distance || 1)) * step;
            walker.z += (dz / (distance || 1)) * step;
          }
          const facing = Math.atan2(dx, dz);
          const turn = Math.atan2(Math.sin(facing - walker.heading), Math.cos(facing - walker.heading));
          if (distance > 0.05) walker.heading += turn * (1 - Math.exp(-7 * dt));
          walker.stride += Math.min(speed, 2.6) * dt * (7 / walker.height);
          walker.moving = damp(walker.moving, clamp(speed, 0.7, 1.5), 8, dt);
          walker.settle = damp(walker.settle, 0, 7, dt);
          if (total < 0.4 && !gathering) {
            if (walker.lane) walker.way++;
            else if (!walker.leaving) wander(walker);
          }
        }
        if (walker.leaving && total < 1.5) walker.scale = Math.max(0, walker.scale - dt * 3);

        const opening = raindrops && since > walker.delay;
        const closing = !raindrops && since > walker.delay * 0.6;
        if (opening) walker.open = Math.min(1, walker.open + dt * 1.7);
        else if (closing) walker.open = Math.max(0, walker.open - dt * 1.5);
      });
      const before = walkers.length;
      walkers = walkers.filter((walker) => walker.scale > 0);
      if (walkers.length !== before) recolor();
    };

    const base = new THREE.Matrix4();
    const local = new THREE.Matrix4();
    const held = new THREE.Matrix4();
    const place = new THREE.Vector3();
    const twist = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const grow = new THREE.Vector3();
    const put = (mesh: THREE.InstancedMesh, index: number, parent: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1) => {
      local.compose(place.set(x, y, z), twist.setFromEuler(euler.set(rx, ry, rz)), grow.set(sx, sy, sx));
      local.premultiply(parent);
      mesh.setMatrixAt(index, local);
    };

    const pose = () => {
      const hidden = raindrops && rise === 1 && Math.abs(tilt.pitch) < 0.02;
      crews.forEach(({ near, far }) => (near.filled = far.filled = 0));
      walkers.forEach((walker, i) => {
        const { heading, settle, moving, stride, open, height: tall } = walker;
        const pace = Math.min(1.25, moving);
        const swing = Math.sin(stride);
        const breath = time * 1.3 + i * 1.7;
        const bob = (Math.abs(Math.cos(stride)) - 1) * 0.016 * pace;
        const cos = Math.cos(heading);
        const sin = Math.sin(heading);
        const ox = HOLD.x * tall * settle;
        const oz = HOLD.z * tall * settle;
        base.compose(
          place.set(walker.x - (ox * cos + oz * sin), bob, walker.z - (oz * cos - ox * sin)),
          twist.setFromEuler(euler.set(0.03 * pace, heading, 0, "YXZ")),
          grow.setScalar(tall * walker.scale),
        );
        euler.order = "XYZ";
        const raise = smooth(0, 0.6, open);
        const spread = open <= 0.45 ? 0 : backOut((open - 0.45) / 0.55);

        const crew = crews[walker.look];
        if (crew && !hidden) {
          const close = !thumbnail && place.set(walker.x, 0.6, walker.z).distanceToSquared(camera.position) < nearby * nearby;
          const team = close && crew.near.filled < 220 ? crew.near : crew.far;
          const seat = team.filled++;
          team.mesh.setMatrixAt(seat, base);
          team.pose.setXYZW(seat, stride, pace, raise, breath);
          [walker.coat, walker.legs, walker.skin, walker.hair, walker.accent].forEach((color, slot) => team.tints[slot].setXYZ(seat, color.r, color.g, color.b));
        }
        put(contacts, i, base, 0, -bob / tall, 0);

        const grip = holding(swing, pace, raise, breath);
        held.compose(place.set(grip.x, grip.y, grip.z), twist.setFromEuler(euler.set(grip.tilt + Math.PI / 2, 0, 0)), grow.set(1, 1, 1));
        held.premultiply(base);
        const wide = lerp(0.075, 1 / tall, spread);
        put(canopies, i, held, 0, 0.5 + walker.lift, 0, 0, -heading * raise, 0, wide, lerp(1.65, 1, clamp(spread, 0, 1)));
        put(sticks, i, held, 0, 0, 0, 0, -0.5);
      });
      crews.forEach((crew) =>
        [crew.near, crew.far].forEach(({ mesh, pose: poses, tints, filled }) => {
          mesh.count = filled;
          mesh.visible = filled > 0;
          [mesh.instanceMatrix, poses, ...tints].forEach((attribute) => {
            attribute.clearUpdateRanges();
            attribute.addUpdateRange(0, filled * attribute.itemSize);
            attribute.needsUpdate = filled > 0;
          });
        }),
      );
      crowdMeshes.forEach((mesh) => {
        mesh.count = walkers.length;
        mesh.instanceMatrix.needsUpdate = true;
      });
    };

    const target = new THREE.Vector3();
    const frameCamera = () => {
      const k = smoother(rise);
      const aspect = width / height;
      const dip = thumbnail ? 0 : smooth(0.05, 0.9, wet);
      const drift = still ? 0 : (1 - k) * Math.sin(time * 0.12) * 0.09;
      const pitch = clamp(lerp(0.3 - 0.13 * dip, Math.PI / 2, k) - (rise > 0.5 ? Math.abs(tilt.pitch) : tilt.pitch), 0.2, Math.PI / 2);
      const yaw = lerp(0.62, 0, k) + drift + tilt.yaw;
      const top = thumbnail ? 4 : 30;
      const bottom = thumbnail ? 4 : 112;
      const room = Math.max(120, height - top - bottom);
      const full = Math.max(((size + 4) * height) / room, (size + 5) / aspect);
      const extent = Math.exp(lerp(Math.log(thumbnail ? 7.5 : aspect < 1 ? 11 : 8.6), Math.log(full), k));
      const fov = lerp(30, 9, k);
      nearby = k < 0.5 ? extent * 1.75 : 0;
      const distance = extent / 2 / Math.tan((fov * Math.PI) / 360);
      const nudge = ((bottom - top) / 2 / height) * full * k;
      target.set(lerp(1.5, 0, k), lerp(0.6 + 0.35 * dip, 0, k), lerp(3, 0, k) + nudge);
      const sp = Math.sin(pitch);
      const cp = Math.cos(pitch);
      const sy = Math.sin(yaw);
      const cy = Math.cos(yaw);
      camera.fov = fov;
      camera.aspect = aspect;
      camera.near = Math.max(0.5, distance - 90);
      camera.far = distance + 260;
      camera.position.set(target.x + cp * sy * distance, target.y + sp * distance, target.z + cp * cy * distance);
      camera.up.set(-sp * sy, cp, -sp * cy);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      fog.near = distance + 12;
      fog.far = distance + 74;
      rainUniforms.uOpacity.value = wet * lerp(0.75, 0.14, k);
      groundUniforms.uWet.value = wet;
    };

    const update = (dt: number) => {
      time += dt;
      since += dt;
      gatherLeft = Math.max(0, gatherLeft - dt);
      wet = damp(wet, raindrops ? 1 : 0, 1.4, dt);
      const climbing = raindrops ? since > 2.6 : true;
      if (climbing) rise = clamp(rise + ((raindrops ? 1 : -1.25) * dt) / RISE, 0, 1);
      if (still) rise = wet = raindrops ? 1 : 0;
      if (Math.abs(size - code.size) > 0.001) {
        size = still ? code.size : damp(size, code.size, 3, dt);
        if (Math.abs(size - code.size) < 0.01) size = code.size;
        plantTrees(size);
      }
      gardens.forEach(({ group, sx, sz }) => group.position.set(sx * (size / 2 - 3.5), 0, sz * (size / 2 - 3.5)));
      if (!still || raindrops) walk(dt);
      if (still) walkers.forEach((walker) => (walker.open = raindrops ? 1 : 0));
      if (!tilt.dragging) {
        tilt.yaw = damp(tilt.yaw, 0, 3.2, dt);
        tilt.pitch = damp(tilt.pitch, 0, 3.2, dt);
      }

      air.lerpColors(dryAir, wetAir, wet);
      fog.color.copy(air);
      groundMaterial.color.lerpColors(dryStone, wetStone, wet);
      sun.color.lerpColors(drySun, wetSun, wet);
      sun.intensity = lerp(3.4, 1.1, wet);
      sky.intensity = lerp(0.75, 1.5, wet);
      scene.environmentIntensity = lerp(0.6, 0.95, wet);
      sun.shadow.intensity = lerp(0.92, 0.5, wet);
      sun.position.set(lerp(-30, -1.2, wet), lerp(21, 42, wet), lerp(8, 1.2, wet));
      canopyMaterial.roughness = lerp(0.55, 0.3, wet);
      glowMaterial.emissiveIntensity = lerp(0.15, 1.6, wet);
      rainUniforms.uTime.value = groundUniforms.uTime.value = time;

      pose();
      fly(dt);
      glass.emissiveIntensity = lerp(0.3, 1.15, wet);
      frameCamera();

      if (!announced && raindrops && rise === 1 && gatherLeft === 0) {
        announced = true;
        if (!thumbnail) setFormed(true);
      }
      if (thumbnail && since > (raindrops ? 11 : 3.5)) setRain(!raindrops);
    };

    const setRain = (on: boolean) => {
      if (on === raindrops) return;
      raindrops = on;
      since = 0;
      if (on) gather();
      else {
        walkers.forEach((walker) => {
          if (!walker.lane && !walker.leaving) wander(walker);
        });
      }
    };
    apiRef.current = {
      setRain,
      setCode: (next) => {
        code = next;
        gatherLeft = GATHER;
        populate(false);
        if (raindrops) gather();
        else walkers.forEach((walker) => !walker.lane && !walker.leaving && wander(walker));
      },
    };

    const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    const render = () => {
      if (wet > 0.02 && (rise < 0.9 || Math.abs(tilt.pitch) > 0.05)) {
        mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);
        mirrorCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
        mirrorCamera.position.set(camera.position.x, -camera.position.y, camera.position.z);
        mirrorCamera.up.set(camera.up.x, -camera.up.y, camera.up.z);
        mirrorCamera.lookAt(target.x, -target.y, target.z);
        mirrorCamera.updateMatrixWorld();
        groundUniforms.uMirrorMatrix.value.copy(bias).multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse);
        ground.visible = rain.visible = contacts.visible = false;
        renderer.setRenderTarget(mirror);
        renderer.render(scene, mirrorCamera);
        renderer.setRenderTarget(null);
        renderer.shadowMap.autoUpdate = false;
        ground.visible = rain.visible = contacts.visible = true;
      }
      renderer.render(scene, camera);
      renderer.shadowMap.autoUpdate = true;
    };

    const resize = () => {
      width = Math.max(1, stage.clientWidth);
      height = Math.max(1, stage.clientHeight);
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
      mirror.setSize(Math.ceil(width * pixelRatio * 0.5), Math.ceil(height * pixelRatio * 0.5));
      frameCamera();
      render();
    };

    let frame = 0;
    let last = 0;
    let running = false;
    let visible = false;
    const tick = (now: number) => {
      const elapsed = now - last;
      const dt = Math.min(0.04, elapsed / 1000);
      last = now;
      update(dt);
      render();
      slowFrames = elapsed > 24 && elapsed < 200 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5);
      if (slowFrames > 40 && pixelRatio > 1) {
        slowFrames = 0;
        pixelRatio = Math.max(1, pixelRatio * 0.8);
        resize();
      }
      frame = requestAnimationFrame(tick);
    };
    const start = () => {
      if (running || !visible || document.hidden) return;
      running = true;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(frame);
    };

    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      Object.assign(tilt, { dragging: true, x: event.clientX, y: event.clientY });
    };
    const onMove = (event: PointerEvent) => {
      if (!tilt.dragging) return;
      tilt.yaw = clamp(tilt.yaw - (event.clientX - tilt.x) * 0.006, -Math.PI, Math.PI);
      tilt.pitch = clamp(tilt.pitch + (event.clientY - tilt.y) * -0.005, -1.2, rise > 0.5 ? 1.2 : 0.15);
      tilt.x = event.clientX;
      tilt.y = event.clientY;
    };
    const onUp = () => {
      tilt.dragging = false;
    };

    update(0.016);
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
      disposed = true;
      apiRef.current = null;
      resizeObserver.disconnect();
      visibility.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      [...crowdMeshes, ...scenery, litter, bushes, ...crews.flatMap(({ near, far }) => [near.mesh, far.mesh]), crowns, trunks, lamps, globes].forEach((mesh) => mesh.dispose());
      sun.dispose();
      mirror.dispose();
      environment.dispose();
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      textures.forEach((texture) => texture.dispose());
      renderer.dispose();
    };
  }, [thumbnail]);

  const sentLink = useRef(DEFAULT_LINK);
  const applyLink = (value: string) => {
    const next = normalizeLink(value);
    if (next === sentLink.current) return;
    const code = encode(next);
    if (!code) return;
    sentLink.current = next;
    setFormed(false);
    apiRef.current?.setCode(code);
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

  const toggleRain = (on: boolean) => {
    applyLink(link);
    setFormed(false);
    setRaining(on);
    apiRef.current?.setRain(on);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (tooLong) return;
    if (raining) applyLink(link);
    else toggleRain(true);
  };

  return (
    <div
      ref={stageRef}
      className={thumbnail ? "" : "craft-fill not-prose"}
      style={{
        position: "relative",
        width: "100%",
        overflow: "hidden",
        background: "#ece2d3",
        ...(thumbnail
          ? { maxWidth: "28rem", marginInline: "auto", aspectRatio: "16 / 9", pointerEvents: "none", borderRadius: 12 }
          : { minHeight: "34rem" }),
      }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={raining ? "A crowd under umbrellas, seen from above as a QR code" : "A crowd walking across a sunny plaza"}
        className={thumbnail ? "" : "cursor-grab active:cursor-grabbing"}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", touchAction: "none", opacity: 0, transition: "opacity 500ms ease-out" }}
      />
      {!thumbnail && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 px-4 pb-5 text-[#23262e]">
          <div aria-live="polite" className="flex h-7 items-center text-[13px] font-medium">
            {tooLong || formed ? (
              <p className="rounded-full bg-white px-3 py-1 leading-5 shadow-[0_0_0_1px_rgb(35_38_46/0.08)]">
                {tooLong ? (
                  "That link is too long. Try a shorter one."
                ) : (
                  <>
                    <span className="pointer-coarse:hidden">Point your phone camera at the crowd</span>
                    <span className="hidden pointer-coarse:inline">Scan the crowd with another phone</span>
                  </>
                )}
              </p>
            ) : null}
          </div>
          <form
            onSubmit={submit}
            className="pointer-events-auto flex w-full max-w-sm items-center gap-1 rounded-full bg-white p-1 shadow-[0_0_0_1px_rgb(35_38_46/0.08),0_8px_24px_-8px_rgb(35_38_46/0.25)] has-[input:focus-visible]:shadow-[0_0_0_2px_#23262e,0_8px_24px_-8px_rgb(35_38_46/0.25)]"
          >
            <input
              value={link}
              onChange={(event) => setLink(event.target.value)}
              aria-label="Link to hide in the crowd"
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
              onClick={() => toggleRain(!raining)}
              className="h-10 shrink-0 rounded-full bg-[#23262e] px-4 text-sm font-medium text-white transition-transform duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#23262e] active:scale-[0.97] disabled:opacity-50"
            >
              {raining ? "Stop the rain" : "Make it rain"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function encodeLength(text: string) {
  return new TextEncoder().encode(normalizeLink(text)).length;
}
