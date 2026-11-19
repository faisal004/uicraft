"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import * as THREE from "three";

// ── The escalator's path ─────────────────────────────────────────────────
// `s` is the distance along the escalator, measured on the floor plan. The steps run flat at both
// ends, curve into a 30° incline, and the belt always carries them back down (towards s = 0).
// Units are roughly metres. Real escalators run at about 0.5–0.75 m/s.
const SPEED = 0.65;
const STEP = 0.42;
const FLAT = 1;
const CURVE = 1;
const INCLINE = 4.2;
const SLOPE = Math.tan(Math.PI / 6);
const LENGTH = 2 * FLAT + 2 * CURVE + INCLINE;
const TOP = SLOPE * (CURVE + INCLINE);

function heightAt(s: number) {
  if (s <= FLAT) return 0;
  if (s <= FLAT + CURVE) return SLOPE * (s - FLAT) ** 2 / (2 * CURVE);
  if (s <= FLAT + CURVE + INCLINE) return SLOPE * (CURVE / 2 + s - FLAT - CURVE);
  if (s <= LENGTH - FLAT) {
    const u = s - FLAT - CURVE - INCLINE;
    return SLOPE * (CURVE / 2 + INCLINE + u - u * u / (2 * CURVE));
  }
  return TOP;
}

// ── The story ─────────────────────────────────────────────────────────────
// The climber starts at full effort (2.2× the belt) and tires until they stand still on a step.
const WALK_ON = 0.7;
const CLIMB = 11;
const EFFORT = 2.2;
const START = -0.5;
const CLIMB_END = SPEED * CLIMB * (EFFORT - 1 - EFFORT / 2.5);
const DRIFT = CLIMB_END / SPEED;
const STUMBLE = 0.6;
const T_CLIMB = WALK_ON;
const T_REST = T_CLIMB + CLIMB;
const T_STUMBLE = T_REST + DRIFT;
const T_LOOK = T_STUMBLE + STUMBLE;
// Round the loop up to a whole number of steps, so the belt lines up when the loop restarts.
const DURATION = Math.ceil((T_LOOK + 0.7) / (STEP / SPEED)) * (STEP / SPEED);

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = THREE.MathUtils.lerp;
const smooth = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

function storyAt(seconds: number) {
  const t = ((seconds % DURATION) + DURATION) % DURATION;
  let s = START;
  let stride = 0;
  let gait = 0;
  let bend = 0;
  let look = 0;
  let flail = 0;

  if (t < T_CLIMB) {
    const k = t / WALK_ON;
    s = mix(START, 0, k);
    stride = -START * k;
    gait = 0.55 * smooth(k * 3);
  } else if (t < T_REST) {
    const tau = t - T_CLIMB;
    const tired = (tau / CLIMB) ** 1.5;
    s = SPEED * (1.2 * tau - (EFFORT / 2.5) * tau * tired);
    stride = -START + SPEED * EFFORT * (tau - tau * tired / 2.5);
    gait = 0.55 + 0.45 * (1 - tired) * smooth(tau * 3) - 0.55 * smooth((tau - CLIMB + 0.5) / 0.5);
  } else if (t < T_STUMBLE) {
    const tau = t - T_REST;
    s = CLIMB_END - SPEED * tau;
    bend = smooth(tau / 0.5);
  } else if (t < T_LOOK) {
    // The comb plate pushes them off the bottom and they backpedal onto the floor.
    const k = (t - T_STUMBLE) / STUMBLE;
    s = START * (1 - (1 - k) ** 2);
    stride = -START * k;
    gait = Math.sin(Math.PI * k) * 0.6;
    bend = 1 - smooth(k * 1.6);
    flail = Math.sin(Math.PI * k);
  } else {
    const tau = t - T_LOOK;
    look = smooth(tau / 0.25) * (1 - smooth((tau - (DURATION - T_LOOK - 0.3)) / 0.3));
  }

  return {
    t,
    belt: t * SPEED,
    s,
    y: heightAt(s),
    stride,
    gait,
    bend,
    look,
    flail,
    backwards: t >= T_STUMBLE && t < T_LOOK,
    resting: t >= T_REST + 0.5 && t < T_STUMBLE,
  };
}

// ── Commuters on the up escalator ─────────────────────────────────────────
// They walk out of the lower corridor, stand still for the ride, and leave through the exit.
const LANE_DOWN = 0.8;
const LANE_UP = -0.8;
const WALK = 1.25;
type Point = [number, number, number];
const WAY_IN: Point[] = [[-1.7, 0, -4], [-1.7, 0, -2.3], [-1.1, 0, LANE_UP], [0, 0, LANE_UP]];
const WAY_OUT: Point[] = [[LENGTH, TOP, LANE_UP], [LENGTH + 1, TOP, LANE_UP], [LENGTH + 1.7, TOP, -2.4], [LENGTH + 1.7, TOP, -4]];
const RIDE = LENGTH / SPEED;
const RIDER_PERIOD = 2 * DURATION;

function pathLength(path: Point[]) {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += Math.hypot(path[i][0] - path[i - 1][0], path[i][2] - path[i - 1][2]);
  return total;
}

function pointOn(path: Point[], distance: number): Point {
  let left = Math.max(0, distance);
  for (let i = 1; i < path.length; i++) {
    const [ax, ay, az] = path[i - 1];
    const [bx, by, bz] = path[i];
    const length = Math.hypot(bx - ax, bz - az);
    if (left <= length || i === path.length - 1) {
      const k = Math.min(1, left / length);
      return [mix(ax, bx, k), mix(ay, by, k), mix(az, bz, k)];
    }
    left -= length;
  }
  return path[path.length - 1];
}

const IN_TIME = pathLength(WAY_IN) / WALK;
const OUT_TIME = pathLength(WAY_OUT) / WALK;

function riderAt(seconds: number, offset: number) {
  const tau = (((seconds + offset) % RIDER_PERIOD) + RIDER_PERIOD) % RIDER_PERIOD;
  const walking = (path: Point[], distance: number) => {
    const [x, y, z] = pointOn(path, distance);
    // Look a little ahead and behind so corners turn smoothly.
    const ahead = pointOn(path, distance + 0.3);
    const behind = pointOn(path, distance - 0.3);
    return { visible: true, riding: false, x, y, z, heading: Math.atan2(ahead[0] - behind[0], ahead[2] - behind[2]), stride: distance, gait: 0.5 };
  };
  if (tau < IN_TIME) return walking(WAY_IN, tau * WALK);
  if (tau < IN_TIME + RIDE) {
    const s = SPEED * (tau - IN_TIME);
    return { visible: true, riding: true, x: s, y: heightAt(s), z: LANE_UP, heading: Math.PI / 2, stride: 0, gait: 0 };
  }
  if (tau < IN_TIME + RIDE + OUT_TIME) return walking(WAY_OUT, (tau - IN_TIME - RIDE) * WALK);
  return { visible: false, riding: false, x: 0, y: 0, z: LANE_UP, heading: 0, stride: 0, gait: 0 };
}

// ── Scene ─────────────────────────────────────────────────────────────────
type Settings = {
  speed: number;
  zoom: number;
  pixel: number;
  glow: number;
  shadows: boolean;
};

const DEFAULTS: Settings = { speed: 1, zoom: 1, pixel: 1.65, glow: 1, shadows: true };

const MOMENTS = [
  ["Step on", 0],
  ["Running out of breath", T_CLIMB + CLIMB * 0.72],
  ["Catching breath", T_REST + 0.8],
  ["Back at the bottom", T_LOOK],
] as const;

type Paint = (ctx: CanvasRenderingContext2D) => void;
type Material = THREE.Material;
type Look = { top: number; bottom: number; shoes: number; skin: number; hair: number; long?: boolean; bag?: number; phone?: boolean };

function buildScene(host: HTMLDivElement, settings: Settings) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: "low-power" });
  renderer.setClearColor(0x10161f, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.style.cssText = "width:100%;height:100%;display:block;image-rendering:pixelated";
  host.append(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const target = new THREE.Vector3(LENGTH / 2 - 0.6, TOP / 2 + 0.5, 0);
  camera.position.copy(target).add(new THREE.Vector3(-17, 15, 25));
  camera.lookAt(target);

  scene.add(new THREE.HemisphereLight(0xe2e8f2, 0x4a4540, 1.05));
  const key = new THREE.DirectionalLight(0xfff3e2, 1.9);
  key.position.set(-5, 14, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -11, right: 11, top: 10, bottom: -10, near: 0.5, far: 40 });
  key.target.position.copy(target);
  scene.add(key, key.target);
  const lowLight = new THREE.PointLight(0xffe2bd, 14, 8, 2);
  lowLight.position.set(-1.8, 3.3, 0.6);
  const highLight = new THREE.PointLight(0xe4eeff, 12, 8, 2);
  highLight.position.set(LENGTH + 1.2, TOP + 2.7, 0);
  scene.add(lowLight, highLight);

  const cube = new THREE.BoxGeometry();
  const quad = new THREE.PlaneGeometry();
  const geometries = new Set<THREE.BufferGeometry>([cube, quad]);
  const materials = new Set<Material>();
  const textures = new Set<THREE.Texture>();
  const colors = new Map<number, Material>();

  function keep<T extends Material>(material: T) {
    materials.add(material);
    return material;
  }

  function lit(color: number) {
    let material = colors.get(color);
    if (!material) {
      material = keep(new THREE.MeshStandardMaterial({ color, roughness: 0.75 }));
      colors.set(color, material);
    }
    return material;
  }

  function box(parent: THREE.Object3D, material: number | Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    const part = new THREE.Mesh(cube, typeof material === "number" ? lit(material) : material);
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    part.castShadow = part.receiveShadow = true;
    parent.add(part);
    return part;
  }

  function paint(w: number, h: number, draw: Paint, repeatX = 1, repeatY = 1, mipmaps = false) {
    const surface = document.createElement("canvas");
    surface.width = w;
    surface.height = h;
    draw(surface.getContext("2d")!);
    const texture = new THREE.CanvasTexture(surface);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter;
    texture.generateMipmaps = mipmaps;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
    textures.add(texture);
    return texture;
  }

  function plane(material: Material, x: number, y: number, z: number, w: number, h: number, rotateX = 0, rotateY = 0) {
    const part = new THREE.Mesh(quad, material);
    part.position.set(x, y, z);
    part.scale.set(w, h, 1);
    part.rotation.set(rotateX, rotateY, 0);
    part.receiveShadow = true;
    scene.add(part);
    return part;
  }

  // A ribbon that follows the escalator's profile between two edges, each given as (y, z) for an s.
  type Edge = (s: number) => [number, number];
  function ribbon(material: Material, a: Edge, b: Edge, from = -0.7, to = LENGTH + 0.7, samples = 96) {
    const position: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= samples; i++) {
      const s = from + ((to - from) * i) / samples;
      const [ya, za] = a(s);
      const [yb, zb] = b(s);
      position.push(s, ya, za, s, yb, zb);
      uv.push(i / samples, 0, i / samples, 1);
      if (i < samples) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    geometries.add(geometry);
    const part = new THREE.Mesh(geometry, material);
    part.castShadow = part.receiveShadow = true;
    scene.add(part);
    return part;
  }

  let seed = 7;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const softSpot = paint(64, 64, (ctx) => {
    const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
    gradient.addColorStop(0, "rgba(255,240,215,.28)");
    gradient.addColorStop(0.45, "rgba(255,235,205,.12)");
    gradient.addColorStop(1, "rgba(255,230,200,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  });
  const pool = keep(new THREE.MeshBasicMaterial({ map: softSpot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));

  // ── Concourse ───────────────────────────────────────────────────────
  const WALL_Z = -3.2;
  const granite = paint(64, 64, (ctx) => {
    ctx.fillStyle = "#4a4b4e";
    ctx.fillRect(0, 0, 64, 64);
    const flecks = ["#57585c", "#3e3f42", "#616266", "#35363a", "#6d6c6a"];
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = flecks[Math.floor(random() * flecks.length)];
      ctx.fillRect(Math.floor(random() * 64), Math.floor(random() * 64), 1, 1);
    }
    ctx.fillStyle = "rgba(255,255,255,.05)";
    ctx.fillRect(2, 2, 60, 2);
    ctx.fillStyle = "#2c2d30";
    ctx.fillRect(0, 0, 64, 1);
    ctx.fillRect(0, 0, 1, 64);
  }, 14, 8);
  const floorMat = keep(new THREE.MeshStandardMaterial({ map: granite, roughness: 0.32, metalness: 0.05 }));
  plane(floorMat, -2.4, 0, 1.4, 16.8, 9.6, -Math.PI / 2);
  // Tactile warning strip at the foot of both escalators.
  const tactile = paint(16, 16, (ctx) => {
    ctx.fillStyle = "#c99a2e";
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = "#e8bd45";
    for (let y = 2; y < 16; y += 4) for (let x = 2; x < 16; x += 4) ctx.fillRect(x, y, 2, 2);
  }, 1, 6);
  plane(keep(new THREE.MeshStandardMaterial({ map: tactile, roughness: 0.7 })), -0.95, 0.004, 0, 0.4, 3.2, -Math.PI / 2);

  const panels = paint(64, 64, (ctx) => {
    ctx.fillStyle = "#cbc6bc";
    ctx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = random() > 0.5 ? "rgba(255,255,255,.08)" : "rgba(0,0,0,.05)";
      ctx.fillRect(Math.floor(random() * 64), Math.floor(random() * 64), 2, 1);
    }
    ctx.fillStyle = "#8f8a82";
    ctx.fillRect(0, 0, 64, 1);
    ctx.fillRect(0, 0, 1, 64);
  }, 14, 5);
  const wallMat = keep(new THREE.MeshStandardMaterial({ map: panels, roughness: 0.6 }));
  const wallTop = TOP + 3;
  const wallFrom = -9.5;
  const wallTo = LENGTH + 7;
  plane(wallMat, (wallFrom + wallTo) / 2, wallTop / 2, WALL_Z, wallTo - wallFrom, wallTop);
  box(scene, 0x34373c, (wallFrom + LENGTH) / 2, 0.06, WALL_Z + 0.02, LENGTH - wallFrom, 0.12, 0.04);
  box(scene, 0x34373c, (LENGTH + wallTo) / 2, TOP + 0.06, WALL_Z + 0.02, wallTo - LENGTH, 0.12, 0.04);

  // Corridor openings: people walk into the dark behind the wall plane and disappear.
  const dark = keep(new THREE.MeshBasicMaterial({ color: 0x07090c }));
  function doorway(x: number, floor: number, label: string, signColor: string) {
    plane(dark, x, floor + 1.2, WALL_Z + 0.006, 1.7, 2.4);
    for (const dx of [-0.9, 0.9]) box(scene, 0x8e9399, x + dx, floor + 1.22, WALL_Z + 0.03, 0.1, 2.44, 0.08);
    box(scene, 0x8e9399, x, floor + 2.46, WALL_Z + 0.03, 1.9, 0.1, 0.08);
    const sign = paint(160, 40, (ctx) => {
      ctx.fillStyle = signColor;
      ctx.fillRect(0, 0, 160, 40);
      ctx.fillStyle = "#f6f7f2";
      ctx.font = "bold 20px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(label, 80, 27);
    }, 1, 1, true);
    box(scene, 0x1d2126, x, floor + 2.85, WALL_Z + 0.05, 1.7, 0.46, 0.1);
    plane(keep(new THREE.MeshBasicMaterial({ map: sign })), x, floor + 2.85, WALL_Z + 0.105, 1.62, 0.4);
  }
  doorway(-1.7, 0, "← Platforms 1–2", "#1f4f8f");
  doorway(LENGTH + 1.7, TOP, "Exit · Street ↑", "#1f8a4c");

  // Two lit advert panels on the lower wall.
  const posters = [
    paint(64, 96, (ctx) => {
      const gradient = ctx.createLinearGradient(0, 0, 0, 96);
      gradient.addColorStop(0, "#1d6e86");
      gradient.addColorStop(1, "#2a2f6e");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 64, 96);
      ctx.fillStyle = "#f4f1e6";
      ctx.beginPath();
      ctx.arc(46, 22, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "bold 11px sans-serif";
      ctx.fillText("LAST", 6, 62);
      ctx.fillText("TRAIN", 6, 74);
      ctx.font = "9px sans-serif";
      ctx.fillText("00:40", 6, 88);
    }, 1, 1, true),
    paint(64, 96, (ctx) => {
      ctx.fillStyle = "#e6a447";
      ctx.fillRect(0, 0, 64, 96);
      ctx.fillStyle = "#5b2f1c";
      ctx.fillRect(18, 30, 26, 30);
      ctx.fillRect(44, 36, 8, 14);
      ctx.fillStyle = "#f6efe2";
      ctx.fillRect(16, 26, 30, 5);
      ctx.font = "bold 11px sans-serif";
      ctx.fillText("COFFEE", 8, 78);
      ctx.font = "9px sans-serif";
      ctx.fillText("LEVEL 1", 8, 90);
    }, 1, 1, true),
  ];
  posters.forEach((map, index) => {
    const x = -3.9 + index * 4.1;
    box(scene, 0x2a2d32, x, 1.5, WALL_Z + 0.05, 1.2, 1.7, 0.1);
    plane(keep(new THREE.MeshBasicMaterial({ map, color: 0xd8d8d8 })), x, 1.5, WALL_Z + 0.105, 1.06, 1.56);
  });

  // A column, a bin and the upper level.
  box(scene, 0xb9b3a8, -6.2, 2.2, 1.9, 0.7, 4.4, 0.7);
  box(scene, 0x3a3d42, -6.2, 0.08, 1.9, 0.74, 0.16, 0.74);
  box(scene, 0x5c6168, -3.0, 0.42, -2.85, 0.42, 0.84, 0.42);
  box(scene, 0x2b2e33, -3.0, 0.86, -2.85, 0.46, 0.05, 0.46);
  const upper = 7;
  box(scene, 0x8c877f, LENGTH + upper / 2, TOP / 2, 0.6, upper, TOP, 7.6);
  plane(floorMat, LENGTH + upper / 2, TOP + 0.002, 0.6, upper, 7.6, -Math.PI / 2);
  box(scene, 0x34373c, LENGTH + 0.01, 0.08, 0.6, 0.04, 0.16, 7.6);
  box(scene, 0xb2b6bb, LENGTH + 0.05, TOP + 0.02, 0.6, 0.12, 0.05, 7.6);
  const glass = keep(new THREE.MeshStandardMaterial({
    color: 0xb9dde2, transparent: true, opacity: 0.16, roughness: 0.08, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide,
  }));
  for (const [from, to] of [[WALL_Z, -1.7], [1.7, 4.4]]) {
    const pane = plane(glass, LENGTH + 0.12, TOP + 0.52, (from + to) / 2, to - from, 0.95, 0, Math.PI / 2);
    pane.castShadow = false;
    box(scene, 0xc4c8cc, LENGTH + 0.12, TOP + 1.02, (from + to) / 2, 0.06, 0.05, to - from);
  }
  // Hanging sign over the top of the escalators.
  const hanging = paint(192, 48, (ctx) => {
    ctx.fillStyle = "#1a2a44";
    ctx.fillRect(0, 0, 192, 48);
    ctx.fillStyle = "#f2c14e";
    ctx.fillRect(0, 44, 192, 4);
    ctx.fillStyle = "#f6f7f2";
    ctx.font = "bold 22px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("↑  Exit · Street level", 96, 31);
  }, 1, 1, true);
  const signX = LENGTH - 1.6;
  box(scene, 0x1a1d22, signX, TOP + 2.15, 0, 0.08, 0.52, 2.5);
  plane(keep(new THREE.MeshBasicMaterial({ map: hanging })), signX - 0.045, TOP + 2.15, 0, 2.4, 0.46, 0, -Math.PI / 2);
  for (const z of [-0.9, 0.9]) box(scene, 0x55595f, signX, TOP + 3.1, z, 0.03, 1.4, 0.03);

  for (const [x, z, y] of [[-2.4, 0.6, 0], [-6.4, -1.7, 0], [LENGTH + 1.4, -0.4, TOP], [2.4, 2.4, 0]]) {
    plane(pool, x, y + 0.012, z, 4.4, 4.4, -Math.PI / 2);
  }

  // ── Twin escalators ─────────────────────────────────────────────────
  const WIDTH = 1.0;
  const SKIRT = WIDTH / 2 + 0.04;
  const GLASS = SKIRT + 0.04;
  const RAIL = 1.0;
  const OUTER = 1.62;
  const steel = keep(new THREE.MeshStandardMaterial({ color: 0xaab0b6, roughness: 0.32, metalness: 0.6, side: THREE.DoubleSide }));
  const cladding = keep(new THREE.MeshStandardMaterial({ color: 0x8c9198, roughness: 0.42, metalness: 0.45, side: THREE.DoubleSide }));
  const brush = keep(new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.9, side: THREE.DoubleSide }));
  const led = keep(new THREE.MeshBasicMaterial({ color: 0x8fdcff, side: THREE.DoubleSide }));
  const combLight = keep(new THREE.MeshBasicMaterial({ color: 0x5ff2a0 }));
  const h = heightAt;

  for (const lane of [LANE_DOWN, LANE_UP]) {
    for (const side of [-1, 1]) {
      const z = lane + side * SKIRT;
      ribbon(steel, (s) => [h(s) - 0.95, z], (s) => [h(s) + 0.16, z]);
      ribbon(led, (s) => [h(s) + 0.02, z - side * 0.006], (s) => [h(s) + 0.05, z - side * 0.006], 0, LENGTH);
      // Skirt brushes stop feet and laces from sliding into the gap.
      ribbon(brush, (s) => [h(s) + 0.26, z - side * 0.006], (s) => [h(s) + 0.26, z - side * 0.08], 0.2, LENGTH - 0.2);
      ribbon(glass, (s) => [h(s) + 0.16, lane + side * GLASS], (s) => [h(s) + RAIL - 0.05, lane + side * GLASS]);
    }
    for (const [s, y] of [[0, 0], [LENGTH, TOP]]) {
      const inward = s === 0 ? 1 : -1;
      box(scene, 0x9aa0a7, s - inward * 0.32 + inward * STEP / 2, y + 0.025, lane, STEP + 0.66, 0.05, WIDTH + 0.08);
      box(scene, 0xe3b33a, s + inward * (STEP + 0.012), y + 0.032, lane, 0.04, 0.054, WIDTH);
      box(scene, combLight, s + inward * (STEP + 0.05), y + 0.004, lane, 0.03, 0.01, WIDTH - 0.04);
    }
  }
  // Centre decking between the two escalators, and the outer cladding.
  const deckEdge = LANE_DOWN - GLASS;
  ribbon(cladding, (s) => [h(s) + 0.16, -deckEdge], (s) => [h(s) + 0.16, deckEdge]);
  for (const side of [-1, 1]) {
    ribbon(cladding, (s) => [h(s) + 0.16, side * (LANE_DOWN + GLASS)], (s) => [h(s) + 0.16, side * OUTER]);
    ribbon(cladding, (s) => [h(s) + 0.16, side * OUTER], (s) => [h(s) - 1.05, side * OUTER]);
  }
  for (let s = 1.6; s < LENGTH - 1.4; s += 0.9) box(scene, 0x5d6168, s, h(s) + 0.2, 0, 0.06, 0.06, 0.06);

  // Handrails loop round at each end and run at belt speed, each in its escalator's direction.
  const handrailMarks = paint(16, 4, (ctx) => {
    ctx.fillStyle = "#16181b";
    ctx.fillRect(0, 0, 16, 4);
    ctx.fillStyle = "#2e3237";
    ctx.fillRect(0, 0, 2, 4);
  });
  const handrails: { map: THREE.Texture; direction: number }[] = [];
  for (const [lane, direction] of [[LANE_DOWN, 1], [LANE_UP, -1]]) {
    for (const side of [-1, 1]) {
      const points: THREE.Vector3[] = [];
      const radius = 0.2;
      const z = lane + side * GLASS;
      for (let a = 0; a < 6; a++) {
        const angle = 1.5 * Math.PI - (a / 6) * Math.PI;
        points.push(new THREE.Vector3(-0.7 + radius * Math.cos(angle), RAIL - radius + radius * Math.sin(angle), z));
      }
      for (let s = -0.7; s <= LENGTH + 0.7; s += 0.15) points.push(new THREE.Vector3(s, h(s) + RAIL, z));
      for (let a = 1; a <= 6; a++) {
        const angle = Math.PI / 2 - (a / 6) * Math.PI;
        points.push(new THREE.Vector3(LENGTH + 0.7 + radius * Math.cos(angle), TOP + RAIL - radius + radius * Math.sin(angle), z));
      }
      const curve = new THREE.CatmullRomCurve3(points);
      const geometry = new THREE.TubeGeometry(curve, 220, 0.045, 6, false);
      geometries.add(geometry);
      const map = handrailMarks.clone();
      map.repeat.set(Math.round(curve.getLength() / STEP), 1);
      textures.add(map);
      handrails.push({ map, direction });
      const rail = new THREE.Mesh(geometry, keep(new THREE.MeshStandardMaterial({ map, roughness: 0.35 })));
      rail.castShadow = true;
      scene.add(rail);
    }
  }

  // Steps: one instanced mesh per part and escalator, repositioned every frame.
  const COUNT = Math.ceil(LENGTH / STEP) + 2;
  const cleats = paint(16, 32, (ctx) => {
    ctx.fillStyle = "#979da4";
    ctx.fillRect(0, 0, 16, 32);
    ctx.fillStyle = "#5a6068";
    for (let y = 0; y < 32; y += 3) ctx.fillRect(0, y, 16, 1);
  });
  const treadMat = keep(new THREE.MeshStandardMaterial({ map: cleats, roughness: 0.4, metalness: 0.4 }));
  const riserMat = keep(new THREE.MeshStandardMaterial({ map: cleats, color: 0x8a8f96, roughness: 0.5, metalness: 0.3 }));
  const yellow = lit(0xe5b235);
  const lanes = [LANE_DOWN, LANE_UP].map((lane) => {
    const parts = {
      tread: new THREE.InstancedMesh(cube, treadMat, COUNT),
      riser: new THREE.InstancedMesh(cube, riserMat, COUNT),
      nose: new THREE.InstancedMesh(cube, yellow, COUNT),
      sides: new THREE.InstancedMesh(cube, yellow, COUNT * 2),
    };
    for (const part of Object.values(parts)) {
      part.castShadow = part.receiveShadow = true;
      part.frustumCulled = false;
      part.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(part);
    }
    return { lane, parts };
  });
  const placed = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const still = new THREE.Quaternion();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  function put(mesh: THREE.InstancedMesh, index: number, x: number, y: number, z: number, w: number, hgt: number, d: number) {
    mesh.setMatrixAt(index, placed.compose(at.set(x, y, z), still, size.set(w, hgt, d)));
  }
  function placeSteps({ lane, parts }: (typeof lanes)[number], shift: number) {
    const loop = COUNT * STEP;
    for (let i = 0; i < COUNT; i++) {
      const centre = ((((i * STEP + shift) % loop) + loop) % loop) - STEP / 2;
      if (centre < STEP / 2 || centre > LENGTH - STEP / 2) {
        for (const mesh of [parts.tread, parts.riser, parts.nose]) mesh.setMatrixAt(i, hidden);
        parts.sides.setMatrixAt(i * 2, hidden);
        parts.sides.setMatrixAt(i * 2 + 1, hidden);
        continue;
      }
      const top = h(centre);
      const rise = Math.max(0.012, top - h(centre - STEP));
      const front = centre - STEP / 2;
      put(parts.tread, i, centre, top - 0.03, lane, STEP - 0.02, 0.06, WIDTH);
      put(parts.riser, i, front + 0.012, top - rise / 2, lane, 0.024, rise, WIDTH - 0.02);
      put(parts.nose, i, front + 0.035, top + 0.002, lane, 0.05, 0.06, WIDTH + 0.002);
      put(parts.sides, i * 2, centre, top + 0.002, lane - WIDTH / 2 + 0.03, STEP - 0.02, 0.06, 0.05);
      put(parts.sides, i * 2 + 1, centre, top + 0.002, lane + WIDTH / 2 - 0.03, STEP - 0.02, 0.06, 0.05);
    }
    for (const mesh of Object.values(parts)) mesh.instanceMatrix.needsUpdate = true;
  }

  // ── People, at adult proportions (about 1.75 m) ──────────────────────
  function joint(parent: THREE.Object3D, x: number, y: number) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    parent.add(pivot);
    return pivot;
  }

  function person(look: Look) {
    const root = new THREE.Group();
    scene.add(root);
    const hips = joint(root, 0, 0.92);
    box(hips, look.bottom, 0, -0.02, 0, 0.32, 0.16, 0.2);
    const torso = joint(hips, 0, 0.04);
    box(torso, look.top, 0, 0.27, 0, 0.36, 0.5, 0.21);
    box(torso, look.top, 0, 0.5, 0, 0.42, 0.1, 0.22);
    if (look.bag) {
      box(torso, look.bag, 0, 0.3, -0.17, 0.3, 0.4, 0.14);
      for (const x of [-0.12, 0.12]) box(torso, 0x1f2328, x, 0.36, 0.11, 0.04, 0.36, 0.02);
    }
    box(torso, look.skin, 0, 0.6, 0, 0.09, 0.08, 0.09);
    const head = joint(torso, 0, 0.63);
    box(head, look.skin, 0, 0.12, 0.01, 0.19, 0.23, 0.21);
    box(head, look.skin, 0, 0.1, 0.12, 0.04, 0.05, 0.03);
    box(head, look.hair, 0, 0.23, -0.01, 0.21, 0.07, 0.23);
    box(head, look.hair, 0, 0.15, -0.1, 0.21, 0.16, 0.05);
    if (look.long) box(head, look.hair, 0, 0.0, -0.11, 0.22, 0.32, 0.06);
    for (const x of [-0.045, 0.045]) box(head, 0x1a1412, x, 0.14, 0.115, 0.03, 0.02, 0.01);
    const mouth = box(head, 0x5b3229, 0, 0.05, 0.115, 0.05, 0.015, 0.01);
    const limbs = [-1, 1].map((side) => {
      const thigh = joint(hips, side * 0.09, -0.04);
      box(thigh, look.bottom, 0, -0.22, 0, 0.14, 0.46, 0.16);
      const shin = joint(thigh, 0, -0.44);
      box(shin, look.bottom, 0, -0.2, 0, 0.12, 0.42, 0.13);
      const foot = joint(shin, 0, -0.42);
      box(foot, look.shoes, 0, -0.03, 0.05, 0.11, 0.07, 0.26);
      box(foot, 0x2a2d31, 0, -0.065, 0.05, 0.115, 0.015, 0.265);
      const arm = joint(torso, side * 0.24, 0.5);
      box(arm, look.top, 0, -0.14, 0, 0.1, 0.3, 0.11);
      const forearm = joint(arm, 0, -0.28);
      box(forearm, look.top, 0, -0.11, 0, 0.09, 0.24, 0.1);
      box(forearm, look.skin, 0, -0.27, 0, 0.08, 0.09, 0.08);
      return { side, thigh, shin, foot, arm, forearm };
    });
    if (look.phone) {
      box(limbs[1].forearm, 0x1b1d21, 0, -0.32, 0.04, 0.07, 0.13, 0.015);
      box(limbs[1].forearm, keep(new THREE.MeshBasicMaterial({ color: 0x9fd0ff })), 0, -0.32, 0.049, 0.055, 0.11, 0.004);
    }
    return { root, hips, torso, head, mouth, limbs };
  }
  type Person = ReturnType<typeof person>;

  // Shared posing: a walk/run cycle blended with the special poses each character needs.
  type Pose = { gait: number; phase: number; lean: number; bend?: number; look?: number; flail?: number; breath?: number; backwards?: boolean; climb?: boolean; rail?: boolean; phone?: boolean };
  function pose(p: Person, { gait, phase, lean, bend = 0, look = 0, flail = 0, breath = 0, backwards = false, climb = false, rail = false, phone = false }: Pose) {
    p.hips.position.y = 0.92 + Math.abs(Math.sin(phase)) * 0.05 * gait - 0.1 * bend;
    p.torso.rotation.x = lean * gait - 0.25 * flail + bend * (0.78 + 0.05 * breath) - 0.08 * look;
    p.head.rotation.x = -0.5 * bend - 0.4 * look + (phone ? 0.45 : 0);
    p.mouth.scale.y = 0.015 + 0.03 * bend * (0.5 + 0.5 * breath);
    for (const { side, thigh, shin, foot, arm, forearm } of p.limbs) {
      const swing = Math.sin(phase) * side * gait * (backwards ? -1 : 1);
      const knee = climb ? 0.3 * gait * (0.5 + 0.5 * Math.sin(phase * side)) : 0;
      thigh.rotation.x = 0.8 * swing - knee - 0.5 * bend;
      shin.rotation.x = Math.max(0, -1.05 * swing) + 0.6 * bend + knee * 1.2;
      foot.rotation.x = -thigh.rotation.x - shin.rotation.x;
      arm.rotation.x = -0.85 * swing * (1 - bend) - 0.5 * bend - 2.1 * flail + 0.25 * flail * Math.sin(phase * 3 * side);
      arm.rotation.z = 0;
      forearm.rotation.x = -0.45 * gait - 0.35 * bend - 0.3 * flail;
      if (rail && side < 0) {
        arm.rotation.set(-0.35, 0, -0.32);
        forearm.rotation.x = -0.35;
      }
      if (phone && side > 0) {
        arm.rotation.set(-0.25, 0, 0.12);
        forearm.rotation.x = -1.35;
      }
    }
  }

  const climber = person({ top: 0xd2553f, bottom: 0x34466a, shoes: 0xf1efe8, skin: 0xc98b66, hair: 0x2a1d17, bag: 0x2f3640 });
  const riders = [
    { body: person({ top: 0x2d3a52, bottom: 0x55595f, shoes: 0x1c1d20, skin: 0xb98466, hair: 0x17120f }), offset: 3.4, rail: true, phone: false },
    { body: person({ top: 0xc99a3c, bottom: 0x22252b, shoes: 0xe9e6de, skin: 0x8a5a3e, hair: 0x1a1210, long: true, phone: true }), offset: 3.4 + DURATION, rail: false, phone: true },
  ];

  // Breath puffs while the climber rests, always facing the camera.
  const puffMap = paint(16, 16, (ctx) => {
    const gradient = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
    gradient.addColorStop(0, "rgba(235,242,250,.6)");
    gradient.addColorStop(1, "rgba(235,242,250,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 16, 16);
  });
  const puffMat = keep(new THREE.MeshBasicMaterial({ map: puffMap, transparent: true, depthWrite: false }));
  const puffs = [0, 1].map(() => {
    const puff = new THREE.Mesh(quad, puffMat);
    puff.quaternion.copy(camera.quaternion);
    scene.add(puff);
    return puff;
  });
  const mouthAt = new THREE.Vector3();

  // ── Frame ───────────────────────────────────────────────────────────
  let currentTime = 0;
  let applied = { zoom: 0, pixel: 0, glow: -1 };
  function applySettings() {
    if (settings.zoom !== applied.zoom || settings.pixel !== applied.pixel) {
      applied = { ...applied, zoom: settings.zoom, pixel: settings.pixel };
      resize(false);
    }
    if (settings.glow !== applied.glow) {
      applied.glow = settings.glow;
      led.color.setHex(0x8fdcff).multiplyScalar(settings.glow);
      combLight.color.setHex(0x5ff2a0).multiplyScalar(settings.glow);
    }
    key.castShadow = settings.shadows;
  }

  function render(seconds: number) {
    currentTime = seconds;
    applySettings();
    const shot = storyAt(seconds);
    // The down escalator follows the story's loop; the up one just runs on real time.
    placeSteps(lanes[0], -shot.belt);
    placeSteps(lanes[1], seconds * SPEED);
    for (const { map, direction } of handrails) {
      const travel = direction > 0 ? shot.belt : seconds * SPEED;
      map.offset.x = (((direction * travel) / STEP) % 1 + 1) % 1;
    }

    climber.root.position.set(shot.s, shot.y, LANE_DOWN);
    climber.root.rotation.y = Math.PI / 2;
    pose(climber, {
      gait: shot.gait, phase: shot.stride * 5.4, lean: 0.32, bend: shot.bend, look: shot.look, flail: shot.flail,
      breath: Math.sin(shot.t * 5.2), backwards: shot.backwards, climb: shot.y > 0.02 && !shot.backwards,
    });

    for (const rider of riders) {
      const at = riderAt(seconds, rider.offset);
      rider.body.root.visible = at.visible;
      if (!at.visible) continue;
      rider.body.root.position.set(at.x, at.y, at.z);
      rider.body.root.rotation.y = at.heading;
      pose(rider.body, { gait: at.gait, phase: at.stride * 4.6, lean: 0.06, rail: at.riding && rider.rail, phone: rider.phone });
    }

    climber.root.updateMatrixWorld();
    climber.head.localToWorld(mouthAt.set(0, 0.06, 0.25));
    for (let i = 0; i < puffs.length; i++) {
      const life = (shot.t * 0.83 + i / 2) % 1;
      const show = shot.resting ? Math.sin(life * Math.PI) : 0;
      puffs[i].visible = show > 0.01;
      puffs[i].position.set(mouthAt.x + 0.3 * life, mouthAt.y + 0.1 * life, mouthAt.z);
      puffs[i].scale.setScalar(0.07 + 0.2 * life * show);
    }

    renderer.render(scene, camera);
  }

  function resize(draw = true) {
    const { clientWidth: w, clientHeight: hh } = host;
    if (!w || !hh) return;
    const aspect = w / hh;
    const view = Math.max(8, 12 / aspect) / settings.zoom;
    const pixel = settings.pixel * (w >= 700 ? 1 : 0.73);
    renderer.setSize(Math.round(w / pixel), Math.round(hh / pixel), false);
    camera.left = -view * aspect / 2;
    camera.right = view * aspect / 2;
    camera.top = view / 2;
    camera.bottom = -view / 2;
    camera.updateProjectionMatrix();
    if (draw) render(currentTime);
  }
  const observer = new ResizeObserver(() => resize());
  observer.observe(host);
  resize();

  return {
    render,
    dispose() {
      observer.disconnect();
      materials.forEach((material) => material.dispose());
      textures.forEach((texture) => texture.dispose());
      geometries.forEach((geometry) => geometry.dispose());
      for (const { parts } of lanes) for (const part of Object.values(parts)) part.dispose();
      key.shadow.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

export function AgainstTheEscalator() {
  const host = useRef<HTMLDivElement>(null);
  const paneHost = useRef<HTMLDivElement>(null);
  const toggle = useRef<(() => void) | null>(null);
  // One mutable settings object: Tweakpane edits it in place and the scene reads it every frame.
  const settings = useRef<Settings>({ ...DEFAULTS });
  const jump = useRef<((seconds: number) => void) | null>(null);
  const redraw = useRef<(() => void) | null>(null);
  const [status, setStatus] = useState<"playing" | "paused" | "unavailable">("playing");

  // Tweakpane builds DOM as soon as it loads, so import it on the client only.
  useEffect(() => {
    let dispose = () => {};
    let cancelled = false;
    import("tweakpane").then(({ Pane }) => {
      if (cancelled || !paneHost.current) return;
      const s = settings.current;
      const pane = new Pane({ container: paneHost.current, title: "Escalator", expanded: false });
      const story = pane.addFolder({ title: "Story" });
      story.addBinding(s, "speed", { label: "Speed", min: 0.25, max: 2, step: 0.05 });
      for (const [title, seconds] of MOMENTS) {
        story.addButton({ title }).on("click", () => jump.current?.(seconds));
      }
      const scene = pane.addFolder({ title: "Scene" });
      scene.addBinding(s, "glow", { label: "Skirt lights", min: 0, max: 2, step: 0.05 });
      scene.addBinding(s, "shadows", { label: "Shadows" });
      const view = pane.addFolder({ title: "View" });
      view.addBinding(s, "zoom", { label: "Zoom", min: 0.7, max: 1.8, step: 0.05 });
      view.addBinding(s, "pixel", { label: "Pixel size", min: 1, max: 4, step: 0.05 });
      pane.addButton({ title: "Reset" }).on("click", () => {
        Object.assign(s, DEFAULTS);
        pane.refresh();
        redraw.current?.();
      });
      pane.on("change", () => redraw.current?.());
      dispose = () => pane.dispose();
    });
    return () => {
      cancelled = true;
      dispose();
    };
  }, []);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let station: ReturnType<typeof buildScene>;
    try {
      station = buildScene(element, settings.current);
    } catch {
      const unavailable = requestAnimationFrame(() => setStatus("unavailable"));
      return () => cancelAnimationFrame(unavailable);
    }
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let paused = motion.matches;
    let visible = false;
    let time = paused ? T_REST + 0.8 : 0;
    let last = 0;
    let frame = 0;
    function tick(now: number) {
      if (last) time += (now - last) / 1000 * settings.current.speed;
      last = now;
      station.render(time);
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      last = 0;
      if (visible && !paused) frame = requestAnimationFrame(tick);
    }
    function setPaused(value: boolean) {
      paused = value;
      setStatus(paused ? "paused" : "playing");
      sync();
    }
    function onMotionChange() {
      setPaused(motion.matches);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      setStatus(paused ? "paused" : "playing");
      sync();
    });
    observer.observe(element);
    motion.addEventListener("change", onMotionChange);
    toggle.current = () => setPaused(!paused);
    station.render(time);
    jump.current = (seconds) => {
      time = seconds;
      station.render(time);
    };
    redraw.current = () => station.render(time);

    return () => {
      observer.disconnect();
      motion.removeEventListener("change", onMotionChange);
      cancelAnimationFrame(frame);
      toggle.current = null;
      jump.current = null;
      redraw.current = null;
      station.dispose();
    };
  }, []);

  return (
    <div className="craft-fill relative isolate w-full min-h-[min(30rem,75svh)] overflow-hidden bg-[#141b25]">
      <div
        ref={host}
        role="img"
        aria-label="Twin escalators in a metro concourse. Commuters ride the up escalator, one holding the handrail and one looking at a phone. On the down escalator, a person in an orange hoodie runs up against the steps, slows as they tire, stops to catch their breath with hands on knees, and is carried all the way back to the bottom. They look up and try again."
        className="absolute inset-0"
      />
      <div ref={paneHost} data-og-hide className="absolute top-3 right-3 z-10 w-64" />
      {status === "unavailable" ? (
        <div className="absolute inset-0 grid place-items-center text-sm text-stone-200">
          This scene needs WebGL.
        </div>
      ) : (
        <button
          type="button"
          data-og-hide
          onClick={() => toggle.current?.()}
          className="absolute right-4 bottom-4 min-h-11 rounded-sm border border-[#bec6bd]/45 bg-[#19232f]/95 px-3.5 font-mono text-xs text-[#f0dfbd] hover:bg-[#2b3947] sm:right-6 sm:bottom-6"
        >
          {status === "playing" ? "Pause scene" : "Play scene"}
        </button>
      )}
    </div>
  );
}

export function AgainstTheEscalatorThumbnail() {
  return (
    <Image
      src="/og/against-the-escalator.png"
      alt=""
      width={1200}
      height={630}
      unoptimized
      className="h-full w-full object-cover [image-rendering:pixelated]"
    />
  );
}
