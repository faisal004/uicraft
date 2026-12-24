"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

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
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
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

const NOISE = `
float speck(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + vec2(1, 1)), f.x), f.y);
}`;

function join(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return merged;
}

function bladesGeometry(count: number, spread: number, tall: [number, number], low: string, high: string, ears: boolean) {
  const positions: number[] = [];
  const colors: number[] = [];
  const root = new THREE.Color(low);
  const tip = new THREE.Color(high);
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4;
    const away = 0.02 + spread * Math.sqrt(i / count);
    const x = Math.cos(angle) * away;
    const z = Math.sin(angle) * away;
    const height = rand(...tall);
    const lean = [rand(-0.13, 0.13), rand(-0.13, 0.13)];
    const turn = rand(0, Math.PI);
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const at = (across: number, up: number, tone: number) => {
      const bend = up * up * (ears ? 1 : 1.6);
      positions.push(x + across * c + lean[0] * bend, up * height, z + across * s + lean[1] * bend);
      color.lerpColors(root, tip, tone);
      colors.push(color.r, color.g, color.b);
    };
    const wide = ears ? 0.009 : 0.022;
    at(-wide, 0, 0);
    at(wide, 0, 0);
    at(0, ears ? 0.84 : 1, ears ? 0.6 : 1);
    if (!ears) continue;
    for (const flip of [-0.026, 0.026]) {
      at(0, 0.7, 0.72);
      at(flip, 0.83, 0.95);
      at(0, 1.02, 1);
    }
    at(-0.03, 1.16, 1.05);
    at(0, 0.8, 0.8);
    at(0.03, 1.14, 1.05);
    if (i % 2) continue;
    at(-0.014, 0.35, 0.3);
    at(0.014, 0.4, 0.3);
    at(rand(-0.16, 0.16), rand(0.42, 0.6), 0.55);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return geometry;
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

function rod(from: [number, number, number], to: [number, number, number], start: number, end: number, sides = 5) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const direction = b.clone().sub(a);
  const geometry = new THREE.CylinderGeometry(end, start, direction.length(), sides);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()));
  const middle = a.add(b).multiplyScalar(0.5);
  return geometry.translate(middle.x, middle.y, middle.z);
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
  const crown = foliage(leaves, 0.095, (spot, normal) => {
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


function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 vWay; void main() { vWay = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vWay; ${NOISE}
    void main() {
      float h = max(vWay.y, 0.0);
      vec3 c = mix(vec3(0.83, 0.88, 0.9), vec3(0.3, 0.5, 0.78), pow(smoothstep(0.0, 0.62, h), 0.6));
      vec2 p = vWay.xz / (h + 0.16) * 1.5;
      float puff = cloud(p) * 0.52 + cloud(p * 2.1 + 4.0) * 0.27 + cloud(p * 4.3 + 9.0) * 0.14 + cloud(p * 9.0) * 0.07;
      c = mix(c, mix(vec3(0.72, 0.76, 0.81), vec3(1.0, 0.99, 0.97), smoothstep(0.5, 0.75, puff)), smoothstep(0.46, 0.68, puff) * smoothstep(0.015, 0.12, h) * 0.92);
      c = mix(vec3(0.3, 0.33, 0.2), c, smoothstep(-0.03, 0.0, vWay.y));
      gl_FragColor = vec4(c, 1.0);
    }`,
  });
}

function treelineMaterial(color: string, haze: number, tall: number) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uHaze: { value: haze }, uTall: { value: tall } },
    vertexShader: `varying vec3 vSpot; varying vec2 vWrap; void main() { vSpot = position; vWrap = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vSpot; varying vec2 vWrap; uniform vec3 uColor; uniform float uHaze, uTall; ${NOISE}
    void main() {
      float a = vWrap.x * 620.0;
      float top = 0.34 + 0.24 * cloud(vec2(a * 0.09, 1.0)) + 0.24 * cloud(vec2(a * 0.5, uTall)) + 0.1 * cloud(vec2(a * 2.2, 5.0)) + 0.05 * cloud(vec2(a * 9.0, vSpot.y * 3.0));
      if (vWrap.y > top) discard;
      vec2 p = vec2(a * 1.1, vSpot.y);
      float leaves = cloud(p * 0.9) * 0.5 + cloud(p * 2.6) * 0.3 + cloud(p * 7.0) * 0.2;
      vec3 c = uColor * (0.35 + 1.1 * leaves) * mix(0.55, 1.15, vWrap.y / top);
      gl_FragColor = vec4(mix(c, vec3(0.72, 0.8, 0.83), uHaze), 1.0);
      #include <colorspace_fragment>
    }`,
  });
}

function puffTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d")!;
  const fade = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, "rgb(255 255 255 / 0.75)");
  fade.addColorStop(0.5, "rgb(255 255 255 / 0.3)");
  fade.addColorStop(1, "rgb(255 255 255 / 0)");
  context.fillStyle = fade;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function createWorld({ renderer, still, thumbnail, report }: Setup): World {
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const light = thumbnail || window.matchMedia("(pointer: coarse)").matches;
  const scene = new THREE.Scene();
  const air = new THREE.Color("#d9e3e6");
  scene.background = air;
  const fog = new THREE.Fog(air, 60, 200);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(24, 1, 1, 900);
  const sun = new THREE.DirectionalLight("#ffedcb", 3.3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(light ? 2048 : 4096);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  sun.shadow.autoUpdate = false;
  scene.add(sun, sun.target);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(280, 48, 24), skyMaterial());
  dome.renderOrder = -1;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const skyScene = new THREE.Scene();
  skyScene.add(dome);
  const sky = pmrem.fromScene(skyScene, 0, 1, 400);
  pmrem.dispose();
  scene.add(dome);
  scene.environment = sky.texture;
  scene.environmentIntensity = 0.72;
  const hills = ([[92, 7.5, "#4a6420", 0.1], [128, 11, "#4c6a2c", 0.34], [186, 19, "#55704a", 0.62]] as const).map(
    ([radius, tall, tint, mist]) => new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, tall, 96, 1, true).translate(0, tall / 2 - 0.4, 0), treelineMaterial(tint, mist, tall)),
  );
  scene.add(...hills);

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
        ${NOISE}
        float clods(vec2 p, float ridge) { return ridge * 0.075 + cloud(p * 5.0) * 0.07 + cloud(p * 11.0) * 0.045 + cloud(p * 24.0) * 0.02; }
        float tilled(vec2 cell) {
          vec2 wobble = (vec2(cloud(cell * 2.7), cloud(cell * 2.7 + 7.0)) - 0.5) * 0.2;
          return texture2D(uPlough, (floor(clamp(cell + wobble, vec2(0.01), vec2(uSize - 0.01))) + 0.5) / uSize).r;
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `float broad = cloud(vSpot * 0.09) * 0.6 + cloud(vSpot * 0.35) * 0.4;
        float fine = cloud(vSpot * 5.0) * 0.4 + cloud(vSpot * 13.0) * 0.35 + cloud(vSpot * 41.0) * 0.25;
        vec3 grass = mix(vec3(0.1, 0.17, 0.035), vec3(0.23, 0.29, 0.08), broad) * (0.62 + fine * 0.76);
        grass = mix(grass, vec3(0.36, 0.33, 0.14), smoothstep(0.55, 0.85, cloud(vSpot * 0.6 + 8.0)) * 0.35);
        float out_ = max(abs(vSpot.x), abs(vSpot.y)) - uSize * 0.5;
        float ragged = (cloud(vSpot * 1.6) - 0.5) * 0.9 + (cloud(vSpot * 7.0) - 0.5) * 0.4;
        float ruts = exp(-pow((abs(out_ - 5.3) - 0.5) * 5.0, 2.0));
        vec3 straw = mix(vec3(0.38, 0.27, 0.11), vec3(0.66, 0.5, 0.24), fine);
        vec3 track = mix(vec3(0.27, 0.19, 0.115), vec3(0.45, 0.345, 0.225), fine) * (1.0 - ruts * 0.28);
        track = mix(track, grass, smoothstep(0.56, 0.72, cloud(vSpot * 1.1 + 3.0)) * (1.0 - ruts) * 0.65);
        vec3 color = mix(track, grass, smoothstep(6.5, 7.1, out_ + ragged));
        color = mix(straw, color, smoothstep(4.0, 4.3, out_ + ragged * 0.3));
        float relief = fine * 0.05 - ruts * 0.05;
        if (out_ < 0.0) {
          vec2 cell = vSpot + uSize * 0.5;
          float turned = smoothstep(0.1, 0.7, tilled(cell));
          float ridge = sin(cell.y * 6.28318 * 4.0 + sin(cell.x * 1.7) * 0.35 + (cloud(cell * 3.0) - 0.5) * 2.2) * 0.5 + 0.5;
          float lumps = clods(vSpot, ridge);
          vec3 soil = mix(vec3(0.012, 0.0065, 0.004), vec3(0.075, 0.043, 0.026), smoothstep(0.03, 0.17, lumps));
          color = mix(color, soil, turned);
          relief = mix(relief, lumps * 1.5, turned);
        }
        diffuseColor.rgb = color;`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1);
        normal = normalize(abs(det) * normal - sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2));`,
      );
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), groundMaterial);
  ground.receiveShadow = true;
  scene.add(ground);

  const wheatMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 });
  wheatMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nuniform sampler2D uPlough; uniform float uSize, uTime; varying float vRise; varying vec2 vRoot;\n${NOISE}`)
      .replace(
        "#include <begin_vertex>",
        `vec3 transformed = position;
        vec2 root = instanceMatrix[3].xz;
        vec2 cell = root + uSize * 0.5;
        float cut = 0.0;
        if (min(cell.x, cell.y) > 0.0 && max(cell.x, cell.y) < uSize) cut = texture2D(uPlough, (floor(cell) + 0.5) / uSize).r;
        float gust = sin(root.x * 0.35 + root.y * 0.2 - uTime * 1.5) + 0.5 * sin(root.x * 0.9 - root.y * 0.7 - uTime * 2.3);
        transformed.xz += vec2(0.09, 0.03) * gust * position.y;
        transformed *= 1.0 - smoothstep(0.05, 0.6, cut);
        vRise = position.y; vRoot = root;`,
      )
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = normalize(vec3(position.x * 0.7, 1.0, position.z * 0.7));");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vRise; varying vec2 vRoot;\n${NOISE}`)
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float patch_ = cloud(vRoot * 0.16) * 0.6 + cloud(vRoot * 0.6) * 0.4;
        diffuseColor.rgb *= mix(vec3(0.86, 0.74, 0.54), vec3(1.12, 1.08, 1.02), smoothstep(0.2, 0.75, patch_)) * (0.8 + 0.34 * cloud(vRoot * 2.6));
        diffuseColor.rgb *= mix(0.2, 1.0, smoothstep(0.02, 0.44, vRise));`,
      );
  };
  const grassMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 });
  grassMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace("#include <begin_vertex>", "vec3 transformed = position; transformed.xz += vec2(0.12, 0.04) * position.y * sin(instanceMatrix[3].x * 0.5 + instanceMatrix[3].z * 0.4 - uTime * 1.7);");
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
  };
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  solid.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGrain;").replace("#include <begin_vertex>", "vec3 transformed = position; vGrain = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vGrain;\n${NOISE}`)
      .replace("#include <color_fragment>", "#include <color_fragment>\nfloat along_ = vGrain.x + vGrain.z; diffuseColor.rgb *= 0.74 + 0.3 * cloud(vec2(along_ * 22.0, vGrain.y * 1.5)) + 0.22 * cloud(vec2(along_, vGrain.y) * 2.2);");
  };
  const paint = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const glass = new THREE.MeshStandardMaterial({ color: "#10181d", roughness: 0.06, envMapIntensity: 1.6 });
  const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 });
  leaf.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
  };
  const bark = new THREE.MeshStandardMaterial({ color: "#5b4836", roughness: 0.95 });
  const wheatShape = bladesGeometry(light ? 6 : 9, 0.2, [0.42, 0.6], "#7d5820", "#f3d58f", true);
  const tuftShape = bladesGeometry(9, 0.2, [0.12, 0.34], "#2d4212", "#92a344", false);
  let wheat = new THREE.InstancedMesh(wheatShape, wheatMaterial, 1);
  const tufts = new THREE.InstancedMesh(tuftShape, grassMaterial, light ? 4000 : 14000);
  tufts.receiveShadow = true;
  tufts.frustumCulled = false;
  const { crown, wood } = treeGeometries(light ? 1300 : 2500);
  const trees = new THREE.InstancedMesh(crown, leaf, 44);
  const trunks = new THREE.InstancedMesh(wood, bark, 44);
  [trees, trunks].forEach((mesh) => {
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
  });
  const buildings = new THREE.Group();
  scene.add(wheat, tufts, buildings, trees, trunks);

  const tractor = new THREE.Group();
  const wheels: { mesh: THREE.Object3D; radius: number; side: number }[] = [];
  const ploughs = [-1, 0, 1].map((z) => {
    const holder = new THREE.Group();
    holder.position.set(-REACH, 0, z);
    return holder;
  });
  tractor.add(...ploughs);
  scene.add(tractor);

  let models: THREE.Object3D | null = null;
  let disposed = false;
  const prop = (name: string) => {
    const copy = models!.getObjectByName(name)!.clone();
    copy.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      const kind = (mesh.material as THREE.Material).name;
      mesh.material = kind === "glass" ? glass : kind === "cloth" ? paint : solid;
      mesh.castShadow = mesh.receiveShadow = true;
    });
    return copy;
  };
  const furnish = () => {
    if (!models) return;
    buildings.traverse((node) => (node as THREE.InstancedMesh).isInstancedMesh && (node as THREE.InstancedMesh).dispose());
    buildings.clear();
    const put = (name: string, x: number, z: number, turn = 0) => {
      const thing = prop(name);
      thing.position.set(x, 0, z);
      thing.rotation.y = turn;
      buildings.add(thing);
    };
    const far = size / 2 + 15.5;
    put("barn", -size * 0.24, -far, 0.06);
    put("silo", -size * 0.24 + 6.5, -far - 0.6);
    put("cottage", size * 0.3, -far - 0.5, -0.12);
    const edge = size / 2 + 9.8;
    for (const [x, z, turn] of [[-1, 0.2, 0.2], [0.9, -0.2, 1.2], [0, 1.6, 0.6], [2.4, 1.2, 2.1]]) put("bale", edge + 5 + x, size * 0.18 + z * 1.4, turn);
    for (const [x, turn] of [[-size * 0.24 - 6.6, 0.3], [-size * 0.24 - 7.3, 1.4]]) put("bale", x, -far + 3 + turn * 1.3, turn);

    const rail = (prop("fence") as THREE.Mesh).geometry;
    const each = Math.round(edge);
    const step = (edge * 2) / each;
    const fence = new THREE.InstancedMesh(rail, solid, each * 4);
    fence.castShadow = fence.receiveShadow = true;
    fence.frustumCulled = false;
    for (let i = 0; i < each * 4; i++) {
      const side = i % 4;
      const slide = -edge + (Math.floor(i / 4) + 0.5) * step;
      dummy.position.set(side === 0 ? slide : side === 1 ? -slide : side === 2 ? edge : -edge, rand(-0.03, 0.02), side === 0 ? edge : side === 1 ? -edge : side === 2 ? -slide : slide);
      dummy.rotation.set(rand(-0.03, 0.03), [0, Math.PI, Math.PI / 2, -Math.PI / 2][side] + rand(-0.012, 0.012), rand(-0.008, 0.008));
      dummy.scale.set(step / 2, rand(0.95, 1.06), 1);
      dummy.updateMatrix();
      fence.setMatrixAt(i, dummy.matrix);
      fence.setColorAt(i, color.setScalar(rand(0.8, 1.12)));
    }
    buildings.add(fence);
  };
  new GLTFLoader().load("/models/farm.glb", ({ scene: file }) => {
    if (disposed) return;
    models = file;
    tractor.add(prop("tractor"));
    ploughs.forEach((holder) => holder.add(prop("plough")));
    for (const [x, y, z] of [[-0.45, 0.5, 0.53], [-0.45, 0.5, -0.53], [0.82, 0.3, 0.42], [0.82, 0.3, -0.42]]) {
      const mesh = prop(y > 0.4 ? "wheel_big" : "wheel_small");
      mesh.position.set(x, y, z);
      mesh.rotation.y = z > 0 ? 0 : Math.PI;
      tractor.add(mesh);
      wheels.push({ mesh, radius: y, side: Math.sign(z) });
    }
    if (size) furnish();
  });

  const puffs = Array.from({ length: 70 }, () => ({ x: 0, y: -9, z: 0, vx: 0, vz: 0, age: 9, life: 1, size: 1, smoke: false }));
  const haze = puffTexture();
  const dust = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: haze, transparent: true, opacity: 0.55, depthWrite: false }), puffs.length);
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
  let beat = 0;

  const lay = () => {
    path = route(size);
    turned = new Float32Array(size * size);
    marked = new Uint8Array(size * size);
    uniforms.uPlough.value.dispose();
    uniforms.uPlough.value = new THREE.DataTexture(new Uint8Array(size * size), size, size, THREE.RedFormat);
    uniforms.uPlough.value.unpackAlignment = 1;
    uniforms.uSize.value = size;
    furnish();

    const span = size + 8;
    const each = light ? 8 : 10;
    scene.remove(wheat);
    wheat.dispose();
    wheat = new THREE.InstancedMesh(wheatShape, wheatMaterial, span * span * each);
    wheat.frustumCulled = false;
    wheat.receiveShadow = true;
    let index = 0;
    for (let row = 0; row < span; row++) {
      for (let col = 0; col < span; col++) {
        for (let i = 0; i < each; i++) {
          dummy.position.set(col - span / 2 + ((i % 3) + 0.5 + rand(-0.3, 0.3)) / 3, 0, row - span / 2 + (Math.floor(i / 3) + 0.5 + rand(-0.3, 0.3)) / (each / 3));
          dummy.position.x = clamp(dummy.position.x, col - span / 2 + 0.12, col - span / 2 + 0.88);
          dummy.position.z = clamp(dummy.position.z, row - span / 2 + 0.12, row - span / 2 + 0.88);
          dummy.rotation.set(0, rand(0, 6.3), 0);
          dummy.scale.set(1, rand(0.84, 1.12), 1);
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
      const slide = rand(-1, 1) * (size / 2 + 34);
      const far = size / 2 + rand(side === 0 ? 25 : 16, side === 0 ? 46 : 40);
      const [x, z] = [[slide, -far], [far + 4, slide], [slide, far + 4], [-far - 4, slide]][side];
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, rand(0, 6.3), 0);
      const grown = side === 2 ? 0 : rand(1.3, 2.2);
      dummy.scale.set(grown * rand(0.9, 1.15), grown, grown * rand(0.9, 1.15));
      dummy.updateMatrix();
      trees.setMatrixAt(i, dummy.matrix);
      trunks.setMatrixAt(i, dummy.matrix);
      trees.setColorAt(i, color.setHSL(rand(0.19, 0.26), rand(0.42, 0.58), rand(0.24, 0.36)));
    }
    for (let i = 0; i < tufts.count; i++) {
      const side = i % 4;
      const out = size / 2 + 6.4 + Math.pow(Math.random(), 1.5) * 14;
      const slide = rand(-out, out);
      const [x, z] = [[slide, -out], [out, slide], [slide, out], [-out, slide]][side];
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, rand(0, 6.3), 0);
      dummy.scale.setScalar(rand(0.6, 1.25) * (Math.abs(out - size / 2 - 9.8) < 0.3 ? 1.5 : 1));
      dummy.updateMatrix();
      tufts.setMatrixAt(i, dummy.matrix);
      tufts.setColorAt(i, color.setHSL(rand(0.17, 0.27), rand(0.2, 0.5), rand(0.6, 0.9)));
    }
    [trees, trunks, tufts].forEach((mesh) => {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });

    const reach = size / 2 + 36;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 200 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.position.set(-46, 40, 26);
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
      if (still || beat++ % (on ? 2 : 6) === 0) sun.shadow.needsUpdate = true;
      roll += (along - before) * 0.25;
      wheels.forEach(({ mesh, radius, side }) => (mesh.rotation.z = (-roll / radius) * side));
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
        dummy.quaternion.copy(camera.quaternion);
        dummy.scale.setScalar(t < 1 ? one.size * (0.4 + t) * (1 - t * t) * (one.smoke ? 0.9 : 1.3) : 0);
        dummy.updateMatrix();
        dust.setMatrixAt(i, dummy.matrix);
        dust.setColorAt(i, color.set(one.smoke ? "#787b7c" : "#8a6d4d"));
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
        dummy.scale.setScalar(still ? 0 : 0.95);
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
      disposed = true;
      models?.traverse((node) => (node as THREE.Mesh).geometry?.dispose());
      buildings.traverse((node) => (node as THREE.InstancedMesh).isInstancedMesh && (node as THREE.InstancedMesh).dispose());
      [ground, wheat, tufts, trees, trunks, dust, birds, dome, ...hills].forEach((mesh) => mesh.geometry.dispose());
      hills.forEach((hill) => hill.material.dispose());
      [sky, haze, dome.material, groundMaterial, wheatMaterial, grassMaterial, solid, paint, glass, leaf, bark, dust.material, birdMaterial, uniforms.uPlough.value].forEach((thing) => thing.dispose());
      [wheat, tufts, trees, trunks, dust, birds].forEach((mesh) => mesh.dispose());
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
        background: "#d9e3e6",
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
