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
const STEP = 0.8;
const RUN = 0.6;
const WAVE = 13;
const CARD = { y: "0.98", z: "0.44" };
const SHIRTS = ["#b3262c", "#b3262c", "#c43a35", "#f1ede2", "#17305c", "#24457c", "#e0b13f", "#6d7f8c", "#8d3b3f", "#dcd6c8"];
const SKINS = ["#e9bd9a", "#cf9570", "#9c6241", "#6b3f28", "#deaa84", "#f0cbb0"];
const HAIRS = ["#17110f", "#2b1c15", "#4a2d1c", "#101014", "#8a6238", "#b3262c", "#f1ede2"];

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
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

type Person = { x: number; row: number; delay: number; block: boolean; light: number; phase: number };

const RAISE = `
attribute vec4 aSeat; attribute vec4 aSelf;
uniform float uUp, uDown, uTime, uCheer;
float swell(float t) { t = clamp(t, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float spring(float t) { t = clamp(t, 0.0, 1.0); return 1.0 + 1.9 * pow(t - 1.0, 3.0) + 0.9 * pow(t - 1.0, 2.0); }
float raised() {
  float up = spring((uUp - aSeat.w) * 2.1), down = swell((uDown - aSeat.w) * 1.8);
  if (aSelf.x > 0.5) return up * (1.0 - down);
  float pulse = swell((uUp - aSeat.w) * 2.4) * (1.0 - swell((uUp - aSeat.w - 0.75) * 1.5));
  return pulse;
}
vec3 tip(vec3 p, vec3 hinge, float a) {
  p -= hinge; float c = cos(a), s = sin(a);
  return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z) + hinge;
}`;

function personGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const add = (geometry: THREE.BufferGeometry, part: number, dye: number, shade = 1) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    flat.deleteAttribute("uv");
    const count = flat.getAttribute("position").count;
    const kind = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) kind.set([part, dye, shade], i * 3);
    flat.setAttribute("aPart", new THREE.BufferAttribute(kind, 3));
    parts.push(flat);
  };
  add(new THREE.CapsuleGeometry(0.15, 0.24, 4, 10).scale(1.15, 1, 0.78).translate(0, 0.62, 0), 0, 0);
  add(new THREE.SphereGeometry(0.115, 12, 10).scale(0.94, 1.08, 1).translate(0, 1.06, 0.01), 0, 1);
  add(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 8).translate(0, 0.93, 0), 0, 1, 0.8);
  add(new THREE.SphereGeometry(0.125, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56).rotateX(-0.42).translate(0, 1.08, -0.006), 0, 2);
  for (const side of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.068, 0.24, 3, 8).rotateX(Math.PI / 2).translate(side * 0.09, 0.47, 0.17), 2, 3);
    add(new THREE.CapsuleGeometry(0.055, 0.3, 3, 8).translate(side * 0.09, 0.25, 0.32), 3, 3, 0.85);
    add(new THREE.BoxGeometry(0.1, 0.07, 0.19).translate(side * 0.09, 0.05, 0.36), 3, 2, 0.7);
    add(new THREE.CapsuleGeometry(0.05, 0.36, 3, 8).translate(side * 0.215, 0.6, 0), 1, 0, 0.92);
    add(new THREE.SphereGeometry(0.052, 8, 6).translate(side * 0.215, 0.35, 0), 1, 1);
  }
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return merged;
}

function boards(text: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 64;
  const context = canvas.getContext("2d")!;
  const tones = [["#17305c", "#ffffff"], ["#f4f1e8", "#b3262c"], ["#b3262c", "#ffffff"], ["#f4f1e8", "#17305c"]];
  tones.forEach(([back, ink], i) => {
    context.fillStyle = back;
    context.fillRect(i * 512, 0, 512, 64);
    context.fillStyle = ink;
    context.font = "700 38px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(i % 2 ? "HOME END" : text, i * 512 + 256, 34);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function createWorld({ renderer, still, thumbnail, report }: Setup): World {
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#cfe2ee");
  scene.fog = new THREE.Fog("#cfe2ee", 200, 420);
  const camera = new THREE.PerspectiveCamera(20, 1, 1, 900);
  const sun = new THREE.DirectionalLight("#fff1d9", 2.1);
  sun.position.set(-14, 26, 22);
  scene.add(new THREE.HemisphereLight("#f3f9ff", "#8f959c", 1.7), sun);

  const uniforms = { uUp: { value: 0 }, uDown: { value: 0 }, uTime: { value: 0 }, uCheer: { value: 0 } };
  const personMaterial = new THREE.MeshLambertMaterial();
  personMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${RAISE}\nattribute vec3 aPart, aShirt, aSkin, aHair; varying vec3 vDye;`)
      .replace(
        "#include <beginnormal_vertex>",
        `float up = raised();
        float armAngle = mix(-0.95, aSelf.x > 0.5 ? -2.5 : -2.95, up);
        vec3 objectNormal = normal;
        if (aPart.x > 0.5 && aPart.x < 1.5) objectNormal = tip(normal, vec3(0.0), armAngle);`,
      )
      .replace(
        "#include <begin_vertex>",
        `vec3 transformed = position;
        float stand = clamp(up, 0.0, 1.0);
        if (aPart.x < 0.5) transformed.z += 0.02 * sin(uTime * 1.3 + aSelf.z);
        if (aPart.x > 0.5 && aPart.x < 1.5) transformed = tip(position, vec3(position.x, 0.8, 0.0), armAngle + (aSelf.x > 0.5 ? 0.0 : sin(uTime * 9.0 + aSelf.z) * 0.2 * stand));
        if (aPart.x > 1.5 && aPart.x < 2.5) transformed = tip(position, vec3(0.0, 0.47, 0.02), stand * 1.35);
        if (aPart.x > 2.5) transformed.z -= 0.24 * stand;
        if (aPart.x < 2.5) transformed.y += 0.2 * stand + abs(sin(uTime * 2.2 + aSelf.z)) * 0.025 * uCheer;
        transformed *= aSelf.w;
        transformed += aSeat.xyz;
        vec3 dye = aPart.y < 0.5 ? aShirt : aPart.y < 1.5 ? aSkin : aPart.y < 2.5 ? aHair : mix(aHair, vec3(0.05, 0.07, 0.13), 0.7);
        vDye = dye * aPart.z * mix(0.5, 1.0, smoothstep(0.0, 0.8, position.y));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vDye;")
      .replace("#include <color_fragment>", "diffuseColor.rgb = vDye;");
  };
  const cardMaterial = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  cardMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const lean = Math.atan2(RUN, STEP).toFixed(5);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${RAISE}\nattribute vec2 aFace; varying vec2 vFace; varying vec2 vCard; varying float vSide;`)
      .replace("#include <beginnormal_vertex>", `float up = raised(); float angle = mix(-1.72, ${(-Math.PI).toFixed(5)} - (${(Math.PI / 2).toFixed(5)} - ${lean}), up); vec3 objectNormal = tip(normal, vec3(0.0), angle);`)
      .replace(
        "#include <begin_vertex>",
        `vec3 lap = vec3(0.0, 0.585, 0.3), held = vec3(0.0, ${CARD.y}, ${CARD.z});
        float arc = sin(clamp(up, 0.0, 1.0) * 3.14159);
        vec3 transformed = tip(position * mix(0.62, 1.0, clamp(up, 0.0, 1.0)), vec3(0.0), angle);
        transformed += mix(lap, held, up) + vec3(0.0, 0.25, 0.3) * arc + aSeat.xyz;
        transformed.z += sin(uTime * 1.7 + aSelf.z) * 0.012;
        vFace = aFace; vCard = position.xy;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vFace; varying vec2 vCard;")
      .replace(
        "#include <color_fragment>",
        `vec3 front = mix(vec3(0.007, 0.008, 0.012), vec3(0.93, 0.92, 0.89), vFace.x);
        vec3 back = mix(vec3(0.5, 0.035, 0.04), vec3(0.86, 0.82, 0.72), vFace.y);
        diffuseColor.rgb = gl_FrontFacing ? back : front;
        diffuseColor.rgb *= 1.0 - 0.1 * smoothstep(0.46, 0.5, max(abs(vCard.x), abs(vCard.y)));`,
      );
  };
  const personShape = personGeometry();
  const cardShape = new THREE.PlaneGeometry(0.99, 0.99);
  const concrete = new THREE.MeshLambertMaterial({ vertexColors: true });
  const ad = boards("UICRAFT");
  const adMaterial = new THREE.MeshLambertMaterial({ map: ad });
  const flagMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  flagMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace("#include <begin_vertex>", "vec3 transformed = position; float slack = uv.x; transformed.z += sin(uv.x * 6.0 - uTime * 4.0 + position.x * 0.7) * 0.28 * slack; transformed.y += sin(uv.x * 4.0 - uTime * 3.0) * 0.1 * slack;");
  };

  const crowd = new THREE.Mesh(new THREE.InstancedBufferGeometry(), personMaterial);
  const cards = new THREE.Mesh(new THREE.InstancedBufferGeometry(), cardMaterial);
  const stands = new THREE.Mesh(new THREE.BufferGeometry(), concrete);
  const hoarding = new THREE.Mesh(new THREE.BufferGeometry(), adMaterial);
  const flags = new THREE.Mesh(new THREE.BufferGeometry(), flagMaterial);
  const meshes = [crowd, cards, stands, hoarding, flags];
  meshes.forEach((mesh) => {
    mesh.frustumCulled = false;
    scene.add(mesh);
  });

  const target = new THREE.Vector3();
  const tilt = { yaw: 0, pitch: 0, held: false };
  let size = 0;
  let people: Person[] = [];
  let time = 0;
  let since = 0;
  let on = false;
  let longest = 1;
  let rise = 0;
  let next: Code | null = null;
  let shown = false;

  const build = () => {
    const block = size + 6;
    const rows = block + 3;
    const wing = Math.round(size * 0.75);
    const half = block / 2;
    const wide = half + 1.4 + wing;
    const parts: THREE.BufferGeometry[] = [];
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => parts.push(tinted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color));
    for (let row = 0; row < rows; row++) {
      const y = row * STEP;
      const z = -row * RUN;
      box(wide * 2, STEP, RUN + 0.02, 0, y - STEP / 2, z - RUN * 0.1, row % 2 ? "#a9adb0" : "#b1b5b7");
      box(wide * 2, 0.03, 0.05, 0, y + 0.005, z + RUN * 0.39, "#d9dadb");
      for (const side of [-1, 1]) {
        box(1.1, STEP / 2, RUN / 2, side * (half + 0.7), y + STEP / 4, z - RUN * 0.3, "#c9ccce");
        box(1.1, 0.02, 0.06, side * (half + 0.7), y + 0.02, z + RUN * 0.36, "#e8c34a");
      }
      const seat = (from: number, to: number) => {
        box(to - from - 0.06, 0.05, 0.3, (from + to) / 2, y + 0.38, z + 0.02, "#2c4f86");
        box(to - from - 0.06, 0.34, 0.05, (from + to) / 2, y + 0.55, z - 0.17, "#34599a");
      };
      seat(-half, half);
      seat(-wide, -half - 1.4);
      seat(half + 1.4, wide);
    }
    const back = -rows * RUN;
    box(wide * 2 + 2, 3.2, 0.6, 0, rows * STEP + 0.6, back - 0.3, "#e4e2dc");
    box(wide * 2 + 2, 0.4, 0.9, 0, rows * STEP + 2.3, back - 0.3, "#b3262c");
    box(wide * 2 + 2, rows * STEP, 0.6, 0, (rows * STEP) / 2 - 0.4, back - 0.3, "#c7c5bf");
    box(wide * 2 + 0.6, 0.9, 0.18, 0, -0.2, 0.95, "#d8d6cf");
    for (let stripe = 0; stripe < 14; stripe++) box(wide * 2 + 60, 0.1, 5, 0, -0.98, 6 + stripe * 5, stripe % 2 ? "#5f9a4c" : "#6ba956");
    box(wide * 2 + 60, 0.1, 2.6, 0, -0.985, 2.2, "#b8643f");
    box(wide * 2 + 60, 0.02, 0.16, 0, -0.92, 5, "#f4f4ee");
    box(wide * 2 + 60, 0.02, 0.16, 0, -0.92, 17, "#f4f4ee");
    for (const side of [-1, 1]) {
      const x = side * (wide + 5);
      box(0.5, rows * STEP + 14, 0.5, x, (rows * STEP + 14) / 2, back * 0.7, "#8d9499");
      box(6, 3.6, 0.5, x, rows * STEP + 15, back * 0.7, "#5b6268");
      for (let i = 0; i < 15; i++) box(0.9, 0.8, 0.2, x - 2.3 + (i % 5) * 1.15, rows * STEP + 14 + Math.floor(i / 5) * 1.05, back * 0.7 + 0.32, "#fffdf2");
    }
    stands.geometry.dispose();
    stands.geometry = join(parts);

    hoarding.geometry.dispose();
    hoarding.geometry = new THREE.PlaneGeometry(wide * 2 + 0.6, 0.86).translate(0, -0.2, 1.05);
    ad.repeat.set((wide * 2) / 27, 1);

    const cloths: THREE.BufferGeometry[] = [];
    const poles = Math.round(wide / 4);
    for (let i = 0; i < poles; i++) {
      const x = -wide + ((i + 0.5) / poles) * wide * 2;
      const cloth = new THREE.PlaneGeometry(2.6, 1.6, 12, 4).translate(x + 1.3, rows * STEP + 6, back - 0.3);
      const pole = new THREE.CylinderGeometry(0.05, 0.05, 5, 6).translate(x, rows * STEP + 4.4, back - 0.3);
      const stripe = new THREE.Color(["#b3262c", "#f4f1e8", "#17305c"][i % 3]);
      for (const [shape, color, slack] of [[cloth, stripe, 1], [pole, new THREE.Color("#e9e9e6"), 0]] as const) {
        const count = shape.getAttribute("position").count;
        shape.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [color.r, color.g, color.b]).flat(), 3));
        if (!slack) shape.getAttribute("uv").array.fill(0);
        cloths.push(shape);
      }
    }
    flags.geometry.dispose();
    flags.geometry = mergeGeometries(cloths);
    cloths.forEach((cloth) => cloth.dispose());

    people = [];
    for (let row = 0; row < rows; row++) {
      for (let i = 0; i < block + wing * 2; i++) {
        const inside = i >= wing && i < wing + block;
        const x = inside ? i - wing - (block - 1) / 2 : i < wing ? -half - 1.4 - (wing - i) + 0.5 : half + 1.4 + (i - wing - block) + 0.5;
        if (!inside && Math.random() < 0.05) continue;
        people.push({ x, row, delay: (x + wide) / WAVE + rand(0, 0.12) + row * 0.004, block: inside && row < block, light: 1, phase: rand(0, 6.28) });
      }
    }
    longest = (wide * 2) / WAVE + 1.2;
    const seats = new Float32Array(people.length * 4);
    const selves = new Float32Array(people.length * 4);
    const dyes = [new Float32Array(people.length * 3), new Float32Array(people.length * 3), new Float32Array(people.length * 3)];
    const color = new THREE.Color();
    people.forEach((person, i) => {
      seats.set([person.x, person.row * STEP, -person.row * RUN, person.delay], i * 4);
      selves.set([person.block ? 1 : 0, 0, person.phase, rand(0.94, 1.06)], i * 4);
      [SHIRTS, SKINS, HAIRS].forEach((list, slot) => {
        color.set(pick(list));
        dyes[slot].set([color.r, color.g, color.b], i * 3);
      });
    });
    const dress = (source: THREE.BufferGeometry, from: (person: Person) => boolean) => {
      const geometry = new THREE.InstancedBufferGeometry();
      geometry.index = source.index;
      Object.entries(source.attributes).forEach(([name, attribute]) => geometry.setAttribute(name, attribute));
      const chosen = people.flatMap((person, i) => (from(person) ? [i] : []));
      const take = (array: Float32Array, width: number) => new THREE.InstancedBufferAttribute(Float32Array.from(chosen.flatMap((i) => Array.from(array.subarray(i * width, i * width + width)))), width);
      geometry.setAttribute("aSeat", take(seats, 4));
      geometry.setAttribute("aSelf", take(selves, 4));
      geometry.instanceCount = chosen.length;
      return { geometry, chosen, take };
    };
    const bodies = dress(personShape, () => true);
    ["aShirt", "aSkin", "aHair"].forEach((name, slot) => bodies.geometry.setAttribute(name, bodies.take(dyes[slot], 3)));
    crowd.geometry.dispose();
    crowd.geometry = bodies.geometry;
    const sheets = dress(cardShape, (person) => person.block);
    sheets.geometry.setAttribute("aFace", new THREE.InstancedBufferAttribute(new Float32Array(sheets.chosen.length * 2), 2));
    cards.geometry.dispose();
    cards.geometry = sheets.geometry;
  };

  const deal = (code: Code) => {
    if (code.size !== size) {
      size = code.size;
      build();
    }
    const faces = cards.geometry.getAttribute("aFace") as THREE.InstancedBufferAttribute;
    const block = size + 6;
    for (let i = 0; i < faces.count; i++) {
      const col = (i % block) - 3;
      const row = block - 1 - Math.floor(i / block) - 3;
      const inside = col >= 0 && row >= 0 && col < size && row < size;
      faces.setXY(i, inside && code.dark[row * size + col] ? 0 : 1, (Math.floor(i / block) >> 1) % 2);
    }
    faces.needsUpdate = true;
  };

  const raise = () => {
    on = true;
    since = 0;
    shown = false;
    uniforms.uUp.value = still ? 99 : 0;
    uniforms.uDown.value = 0;
  };
  const lower = () => {
    on = false;
    since = 0;
    shown = false;
    uniforms.uDown.value = still ? 99 : 0;
  };

  return {
    scene,
    camera,
    setCode: (code) => {
      if (!size || still) deal(code);
      else if (on) {
        next = code;
        since = 0;
        shown = false;
        uniforms.uDown.value = 0;
      } else if (uniforms.uDown.value > 0 && uniforms.uDown.value < longest) next = code;
      else deal(code);
    },
    act: (value) => {
      if (value) raise();
      else lower();
    },
    press: () => {
      tilt.held = true;
    },
    drag: (dx, dy) => {
      tilt.yaw = clamp(tilt.yaw - dx * 0.004, -0.9, 0.9);
      tilt.pitch = clamp(tilt.pitch + dy * 0.003, -0.5, 0.5);
    },
    release: () => {
      tilt.held = false;
    },
    update: (dt, view) => {
      time += dt;
      since += dt;
      uniforms.uTime.value = still ? 0 : time;
      uniforms.uCheer.value = damp(uniforms.uCheer.value, on ? 0 : 1, 2, dt);
      if (next) {
        uniforms.uDown.value += dt * 1.6;
        if (uniforms.uDown.value > longest) {
          deal(next);
          next = null;
          if (on) raise();
        }
      } else if (on) uniforms.uUp.value += dt;
      else if (uniforms.uUp.value > 0) {
        uniforms.uDown.value += dt * 1.4;
        if (uniforms.uDown.value > longest) uniforms.uUp.value = uniforms.uDown.value = 0;
      }
      if (thumbnail && since > (on ? 8.5 : 4.5)) {
        if (on) lower();
        else raise();
      }

      const climbing = on && since > (still ? 0 : 1.1);
      rise = still ? (on ? 1 : 0) : clamp(rise + (climbing || (on && rise > 0) ? dt / 3.6 : on ? 0 : -dt / 3), 0, 1);
      if (!tilt.held) {
        tilt.yaw = damp(tilt.yaw, 0, 3, dt);
        tilt.pitch = damp(tilt.pitch, 0, 3, dt);
      }
      const k = smoother(rise);
      const { full, nudge } = framing(size + 1, view);
      const aspect = view.width / view.height;
      const middle = (size + 5) / 2;
      const square = Math.atan2(RUN, STEP);
      const sway = still ? 0 : Math.sin(time * 0.15) * 0.05 * (1 - k);
      target.set(lerp(-size * 0.14, 0, k), lerp(size * 0.17, middle * STEP + Number(CARD.y) - nudge * Math.cos(square), k), lerp(-size * 0.12, -middle * RUN + Number(CARD.z) + nudge * Math.sin(square), k));
      const pitch = clamp(lerp(0.3, square, k) + tilt.pitch, 0.06, 1.3);
      aim(camera, target, pitch, lerp(0.55, 0, k) + tilt.yaw + sway, full * lerp(aspect < 1 ? 0.42 : thumbnail ? 0.36 : 0.44, 1, k), lerp(30, 9, k), aspect);

      if (on && !next && !shown && rise === 1 && (still || uniforms.uUp.value > longest)) {
        shown = true;
        report(true, true);
      }
    },
    dispose: () => {
      meshes.forEach((mesh) => mesh.geometry.dispose());
      [personShape, cardShape, personMaterial, cardMaterial, concrete, adMaterial, flagMaterial, ad].forEach((thing) => thing.dispose());
    },
  };
}

export function StadiumQr({ thumbnail = false }: { thumbnail?: boolean }) {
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
        background: "#cfe2ee",
        ...(thumbnail
          ? { maxWidth: "28rem", marginInline: "auto", aspectRatio: "16 / 9", pointerEvents: "none", borderRadius: 12 }
          : { minHeight: "34rem" }),
      }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={on ? "A stadium crowd holding up cards that form a QR code" : "A stadium crowd sitting with cards on their laps"}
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
                  "Everyone has a card on their lap"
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
              {on ? "Cards down" : "Start the wave"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
