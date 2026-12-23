"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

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
const DRIVE = 20;
const REACH = 1.7;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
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

type Spot = { x: number; z: number; angle: number; work: boolean };

function route(size: number) {
  const spots: Spot[] = [];
  const edge = size / 2 + 4.6;
  const passes = Math.ceil(size / 3);
  const first = size / 2 - 1.5;
  const push = (x: number, z: number, work: boolean) => {
    const last = spots[spots.length - 1];
    const angle = last ? Math.atan2(-(z - last.z), x - last.x) : 0;
    if (!last || Math.hypot(x - last.x, z - last.z) > 0.01) spots.push({ x, z, angle, work });
  };
  for (let i = 0; i < 7; i++) push(-edge - 2.1 + i * 0.3, first, false);
  for (let pass = 0; pass < passes; pass++) {
    const way = pass % 2 ? -1 : 1;
    const z = first - pass * 3;
    const steps = Math.round((edge * 2) / 0.25);
    for (let i = 0; i <= steps; i++) push(way * (-edge + (i / steps) * edge * 2), z, true);
    if (pass === passes - 1) for (let i = 1; i <= 7; i++) push(way * (edge + i * 0.3), z, false);
    else for (let i = 1; i <= 18; i++) push(way * (edge + Math.sin((i / 18) * Math.PI) * 1.9), z - 1.5 + Math.cos((i / 18) * Math.PI) * 1.5, false);
  }
  return spots;
}

function wheatGeometry() {
  const positions: number[] = [];
  const colors: number[] = [];
  const root = new THREE.Color("#d2a653");
  const ear = new THREE.Color("#f6e0a6");
  const color = new THREE.Color();
  for (let i = 0; i < 6; i++) {
    const angle = i * 2.4;
    const away = 0.05 + 0.17 * Math.sqrt(i / 6);
    const x = Math.cos(angle) * away;
    const z = Math.sin(angle) * away;
    const tall = rand(0.42, 0.62);
    const lean = [rand(-0.1, 0.1), rand(-0.1, 0.1)];
    const turn = rand(0, Math.PI);
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const at = (across: number, up: number, tone: number) => {
      const bend = up * up;
      positions.push(x + across * c + lean[0] * bend, up * tall, z + across * s + lean[1] * bend);
      color.lerpColors(root, ear, tone);
      colors.push(color.r, color.g, color.b);
    };
    at(-0.016, 0, 0);
    at(0.016, 0, 0);
    at(0, 0.8, 0.7);
    for (const flip of [0, 1]) {
      const wide = flip ? 0.05 : -0.05;
      at(0, 0.62, 0.7);
      at(wide, 0.8, 1);
      at(0, 1.08, 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return geometry;
}

function treeGeometry() {
  const parts = [tinted(new THREE.CylinderGeometry(0.12, 0.2, 1.6, 7).translate(0, 0.8, 0), "#6d5138")];
  const blobs = [[0, 2.5, 0, 1.15], [0.75, 2.1, 0.25, 0.8], [-0.7, 2.15, -0.2, 0.85], [0.1, 2.05, 0.75, 0.75], [-0.1, 2.2, -0.75, 0.75], [0.2, 3.2, 0.1, 0.7]];
  blobs.forEach(([x, y, z, r], i) => {
    const blob = new THREE.IcosahedronGeometry(r, 2);
    const position = blob.getAttribute("position");
    for (let v = 0; v < position.count; v++) {
      const px = position.getX(v);
      const py = position.getY(v);
      const pz = position.getZ(v);
      const lump = 1 + Math.sin(px * 7 + i) * Math.cos(pz * 6 + i) * 0.08 + Math.sin(py * 9) * 0.04;
      position.setXYZ(v, px * lump + x, py * lump * 0.92 + y, pz * lump + z);
    }
    blob.computeVertexNormals();
    parts.push(tinted(blob, ["#ffffff", "#f0f4e4", "#e4ecd8"][i % 3]));
  });
  return join(parts);
}

function wheel(radius: number, wide: number) {
  const parts = [
    tinted(new THREE.CylinderGeometry(radius, radius, wide, 24).rotateX(Math.PI / 2), "#1c1d1f"),
    tinted(new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, wide + 0.03, 18).rotateX(Math.PI / 2), "#e9c33f"),
    tinted(new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, wide + 0.07, 10).rotateX(Math.PI / 2), "#b8942a"),
  ];
  for (let i = 0; i < 18; i++) {
    const lug = new THREE.BoxGeometry(radius * 0.12, radius * 0.1, wide * 1.02).translate(0, radius, 0).rotateZ((i / 18) * Math.PI * 2);
    parts.push(tinted(lug, "#141516"));
  }
  return join(parts);
}

function tractorGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, lean = 0) => parts.push(tinted(new THREE.BoxGeometry(w, h, d).rotateZ(lean).translate(x, y, z), color));
  const red = "#c8372d";
  box(1.15, 0.42, 0.5, 0.52, 0.78, 0, red);
  box(1.1, 0.1, 0.4, 0.5, 1.02, 0, "#d8463a");
  box(0.05, 0.36, 0.42, 1.11, 0.78, 0, "#2a2c2e");
  box(1.5, 0.16, 0.34, 0.3, 0.5, 0, "#2f3234");
  box(0.6, 0.12, 0.8, -0.32, 0.62, 0, "#2f3234");
  box(0.36, 0.1, 0.4, -0.5, 0.82, 0, "#2a2c2e");
  box(0.08, 0.38, 0.4, -0.7, 1, 0, "#2a2c2e", 0.12);
  for (const side of [-1, 1]) {
    parts.push(tinted(new THREE.CylinderGeometry(0.62, 0.62, 0.3, 20, 1, false, -0.3, Math.PI * 0.85).rotateX(Math.PI / 2).translate(-0.45, 0.58, side * 0.52), red));
    box(0.05, 0.86, 0.05, -0.76, 1.42, side * 0.36, "#2f3234");
    box(0.05, 0.86, 0.05, -0.02, 1.42, side * 0.36, "#2f3234", 0.1);
    parts.push(tinted(new THREE.SphereGeometry(0.07, 10, 8).translate(1.12, 0.9, side * 0.17), "#fff4cf"));
  }
  box(1, 0.07, 0.94, -0.4, 1.87, 0, "#e9e4d8");
  parts.push(tinted(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 8).translate(0.72, 1.3, 0.13), "#2a2c2e"));
  parts.push(tinted(new THREE.TorusGeometry(0.13, 0.016, 6, 16).rotateY(Math.PI / 2).rotateZ(0.5).translate(-0.12, 1.17, 0), "#1c1d1f"));
  parts.push(tinted(new THREE.CapsuleGeometry(0.14, 0.24, 4, 10).translate(-0.48, 1.12, 0), "#3f658c"));
  parts.push(tinted(new THREE.SphereGeometry(0.115, 12, 10).translate(-0.47, 1.47, 0), "#dca47c"));
  parts.push(tinted(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 18).translate(-0.47, 1.54, 0), "#dcb968"));
  parts.push(tinted(new THREE.CylinderGeometry(0.1, 0.12, 0.1, 14).translate(-0.47, 1.6, 0), "#dcb968"));
  for (const side of [-1, 1]) parts.push(tinted(new THREE.CapsuleGeometry(0.04, 0.26, 3, 7).rotateZ(1.25).translate(-0.3, 1.2, side * 0.13), "#3f658c"));
  return join(parts);
}

function ploughGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(tinted(new THREE.BoxGeometry(0.1, 0.1, 0.92).translate(0, 0.4, 0), "#2f5d86"));
  for (let i = 0; i < 4; i++) {
    const z = -0.36 + i * 0.24;
    parts.push(tinted(new THREE.BoxGeometry(0.05, 0.36, 0.04).rotateZ(-0.3).translate(-0.04, 0.22, z), "#8a9094"));
    parts.push(tinted(new THREE.CylinderGeometry(0.14, 0.14, 0.025, 14).rotateX(Math.PI / 2).rotateY(0.35).translate(-0.14, 0.12, z), "#b8bdc0"));
  }
  return join(parts);
}

function yard(size: number) {
  const parts: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, turn = 0) => parts.push(tinted(new THREE.BoxGeometry(w, h, d).rotateY(turn).translate(x, y, z), color));
  const house = (x: number, z: number, w: number, d: number, tall: number, peak: number, wall: string, roof: string) => {
    box(w, tall, d, x, tall / 2, z, wall);
    const gable = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, peak)]);
    parts.push(tinted(new THREE.ExtrudeGeometry(gable, { depth: w, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x - w / 2, tall, z), wall));
    const slope = Math.hypot(d / 2 + 0.3, peak + 0.1);
    const lean = Math.atan2(peak, d / 2);
    for (const side of [-1, 1]) parts.push(tinted(new THREE.BoxGeometry(w + 0.7, 0.14, slope).rotateX(side * lean).translate(x, tall + peak / 2 + 0.05, z + side * (d / 4 + 0.08)), roof));
  };
  const far = size / 2 + 13;
  const barn = -size * 0.24;
  house(barn, -far, 9, 6, 3.4, 2.4, "#a83a2f", "#5f646a");
  box(2.4, 2.5, 0.1, barn, 1.25, -far + 3.04, "#8a2d24");
  for (const side of [-1, 1]) box(0.14, 2.6, 0.16, barn + side * 1.2, 1.3, -far + 3.08, "#f1ece0");
  box(2.5, 0.14, 0.16, barn, 2.55, -far + 3.08, "#f1ece0");
  for (const turn of [-0.8, 0.8]) parts.push(tinted(new THREE.BoxGeometry(0.12, 3.3, 0.14).rotateZ(turn).translate(barn, 1.28, -far + 3.09), "#f1ece0"));
  for (const x of [-3.2, 3.2]) {
    box(1, 1, 0.1, barn + x, 1.8, -far + 3.03, "#f1ece0");
    box(0.76, 0.76, 0.12, barn + x, 1.8, -far + 3.04, "#3a4850");
  }
  for (const [x, tall] of [[6.4, 6.4], [8.6, 5.2]]) {
    parts.push(tinted(new THREE.CylinderGeometry(1, 1, tall, 20).translate(barn + x, tall / 2, -far - 0.5), "#c9cdce"));
    parts.push(tinted(new THREE.SphereGeometry(1.02, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1).translate(barn + x, tall, -far - 0.5), "#9aa1a5"));
    for (let i = 1; i < 5; i++) parts.push(tinted(new THREE.CylinderGeometry(1.03, 1.03, 0.07, 20).translate(barn + x, (tall * i) / 5, -far - 0.5), "#aab0b2"));
  }
  const home = size * 0.3;
  house(home, -far - 0.5, 5.4, 4.2, 2.6, 1.8, "#f0eadc", "#9a5a41");
  box(0.6, 1.6, 0.6, home + 1.5, 4.5, -far - 1.2, "#a8654c");
  box(0.8, 1.6, 0.1, home, 0.8, -far + 1.63, "#3e6a5a");
  for (const x of [-1.6, 1.6]) {
    box(0.9, 0.9, 0.1, home + x, 1.5, -far + 1.62, "#ffffff");
    box(0.74, 0.74, 0.12, home + x, 1.5, -far + 1.63, "#44545c");
  }
  const edge = size / 2 + 7.8;
  for (let x = -edge; x <= edge + 0.01; x += (edge * 2) / Math.round(edge)) {
    for (const z of [-edge, edge]) box(0.12, 0.8, 0.12, x, 0.4, z, "#efe9db");
    for (const side of [-1, 1]) box(0.12, 0.8, 0.12, side * edge, 0.4, x, "#efe9db");
  }
  for (const y of [0.35, 0.65]) {
    for (const z of [-edge, edge]) box(edge * 2, 0.07, 0.05, 0, y, z, "#efe9db");
    for (const x of [-edge, edge]) box(0.05, 0.07, edge * 2, x, y, 0, "#efe9db");
  }
  for (const [x, z, turn] of [[-1, 0.2, 0.2], [0.9, -0.2, 1.2], [0, 1.6, 0.6], [2.4, 1.2, 2.1]]) {
    const bale = new THREE.CylinderGeometry(0.75, 0.75, 1.1, 20).rotateZ(Math.PI / 2).rotateY(turn).translate(edge + 5 + x, 0.75, size * 0.18 + z * 1.3);
    parts.push(tinted(bale, "#dcbb68"));
  }
  return join(parts);
}

function createWorld({ renderer, still, thumbnail, report }: Setup): World {
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const air = new THREE.Color("#dfeaf0");
  scene.background = air;
  const fog = new THREE.Fog(air, 60, 200);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(24, 1, 1, 900);
  const sun = new THREE.DirectionalLight("#fff0d2", 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(thumbnail ? 1024 : 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(new THREE.HemisphereLight("#eef7ff", "#a8a878", 1.5), sun, sun.target);

  const uniforms = {
    uPlough: { value: new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat) },
    uSize: { value: 29 },
    uTime: { value: 0 },
  };
  const groundMaterial = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  groundMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vSpot;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec2 vSpot; uniform sampler2D uPlough; uniform float uSize;
        float speck(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + vec2(1, 1)), f.x), f.y); }`,
      )
      .replace(
        "#include <color_fragment>",
        `float broad = cloud(vSpot * 0.09) * 0.6 + cloud(vSpot * 0.35) * 0.4;
        float fine = cloud(vSpot * 5.0) * 0.5 + cloud(vSpot * 13.0) * 0.5;
        vec3 grass = mix(vec3(0.17, 0.3, 0.075), vec3(0.34, 0.45, 0.13), broad) * (0.8 + fine * 0.4);
        float out_ = max(abs(vSpot.x), abs(vSpot.y)) - uSize * 0.5;
        float ragged = (cloud(vSpot * 1.6) - 0.5) * 0.7;
        vec3 straw = mix(vec3(0.64, 0.46, 0.18), vec3(0.76, 0.58, 0.27), fine);
        vec3 track = mix(vec3(0.42, 0.31, 0.19), vec3(0.55, 0.43, 0.28), fine);
        vec3 color = mix(track, grass, smoothstep(6.6, 7.2, out_ + ragged));
        color = mix(straw, color, smoothstep(4.0, 4.3, out_ + ragged * 0.3));
        if (out_ < 0.0) {
          vec2 cell = vSpot + uSize * 0.5;
          float turned = texture2D(uPlough, (floor(cell) + 0.5) / uSize).r;
          float ridge = sin(cell.y * 6.28318 * 4.0 + sin(cell.x * 1.7) * 0.25) * 0.5 + 0.5;
          vec3 soil = mix(vec3(0.02, 0.011, 0.006), vec3(0.075, 0.042, 0.024), ridge * 0.75 + fine * 0.35);
          color = mix(color, soil, smoothstep(0.1, 0.7, turned));
        }
        diffuseColor.rgb = color;`,
      );
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), groundMaterial);
  ground.receiveShadow = true;
  scene.add(ground);

  const wheatMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 });
  wheatMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uPlough; uniform float uSize, uTime;")
      .replace(
        "#include <begin_vertex>",
        `vec3 transformed = position;
        vec2 root = instanceMatrix[3].xz;
        vec2 cell = root + uSize * 0.5;
        float cut = 0.0;
        if (min(cell.x, cell.y) > 0.0 && max(cell.x, cell.y) < uSize) cut = texture2D(uPlough, (floor(cell) + 0.5) / uSize).r;
        float gust = sin(root.x * 0.35 + root.y * 0.2 - uTime * 1.5) + 0.5 * sin(root.x * 0.9 - root.y * 0.7 - uTime * 2.3);
        transformed.xz += vec2(0.09, 0.03) * gust * position.y;
        transformed *= 1.0 - smoothstep(0.05, 0.6, cut);`,
      );
  };
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 });
  const wheatShape = wheatGeometry();
  let wheat = new THREE.InstancedMesh(wheatShape, wheatMaterial, 1);
  const buildings = new THREE.Mesh(new THREE.BufferGeometry(), solid);
  buildings.castShadow = buildings.receiveShadow = true;
  const trees = new THREE.InstancedMesh(treeGeometry(), solid, 64);
  trees.castShadow = trees.receiveShadow = true;
  trees.frustumCulled = false;
  scene.add(wheat, buildings, trees);

  const tractor = new THREE.Group();
  const body = new THREE.Mesh(tractorGeometry(), solid);
  const bigWheel = wheel(0.5, 0.26);
  const smallWheel = wheel(0.29, 0.18);
  const wheels = [[-0.45, 0.5, 0.52, 1], [-0.45, 0.5, -0.52, 1], [0.82, 0.29, 0.4, 0], [0.82, 0.29, -0.4, 0]].map(([x, y, z, big]) => {
    const mesh = new THREE.Mesh(big ? bigWheel : smallWheel, solid);
    mesh.position.set(x, y, z);
    return { mesh, radius: y };
  });
  const ploughShape = ploughGeometry();
  const ploughs = [-1, 0, 1].map((z) => {
    const mesh = new THREE.Mesh(ploughShape, solid);
    mesh.position.set(-REACH, 0, z);
    return mesh;
  });
  const beam = new THREE.Mesh(join([tinted(new THREE.BoxGeometry(0.1, 0.1, 3).translate(-REACH + 0.16, 0.56, 0), "#2f5d86"), tinted(new THREE.BoxGeometry(0.9, 0.09, 0.1).translate(-1.15, 0.56, 0), "#2f3234")]), solid);
  tractor.add(body, beam, ...wheels.map(({ mesh }) => mesh), ...ploughs);
  tractor.traverse((part) => (part.castShadow = true));
  scene.add(tractor);

  const puffs = Array.from({ length: 70 }, () => ({ x: 0, y: -9, z: 0, vx: 0, vz: 0, age: 9, life: 1, size: 1, smoke: false }));
  const dust = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.5, depthWrite: false }), puffs.length);
  dust.frustumCulled = false;
  scene.add(dust);

  const birdShape = new THREE.BufferGeometry();
  birdShape.setAttribute("position", new THREE.Float32BufferAttribute([0.22, 0, 0, -0.05, 0, 0.06, -0.05, 0, -0.06, -0.05, 0, 0.05, -0.05, 0, -0.05, -0.22, 0, 0, 0.1, 0, 0.03, -0.06, 0, 0.03, -0.1, 0.01, 0.42, 0.1, 0, -0.03, -0.1, 0.01, -0.42, -0.06, 0, -0.03], 3));
  birdShape.computeVertexNormals();
  const birdMaterial = new THREE.MeshLambertMaterial({ color: "#ffffff", side: THREE.DoubleSide, emissive: "#8d949a", emissiveIntensity: 0.4 });
  birdMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace("#include <begin_vertex>", "vec3 transformed = position; transformed.y += abs(position.z) * sin(uTime * 11.0 + instanceMatrix[3].y * 9.0) * 0.8;");
  };
  const birds = new THREE.InstancedMesh(birdShape, birdMaterial, 7);
  birds.frustumCulled = false;
  scene.add(birds);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const target = new THREE.Vector3();
  const follow = new THREE.Vector3();
  const tilt = { yaw: 0, pitch: 0, held: false };
  let code: Code | null = null;
  let size = 0;
  let path: Spot[] = [];
  let turned = new Float32Array(1);
  let marked = new Uint8Array(1);
  let along = 0;
  let lowered = [0, 0, 0];
  let on = false;
  let since = 0;
  let time = 0;
  let rise = 0;
  let shown = false;
  let roll = 0;

  const lay = () => {
    path = route(size);
    turned = new Float32Array(size * size);
    marked = new Uint8Array(size * size);
    uniforms.uPlough.value.dispose();
    uniforms.uPlough.value = new THREE.DataTexture(new Uint8Array(size * size), size, size, THREE.RedFormat);
    uniforms.uPlough.value.unpackAlignment = 1;
    uniforms.uSize.value = size;
    buildings.geometry.dispose();
    buildings.geometry = yard(size);

    const span = size + 8;
    const each = thumbnail ? 6 : 12;
    scene.remove(wheat);
    wheat.dispose();
    wheat = new THREE.InstancedMesh(wheatShape, wheatMaterial, span * span * each);
    wheat.frustumCulled = false;
    let index = 0;
    for (let row = 0; row < span; row++) {
      for (let col = 0; col < span; col++) {
        for (let i = 0; i < each; i++) {
          dummy.position.set(col - span / 2 + ((i % 3) + 0.5 + rand(-0.3, 0.3)) / 3, 0, row - span / 2 + (Math.floor(i / 3) + 0.5 + rand(-0.3, 0.3)) / (each / 3));
          dummy.position.x = clamp(dummy.position.x, col - span / 2 + 0.12, col - span / 2 + 0.88);
          dummy.position.z = clamp(dummy.position.z, row - span / 2 + 0.12, row - span / 2 + 0.88);
          dummy.rotation.set(0, rand(0, 6.3), 0);
          dummy.scale.set(1, rand(0.8, 1.15), 1);
          dummy.updateMatrix();
          wheat.setMatrixAt(index, dummy.matrix);
          color.setScalar(rand(0.86, 1.08));
          wheat.setColorAt(index++, color);
        }
      }
    }
    scene.add(wheat);

    for (let i = 0; i < trees.count; i++) {
      const side = i % 4;
      const slide = rand(-1, 1) * (size / 2 + 30);
      const far = size / 2 + rand(side === 0 ? 22 : 13, side === 0 ? 38 : 34);
      const [x, z] = [[slide, -far], [far + 4, slide], [slide, far + 4], [-far - 4, slide]][side];
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, rand(0, 6.3), 0);
      dummy.scale.setScalar(side === 2 ? 0 : rand(1.1, 1.8));
      dummy.updateMatrix();
      trees.setMatrixAt(i, dummy.matrix);
      color.setHSL(rand(0.23, 0.33), rand(0.35, 0.5), rand(0.26, 0.38));
      trees.setColorAt(i, color);
    }
    trees.instanceMatrix.needsUpdate = true;
    if (trees.instanceColor) trees.instanceColor.needsUpdate = true;

    const reach = size / 2 + 20;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 160 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.position.set(-38, 44, 30);
  };

  const begin = () => {
    on = true;
    since = 0;
    along = 0;
    shown = false;
    marked.fill(0);
    if (still && code) {
      along = path.length - 1;
      marked.set(code.dark);
    }
  };
  const finish = () => {
    on = false;
    since = 0;
    along = 0;
    shown = false;
    marked.fill(0);
  };
  const puff = (x: number, y: number, z: number, smoke: boolean) => {
    const spare = puffs.find((one) => one.age > one.life);
    if (spare) Object.assign(spare, { x, y, z, vx: rand(-0.4, 0.4), vz: rand(-0.4, 0.4), age: 0, life: smoke ? 1.1 : rand(0.6, 1.1), size: smoke ? 0.5 : rand(0.7, 1.4), smoke });
  };

  return {
    scene,
    camera,
    setCode: (next) => {
      code = next;
      if (next.size !== size) {
        size = next.size;
        lay();
      }
      if (on) begin();
    },
    act: (value) => {
      if (value) begin();
      else finish();
    },
    press: () => {
      tilt.held = true;
    },
    drag: (dx, dy) => {
      tilt.yaw = clamp(tilt.yaw - dx * 0.005, -2.4, 2.4);
      tilt.pitch = clamp(tilt.pitch + dy * 0.004, -1.2, 0.8);
    },
    release: () => {
      tilt.held = false;
    },
    update: (dt, view) => {
      if (!code) return;
      time += dt;
      since += dt;
      uniforms.uTime.value = still ? 0 : time;
      const last = path.length - 1;
      const pace = last / DRIVE;
      const before = along;
      if (on && since > 0.5) along = Math.min(last, along + pace * dt * smooth(0.5, 1.6, since));
      for (let step = Math.floor(before) + 1; step <= along; step++) {
        const spot = path[step];
        if (!spot.work) continue;
        const col = Math.floor(spot.x - Math.cos(spot.angle) * REACH + size / 2);
        for (const lane of [-1, 0, 1]) {
          const row = Math.floor(spot.z + Math.sin(spot.angle) * REACH + lane + size / 2);
          if (col >= 0 && row >= 0 && col < size && row < size && code.dark[row * size + col]) marked[row * size + col] = 1;
        }
      }
      const spot = path[Math.min(last, Math.floor(along))];
      const ahead = path[Math.min(last, Math.floor(along) + 1)];
      const part = along % 1;
      tractor.position.set(lerp(spot.x, ahead.x, part), Math.abs(Math.sin(time * 17)) * (on && along < last ? 0.014 : 0.004), lerp(spot.z, ahead.z, part));
      const bend = Math.atan2(Math.sin(ahead.angle - spot.angle), Math.cos(ahead.angle - spot.angle));
      tractor.rotation.y = spot.angle + bend * part;
      roll += (along - before) * 0.25;
      wheels.forEach(({ mesh, radius }) => (mesh.rotation.z = -roll / radius));
      const heading = tractor.rotation.y;
      const col = Math.floor(tractor.position.x - Math.cos(heading) * REACH + size / 2);
      lowered = lowered.map((value, lane) => {
        const row = Math.floor(tractor.position.z + Math.sin(heading) * REACH + (Math.cos(heading) > 0 ? lane - 1 : 1 - lane) + size / 2);
        const down = on && spot.work && col >= 0 && row >= 0 && col < size && row < size && code!.dark[row * size + col] === 1;
        ploughs[lane].position.y = lerp(0.3, 0, value);
        if (down && !still && Math.random() < dt * 26) puff(tractor.position.x - Math.cos(heading) * (REACH + 0.2), 0.15, tractor.position.z + Math.sin(heading) * REACH + (Math.cos(heading) > 0 ? lane - 1 : 1 - lane), false);
        return damp(value, down ? 1 : 0, 26, dt);
      });
      if (!still && Math.random() < dt * (on && along < last ? 9 : 3)) puff(tractor.position.x + Math.cos(heading) * 0.72, 1.65, tractor.position.z - Math.sin(heading) * 0.72, true);

      const data = uniforms.uPlough.value.image.data as Uint8Array;
      let settled = true;
      for (let i = 0; i < turned.length; i++) {
        const next = still ? marked[i] : damp(turned[i], marked[i], marked[i] ? 9 : 2.2, dt);
        turned[i] = Math.abs(next - marked[i]) < 0.01 ? marked[i] : next;
        if (turned[i] !== marked[i]) settled = false;
        data[i] = Math.round(turned[i] * 255);
      }
      uniforms.uPlough.value.needsUpdate = true;

      puffs.forEach((one, i) => {
        one.age += dt;
        const t = one.age / one.life;
        one.x += one.vx * dt;
        one.z += one.vz * dt;
        one.y += dt * (one.smoke ? 1.1 : 0.35);
        dummy.position.set(one.x, one.y, one.z);
        dummy.rotation.set(i, i * 2, 0);
        dummy.scale.setScalar(t < 1 ? one.size * (0.4 + t) * (1 - t * t) : 0);
        dummy.updateMatrix();
        dust.setMatrixAt(i, dummy.matrix);
        dust.setColorAt(i, color.set(one.smoke ? "#8d9296" : "#9a7450"));
      });
      dust.instanceMatrix.needsUpdate = true;
      if (dust.instanceColor) dust.instanceColor.needsUpdate = true;

      const k = smoother(rise);
      const busy = on && along < last;
      follow.x = damp(follow.x, busy ? tractor.position.x - Math.cos(heading) * 4 : size * 0.7, 1.6, dt);
      follow.z = damp(follow.z, busy ? tractor.position.z + Math.sin(heading) * 4 : -size * 0.8, 1.6, dt);
      for (let i = 0; i < birds.count; i++) {
        const spin = time * (0.7 + i * 0.06) + i * 1.9;
        const wide = 1.4 + (i % 3) * 0.8;
        dummy.position.set(follow.x + Math.cos(spin) * wide, 1.6 + (i % 4) * 0.45 + Math.sin(time + i) * 0.3, follow.z + Math.sin(spin) * wide);
        dummy.rotation.set(0.25, -spin - Math.PI / 2, 0);
        dummy.scale.setScalar(still ? 0 : 1.15);
        dummy.updateMatrix();
        birds.setMatrixAt(i, dummy.matrix);
      }
      birds.instanceMatrix.needsUpdate = true;

      const share = along / last;
      const goal = on ? smooth(0.3, 0.97, share) : 0;
      rise = still ? (on ? 1 : 0) : on ? Math.max(rise, goal) : clamp(rise - dt / 3, 0, 1);
      if (on && rise > goal && share < 0.3 && !still) rise = Math.max(goal, rise - dt / 3);
      if (!tilt.held) {
        tilt.yaw = damp(tilt.yaw, 0, 3, dt);
        tilt.pitch = damp(tilt.pitch, 0, 3, dt);
      }
      const { full, nudge } = framing(size + 1, view);
      const aspect = view.width / view.height;
      const sway = still ? 0 : Math.sin(time * 0.13) * 0.06 * (1 - k);
      const pitch = clamp(lerp(0.27, Math.PI / 2, k) + (k > 0.9 ? -Math.abs(tilt.pitch) : tilt.pitch), 0.1, Math.PI / 2);
      target.set(lerp(-size * 0.27, 0, k), lerp(0.4, 0, k), lerp(size * 0.06, 0, k) + nudge * k);
      const distance = aim(camera, target, pitch, lerp(-0.42, 0, k) + tilt.yaw + sway, full * lerp(aspect < 1 ? 0.6 : 0.5, 1, k), lerp(26, 10, k), aspect);
      fog.near = distance + 30;
      fog.far = distance + 170;

      if (on && !shown && along >= last && settled && rise > 0.999) {
        shown = true;
        since = 0;
        report(true, true);
      }
      if (thumbnail) {
        if (!on && since > 2) begin();
        else if (on && shown && since > 4) finish();
      }
    },
    dispose: () => {
      [ground, wheat, buildings, trees, body, beam, dust, birds].forEach((mesh) => mesh.geometry.dispose());
      [bigWheel, smallWheel, ploughShape, groundMaterial, wheatMaterial, solid, dust.material, birdMaterial, uniforms.uPlough.value].forEach((thing) => thing.dispose());
      [wheat, trees, dust, birds].forEach((mesh) => mesh.dispose());
      sun.dispose();
    },
  };
}

export function TinyFarmQr({ thumbnail = false }: { thumbnail?: boolean }) {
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
        background: "#dfeaf0",
        ...(thumbnail
          ? { maxWidth: "28rem", marginInline: "auto", aspectRatio: "16 / 9", pointerEvents: "none", borderRadius: 12 }
          : { minHeight: "34rem" }),
      }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={on ? "A tractor ploughing a QR code into a wheat field" : "A little farm with a wheat field and a red tractor"}
        className={thumbnail ? "" : "cursor-grab active:cursor-grabbing"}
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
                  "Send the tractor out"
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
              {on ? "Regrow the wheat" : "Plough it"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
