"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

const SIDES = [
  { x: 1, z: 0, steps: 6 },
  { x: 0, z: 1, steps: 6 },
  { x: -1, z: 0, steps: 4 },
  { x: 0, z: -1, steps: 4 },
];
const COUNT = 20;
const SLOPE = 1.6;
const LOOP = new THREE.Vector3(2, 2 * SLOPE, 2);
const RISE = LOOP.y / COUNT;
const WALL = 6.5;
const AZIMUTH = Math.PI / 4;
const ELEVATION = Math.atan(SLOPE / Math.SQRT2);
const TARGET = new THREE.Vector3(3.7, 0.85, 2.8);
const HOP_SECONDS = 0.5;
const HOP_HEIGHT = 0.85;
const BALL = 0.27;
const STILL = 7.4;

const STEPS = SIDES.flatMap((side) => Array.from({ length: side.steps }, () => side)).reduce<
  { at: THREE.Vector3; dir: THREE.Vector2 }[]
>((steps, side) => {
  const last = steps.at(-1);
  const at = last
    ? new THREE.Vector3(last.at.x + last.dir.x, last.at.y + RISE, last.at.z + last.dir.y)
    : new THREE.Vector3();
  return [...steps, { at, dir: new THREE.Vector2(side.x, side.z) }];
}, []);

type Shape = "box" | "ball" | "tube" | "cone" | "leaf";
type Prop = {
  shape: Shape;
  step: number;
  at: [number, number, number];
  size: [number, number, number];
  turn?: [number, number, number];
  color: string;
  kind?: number;
};

const LAMP = 1;
const CLOUD = 2;
const OUTSIDE = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
const LEAVES = ["#3f7a63", "#57936a", "#2f6358", "#7aa968"];
const PETALS = ["#ffd166", "#fff1dc", "#ff8fa3"];

function sideOf(step: number) {
  return step < 6 ? 0 : step < 12 ? 1 : step < 16 ? 2 : 3;
}

function noise(seed: number) {
  const value = Math.sin(seed * 91.7 + 17.3) * 43758.5453;
  return value - Math.floor(value);
}

function furnish() {
  const props: Prop[] = [];
  const add = (prop: Prop) => props.push(prop);

  for (let i = 0; i < COUNT; i++) {
    const side = sideOf(i);
    const [ox, oz] = OUTSIDE[side];
    const { dir } = STEPS[i];
    const first = i === 0 || sideOf(i - 1) !== side;
    const fence = (dx: number, dz: number, nx: number, nz: number, from: number, to: number) => {
      const slope = Math.atan(RISE);
      const middle = (from + to) / 2;
      const long = (to - from) / Math.cos(slope);
      for (const [height, thick] of [
        [0.33, 0.036],
        [0.17, 0.018],
      ]) {
        add({
          shape: "box",
          step: i,
          at: [nx * 0.43 + dx * middle, height + middle * RISE, nz * 0.43 + dz * middle],
          size: [dx ? long : thick, thick, dz ? long : thick],
          turn: dx ? [0, 0, slope * dx] : [-slope * dz, 0, 0],
          color: height > 0.2 ? "#8d4666" : "#74395a",
        });
      }
      for (const post of [-0.25, 0.25]) {
        const tall = 0.35 + post * RISE;
        const x = nx * 0.43 + dx * post;
        const z = nz * 0.43 + dz * post;
        add({ shape: "tube", step: i, at: [x, tall / 2, z], size: [0.034, tall, 0.034], color: "#74395a" });
        add({ shape: "ball", step: i, at: [x, tall + 0.02, z], size: [0.062, 0.062, 0.062], color: "#f4b660" });
      }
    };
    fence(dir.x, dir.y, ox, oz, first ? -0.42 : -0.5, 0.5);
    if (first) {
      const before = (side + 3) % 4;
      const [bx, bz] = OUTSIDE[before];
      fence(SIDES[before].x, SIDES[before].z, bx, bz, -0.5, 0.42);
    }

    const faces = side % 2 ? [[1, 0]] : [[0, 1]];
    if (i === 12) faces.push([1, 0]);
    for (const [fx, fz] of faces) {
      const wall = (across: number, y: number, out: number): [number, number, number] => [
        fx ? 0.5 + out : across,
        y,
        fz ? 0.5 + out : -across,
      ];
      const slab = (wide: number, tall: number, deep: number): [number, number, number] =>
        fx ? [deep, tall, wide] : [wide, tall, deep];
      add({ shape: "box", step: i, at: wall(0, -0.05, 0.02), size: slab(1, 0.1, 0.07), color: "#ffd9bd" });
      for (let tooth = 0; tooth < 5; tooth++) {
        add({
          shape: "box",
          step: i,
          at: wall(-0.4 + tooth * 0.2, -0.135, 0.015),
          size: slab(0.08, 0.07, 0.05),
          color: "#f0b49f",
        });
      }

      if (i % 4 === 1) {
        add({ shape: "box", step: i, at: wall(0, -1.62, 0.09), size: slab(0.46, 0.1, 0.17), color: "#a14f52" });
        for (let leaf = 0; leaf < 34; leaf++) {
          const seed = i * 31 + leaf;
          const petal = leaf % 4 === 0;
          const size = petal ? 0.055 : 0.09 + noise(seed) * 0.05;
          add({
            shape: petal ? "ball" : "leaf",
            step: i,
            at: wall(
              -0.21 + noise(seed + 2) * 0.42,
              -1.57 + noise(seed + 5) * 0.12 + (petal ? 0.05 : 0),
              0.03 + noise(seed + 9) * 0.14,
            ),
            size: petal ? [size, size, size] : [size, size * 1.3, size * 0.5],
            turn: [noise(seed + 1) * 6, noise(seed + 4) * 6, noise(seed + 6) * 6],
            color: petal ? PETALS[(leaf / 4) % 3] : LEAVES[(leaf + i) % 4],
          });
        }
      }
      if (i % 4 === 3) {
        for (let stripe = 0; stripe < 5; stripe++) {
          add({
            shape: "box",
            step: i,
            at: wall(-0.2 + stripe * 0.1, -0.9, 0.12),
            size: slab(0.1, 0.02, 0.27),
            turn: fx ? [0, 0, -0.55] : [0.55, 0, 0],
            color: stripe % 2 ? "#fff0dc" : "#2f7f88",
          });
        }
        add({ shape: "box", step: i, at: wall(0, -1.58, 0.05), size: slab(0.44, 0.05, 0.1), color: "#f0b49f" });
      }
      if (i === 2 || i === 8 || i === 14 || i === 18) {
        for (let strand = 0; strand < 9; strand++) {
          const across = -0.42 + strand * 0.105;
          const reach = 9 + Math.floor(noise(i * 7 + strand) * 20);
          for (let leaf = 0; leaf < reach; leaf++) {
            const seed = i * 53 + strand * 37 + leaf;
            const size = 0.125 * (1 - (leaf / reach) * 0.5) * (0.8 + noise(seed + 11) * 0.4);
            const sway = Math.sin(leaf * 0.32 + strand) * 0.03;
            add({
              shape: "leaf",
              step: i,
              at: wall(across + sway + (noise(seed) - 0.5) * 0.1, 0.05 - leaf * 0.05, 0.05 + noise(seed + 3) * 0.06),
              size: [size, size * 1.25, size * 0.4],
              turn: [noise(seed + 1) * 1.6 - 0.8, (fx ? 1.57 : 0) + noise(seed + 2) * 1.6 - 0.8, noise(seed + 7) * 3 - 1.5],
              color: LEAVES[Math.floor(noise(seed + 8) * 4)],
            });
          }
        }
      }
      if (i === 10 || i === 4) {
        add({ shape: "tube", step: i, at: wall(0, -0.34, 0.08), size: [0.03, 0.03, 0.03], color: "#f4b660" });
        add({ shape: "box", step: i, at: wall(0, -0.36, 0.08), size: slab(0.44, 0.03, 0.03), color: "#f4b660" });
        add({ shape: "box", step: i, at: wall(0, -0.92, 0.07), size: slab(0.34, 1.1, 0.016), color: "#2f7f88" });
        add({ shape: "box", step: i, at: wall(0, -1.4, 0.072), size: slab(0.34, 0.06, 0.02), color: "#f4b660" });
        add({ shape: "ball", step: i, at: wall(0, -0.85, 0.075), size: slab(0.19, 0.19, 0.03), color: "#ffe0a0" });
      }
    }

    if (i === 3 || i === 9 || i === 17) {
      const px = ox * 0.3 + dir.x * 0.3;
      const pz = oz * 0.3 + dir.y * 0.3;
      add({ shape: "tube", step: i, at: [px, 0.08, pz], size: [0.2, 0.16, 0.2], color: "#c4604f" });
      add({ shape: "tube", step: i, at: [px, 0.165, pz], size: [0.23, 0.035, 0.23], color: "#e08066" });
      add({ shape: "cone", step: i, at: [px, 0.36, pz], size: [0.25, 0.38, 0.25], color: "#3f7a63" });
      add({ shape: "cone", step: i, at: [px, 0.54, pz], size: [0.18, 0.3, 0.18], color: "#57936a" });
    }
  }

  const corners = [
    [0, -1, -1],
    [6, 1, -1],
    [12, 1, 1],
    [16, -1, 1],
  ];
  for (const [step, sx, sz] of corners) {
    const x = sx * 0.4;
    const z = sz * 0.4;
    add({ shape: "tube", step, at: [x, 0.05, z], size: [0.15, 0.1, 0.15], color: "#6b3253" });
    add({ shape: "tube", step, at: [x, 0.45, z], size: [0.05, 0.8, 0.05], color: "#6b3253" });
    add({ shape: "tube", step, at: [x, 0.86, z], size: [0.15, 0.03, 0.15], color: "#6b3253" });
    add({ shape: "ball", step, at: [x, 0.98, z], size: [0.2, 0.23, 0.2], color: "#ffe6a3", kind: LAMP });
    add({ shape: "cone", step, at: [x, 1.12, z], size: [0.13, 0.08, 0.13], color: "#6b3253" });
  }

  const banks = [
    [6, 1.5, -4.0, -0.5],
    [9, 1.7, -4.5, 0.2],
    [12, 1.6, -4.1, 1.5],
    [15, -0.2, -4.4, 1.8],
    [16, -1.1, -3.7, 1.1],
  ];
  banks.forEach(([step, x, y, z], bank) => {
    for (let puff = 0; puff < 6; puff++) {
      const seed = bank * 19 + puff;
      const size = 0.7 + noise(seed) * 0.75;
      const across = (puff - 2.5) * 0.5;
      add({
        shape: "ball",
        step,
        at: [x + across, y + noise(seed + 4) * 0.35 - Math.abs(across) * 0.16, z - across],
        size: [size, size * 0.66, size],
        color: "#ffe1c9",
        kind: CLOUD,
      });
    }
  });
  return props;
}

const SKY = `
  uniform vec2 uResolution;
  vec3 sky(vec2 frag) {
    vec2 uv = frag / uResolution;
    vec3 low = vec3(0.985, 0.735, 0.600);
    vec3 mid = vec3(0.910, 0.480, 0.510);
    vec3 high = vec3(0.330, 0.200, 0.440);
    vec3 color = mix(low, mid, smoothstep(0.0, 0.5, uv.y));
    color = mix(color, high, smoothstep(0.42, 1.05, uv.y));
    vec2 p = (frag - uResolution * vec2(0.5, 0.63)) / min(uResolution.x, uResolution.y);
    float d = length(p);
    float pixel = 1.5 / min(uResolution.x, uResolution.y);
    color = mix(color, vec3(1.0, 0.800, 0.620), exp(-max(d - 0.3, 0.0) * 5.0) * 0.42);
    color = mix(color, mix(vec3(1.0, 0.700, 0.520), vec3(1.0, 0.905, 0.720), smoothstep(-0.3, 0.3, p.y)), 1.0 - smoothstep(0.3 - pixel, 0.3 + pixel, d));
    float grain = fract(sin(dot(frag, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    return color + grain / 160.0;
  }
`;

const SKY_VERTEX = `
  void main() {
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;

const SKY_FRAGMENT = `
  uniform float uTime;
  ${SKY}
  float bird(vec2 p, float beat) {
    float wing = abs(p.x);
    float bend = wing * (0.55 + 0.5 * beat) - wing * wing * 18.0;
    float thick = 0.0022 * (1.0 - smoothstep(0.0, 0.026, wing)) + 0.0006;
    float pixel = 1.0 / min(uResolution.x, uResolution.y);
    return (1.0 - smoothstep(thick, thick + pixel, abs(p.y - bend))) * step(wing, 0.026);
  }
  void main() {
    vec3 color = sky(gl_FragCoord.xy);
    float unit = min(uResolution.x, uResolution.y);
    vec2 p = (gl_FragCoord.xy - uResolution * vec2(0.5, 0.63)) / unit;

    vec2 cell = floor(gl_FragCoord.xy / unit * 26.0);
    vec2 spot = fract(gl_FragCoord.xy / unit * 26.0) - 0.5;
    float pick = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
    float star = step(0.86, pick) * smoothstep(0.075, 0.0, length(spot - (fract(pick * vec2(91.0, 53.0)) - 0.5) * 0.7));
    float height = smoothstep(0.66, 1.0, gl_FragCoord.y / uResolution.y) * smoothstep(0.36, 0.5, length(p));
    color += vec3(1.0, 0.880, 0.800) * star * height * (0.55 + 0.35 * sin(uTime * 1.3 + pick * 80.0));

    float across = mod(uTime * 0.028, 2.6) - 1.3;
    for (int i = 0; i < 7; i++) {
      float n = float(i);
      vec2 at = vec2(across - abs(n - 3.0) * 0.047, 0.2 + (n - 3.0) * 0.02 + sin(uTime * 0.7 + n) * 0.005);
      color = mix(color, vec3(0.360, 0.170, 0.360), bird(p - at, sin(uTime * 5.0 + n * 1.7)) * 0.85);
    }
    gl_FragColor = vec4(color, 1.0);
  }
`;

const STEP_VERTEX = `
  attribute vec3 aBall;
  attribute vec2 aDir;
  attribute float aGlow;
  attribute float aWindow;
  attribute float aSince;
  varying float vSince;
  varying vec3 vLocal;
  varying vec3 vFace;
  varying vec3 vBall;
  varying vec2 vDir;
  varying float vGlow;
  varying float vWindow;
  void main() {
    vLocal = position;
    vFace = normal;
    vBall = aBall;
    vDir = aDir;
    vGlow = aGlow;
    vWindow = aWindow;
    vSince = aSince;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const STEP_FRAGMENT = `
  ${SKY}
  varying vec3 vLocal;
  varying vec3 vFace;
  varying vec3 vBall;
  varying vec2 vDir;
  varying float vGlow;
  varying float vWindow;
  varying float vSince;

  float arch(vec2 p, float w, float h) {
    float body = max(abs(p.x) - w, abs(p.y + h * 0.5) - h * 0.5);
    return min(body, length(p) - w);
  }

  void main() {
    vec3 color;
    float depth = -vLocal.y;
    if (vFace.y > 0.5) {
      color = mix(vec3(1.0, 0.900, 0.790), vec3(1.0, 0.835, 0.715), vLocal.x * 0.5 + vLocal.z * 0.5 + 0.5);
      vec2 tile = abs(vLocal.xz);
      float inset = max(tile.x, tile.y);
      float fine = fwidth(inset);
      color *= 1.0 - 0.13 * (smoothstep(0.012 + fine, 0.012, abs(inset - 0.36)));
      float diamond = tile.x + tile.y;
      float mark = smoothstep(0.013 + fine * 1.4, 0.013, abs(diamond - 0.24));
      mark = max(mark, smoothstep(0.075 + fine, 0.075, diamond));
      color = mix(color, vec3(0.900, 0.560, 0.500), mark * 0.5);
      float back = dot(vLocal.xz, vDir);
      color = mix(color, vec3(0.870, 0.560, 0.540), smoothstep(0.12, 0.5, back) * 0.5);
      float lip = smoothstep(0.455, 0.47, -back);
      color = mix(color, vec3(1.0, 0.970, 0.900), lip);
      color = mix(color, vec3(1.0, 0.720, 0.270), vGlow * 0.78);
      float ring = length(vLocal.xz) - vSince * 0.75;
      color = mix(color, vec3(1.0, 0.985, 0.900), exp(-pow(ring / 0.035, 2.0)) * exp(-vSince * 4.0) * 0.9);
      vec2 rim = 0.5 - abs(vLocal.xz);
      color *= 1.0 - 0.1 * exp(-min(rim.x, rim.y) * 16.0);
      float reach = length(vLocal.xz - vBall.xz);
      float lift = clamp(vBall.y, 0.0, 1.4);
      float shade = 1.0 - smoothstep(0.04, 0.3 + lift * 0.26, reach);
      color = mix(color, vec3(0.500, 0.190, 0.350), shade * (0.72 - lift * 0.32) * step(-0.3, vBall.y));
    } else {
      bool right = abs(vFace.x) > 0.5;
      float u = right ? vLocal.z : vLocal.x;
      color = right ? vec3(0.500, 0.205, 0.400) : vec3(0.830, 0.395, 0.440);
      vec3 low = right ? vec3(0.730, 0.370, 0.450) : vec3(0.930, 0.560, 0.510);
      color = mix(color, low, smoothstep(0.0, 3.6, depth));
      color = mix(color * 1.12 + 0.05, color, smoothstep(0.045, 0.06, depth));
      vec2 brick = vec2(u * 3.0, depth / 0.165);
      float course = floor(brick.y);
      brick.x += mod(course, 2.0) * 0.5;
      vec2 joint = min(fract(brick), 1.0 - fract(brick)) * vec2(1.0 / 3.0, 0.165);
      float thin = fwidth(depth);
      float gap = 1.0 - smoothstep(0.005, 0.005 + thin, min(joint.x, joint.y));
      float tint = fract(sin(dot(vec2(mod(floor(brick.x), 3.0), course) + vDir * 3.7, vec2(41.3, 289.1))) * 9173.7);
      color *= 0.955 + tint * 0.1;
      color = mix(color, color * 0.8, gap * 0.55);
      vec2 p = vec2(u, 1.12 - depth);
      float pixel = fwidth(p.y) + 1e-5;
      float hole = 1.0 - smoothstep(-pixel, pixel, arch(p, 0.15, 0.42));
      float frame = 1.0 - smoothstep(-pixel, pixel, arch(p, 0.2, 0.46));
      vec3 inside = mix(vec3(0.300, 0.110, 0.290), vec3(1.0, 0.790, 0.420), smoothstep(0.02, 0.3, vGlow));
      color = mix(color, color * 1.14 + 0.03, frame * vWindow);
      float bars = min(abs(p.x), abs(p.y + 0.14));
      inside = mix(inside, vec3(0.620, 0.290, 0.360), 1.0 - smoothstep(0.009, 0.009 + pixel, bars));
      color = mix(color, inside, hole * vWindow);
      color = mix(color, vec3(1.0, 0.640, 0.330), vGlow * 0.3 * exp(-depth * 3.0));
      color = mix(color, sky(gl_FragCoord.xy), smoothstep(1.3, 4.6, depth));
    }
    gl_FragColor = vec4(color, 1.0);
  }
`;

const PROP_VERTEX = `
  attribute vec3 aColor;
  attribute float aKind;
  varying vec3 vColor;
  varying vec3 vFace;
  varying float vKind;
  void main() {
    vColor = aColor;
    vKind = aKind;
    mat3 turn = mat3(instanceMatrix);
    vec3 size = vec3(dot(turn[0], turn[0]), dot(turn[1], turn[1]), dot(turn[2], turn[2]));
    vFace = normalize(turn * (normal / size));
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const PROP_FRAGMENT = `
  ${SKY}
  varying vec3 vColor;
  varying vec3 vFace;
  varying float vKind;
  void main() {
    vec3 n = normalize(vFace);
    float light = n.y * 0.42 + n.z * 0.2 - n.x * 0.16 + 0.66;
    vec3 color = vColor * mix(vec3(0.500, 0.330, 0.520), vec3(1.06, 1.02, 0.98), clamp(light, 0.0, 1.0));
    if (vKind > 1.5) {
      color = mix(sky(gl_FragCoord.xy), vec3(1.0, 0.900, 0.815), smoothstep(-0.35, 1.0, n.y) * 0.8);
    } else if (vKind > 0.5) {
      color = vColor * 1.06;
    }
    gl_FragColor = vec4(color, 1.0);
  }
`;

const HALO_VERTEX = `
  varying vec2 vSpot;
  void main() {
    vSpot = position.xy * 2.0;
    vec4 center = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    gl_Position = projectionMatrix * (center + vec4(position.xy * 1.9, 0.4, 0.0));
  }
`;

const HALO_FRAGMENT = `
  varying vec2 vSpot;
  void main() {
    float fall = max(0.0, 1.0 - length(vSpot));
    gl_FragColor = vec4(1.0, 0.700, 0.360, fall * fall * fall * 0.62);
  }
`;

const BALL_VERTEX = `
  varying vec3 vSpot;
  varying vec3 vNormalView;
  void main() {
    vSpot = position;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BALL_FRAGMENT = `
  varying vec3 vSpot;
  varying vec3 vNormalView;
  void main() {
    vec3 n = normalize(vNormalView);
    float band = abs(vSpot.y);
    float pixel = fwidth(band);
    vec3 color = mix(vec3(1.0, 0.965, 0.900), vec3(0.160, 0.440, 0.520), smoothstep(0.3 - pixel, 0.3 + pixel, band));
    float light = dot(n, normalize(vec3(-0.45, 0.75, 0.5)));
    color *= mix(vec3(0.560, 0.380, 0.560), vec3(1.08, 1.04, 0.98), smoothstep(-0.55, 0.75, light));
    color += vec3(1.0, 0.500, 0.350) * pow(1.0 - max(n.z, 0.0), 3.0) * 0.3;
    color += pow(max(dot(n, normalize(vec3(-0.3, 0.55, 0.8))), 0.0), 60.0) * 0.75;
    gl_FragColor = vec4(color, 1.0);
  }
`;

function mod(value: number, size: number) {
  return ((value % size) + size) % size;
}

function createScene(canvas: HTMLCanvasElement, stage: HTMLElement, still: boolean) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
  const uResolution = { value: new THREE.Vector2(1, 1) };

  const skyGeometry = new THREE.PlaneGeometry(2, 2);
  const uTime = { value: still ? 40 : 0 };
  const skyMaterial = new THREE.ShaderMaterial({
    uniforms: { uResolution, uTime },
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });
  const backdrop = new THREE.Mesh(skyGeometry, skyMaterial);
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -1;
  scene.add(backdrop);

  const stepGeometry = new THREE.BoxGeometry(1, WALL, 1).translate(0, -WALL / 2, 0);
  const balls = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 3), 3);
  const glows = new THREE.InstancedBufferAttribute(new Float32Array(COUNT), 1);
  stepGeometry.setAttribute("aBall", balls);
  stepGeometry.setAttribute("aGlow", glows);
  const ages = new THREE.InstancedBufferAttribute(new Float32Array(COUNT), 1);
  stepGeometry.setAttribute("aSince", ages);
  stepGeometry.setAttribute(
    "aDir",
    new THREE.InstancedBufferAttribute(new Float32Array(STEPS.flatMap(({ dir }) => [dir.x, dir.y])), 2),
  );
  stepGeometry.setAttribute(
    "aWindow",
    new THREE.InstancedBufferAttribute(new Float32Array(STEPS.map((_, i) => (i % 2 ? 1 : 0))), 1),
  );
  const stepMaterial = new THREE.ShaderMaterial({
    uniforms: { uResolution },
    vertexShader: STEP_VERTEX,
    fragmentShader: STEP_FRAGMENT,
  });
  const stairs = new THREE.InstancedMesh(stepGeometry, stepMaterial, COUNT);
  stairs.frustumCulled = false;
  scene.add(stairs);

  const shapes: Record<Shape, THREE.BufferGeometry> = {
    box: new THREE.BoxGeometry(1, 1, 1),
    ball: new THREE.SphereGeometry(0.5, 14, 10),
    leaf: new THREE.OctahedronGeometry(0.5, 0),
    tube: new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
    cone: new THREE.ConeGeometry(0.5, 1, 14),
  };
  const propMaterial = new THREE.ShaderMaterial({
    uniforms: { uResolution },
    vertexShader: PROP_VERTEX,
    fragmentShader: PROP_FRAGMENT,
  });
  const furniture = furnish();
  const groups = (Object.keys(shapes) as Shape[]).map((shape) => {
    const items = furniture.filter((prop) => prop.shape === shape);
    const tint = new THREE.Color();
    const colors = items.flatMap(({ color }) => {
      const hex = tint.set(color).getHex(THREE.SRGBColorSpace);
      return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
    });
    const geometry = shapes[shape];
    geometry.setAttribute("aColor", new THREE.InstancedBufferAttribute(new Float32Array(colors), 3));
    geometry.setAttribute(
      "aKind",
      new THREE.InstancedBufferAttribute(new Float32Array(items.map(({ kind = 0 }) => kind)), 1),
    );
    const mesh = new THREE.InstancedMesh(geometry, propMaterial, items.length);
    mesh.frustumCulled = false;
    scene.add(mesh);
    const poses = items.map(({ step, at, size, turn: angles = [0, 0, 0] }) => {
      const pose = new THREE.Matrix4().compose(
        new THREE.Vector3(...at).add(STEPS[step].at),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...angles)),
        new THREE.Vector3(...size),
      );
      return { step, pose, y: pose.elements[13] };
    });
    poses.forEach(({ pose }, i) => mesh.setMatrixAt(i, pose));
    return { mesh, items, poses };
  });

  const haloGeometry = new THREE.PlaneGeometry(1, 1);
  const haloMaterial = new THREE.ShaderMaterial({
    vertexShader: HALO_VERTEX,
    fragmentShader: HALO_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const { kind, step, at } of furniture) {
    if (kind !== LAMP) continue;
    const halo = new THREE.Mesh(haloGeometry, haloMaterial);
    halo.position.set(...at).add(STEPS[step].at);
    halo.frustumCulled = false;
    scene.add(halo);
  }

  const ballGeometry = new THREE.SphereGeometry(1, 48, 32);
  const ballMaterial = new THREE.ShaderMaterial({
    vertexShader: BALL_VERTEX,
    fragmentShader: BALL_FRAGMENT,
  });
  const squash = new THREE.Group();
  const ball = new THREE.Mesh(ballGeometry, ballMaterial);
  squash.add(ball);
  scene.add(squash);

  const matrix = new THREE.Matrix4();
  const from = new THREE.Vector3();
  const spot = new THREE.Vector3();
  const near = new THREE.Vector3();
  const best = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const roll = new THREE.Quaternion();
  const dips = new Float32Array(COUNT);
  const turn = { x: 0, y: 0, vx: 0, vy: 0 };
  const drag = { id: -1, x: 0, y: 0 };
  let hops = still ? STILL : 0;
  let lastHops = hops;
  let last = 0;
  let frame = 0;
  let visible = true;

  function place() {
    const hop = Math.floor(hops);
    const t = hops - hop;
    const start = mod(-hop, COUNT);
    const end = mod(start - 1, COUNT);
    from.copy(STEPS[start].at);
    if (start === 0) from.add(LOOP);
    spot.lerpVectors(from, STEPS[end].at, t);
    const height = 4 * HOP_HEIGHT * t * (1 - t);
    const contact = Math.max(0, 1 - Math.min(t, 1 - t) / 0.13);
    const press = contact * contact * 0.26;
    const stretch = (1 - contact) * Math.abs(1 - 2 * t) * 0.09;
    const tall = 1 - press + stretch;
    const wide = 1 / Math.sqrt(tall);
    spot.y += height;
    squash.position.set(spot.x, spot.y + BALL * tall, spot.z);
    squash.scale.set(BALL * wide, BALL * tall, BALL * wide);
    const dir = STEPS[end].dir;
    axis.set(-dir.y, 0, dir.x);
    roll.setFromAxisAngle(axis, (hops - lastHops) * 1.9);
    ball.quaternion.premultiply(roll);
    lastHops = hops;

    for (let i = 0; i < COUNT; i++) {
      const { at } = STEPS[i];
      const since = mod(hops + i, COUNT);
      const dip = Math.exp(-since * 2.4) * Math.sin(since * 7) * 0.085;
      dips[i] = dip;
      ages.setX(i, since);
      const early = Math.max(0, (since - COUNT + 0.06) / 0.06);
      glows.setX(i, Math.max(Math.exp(-since * 0.55), early));
      best.set(9, 9, 9);
      for (let lap = -1; lap <= 1; lap++) {
        near.copy(LOOP).multiplyScalar(lap).add(spot).sub(at);
        if (Math.hypot(near.x, near.z) < Math.hypot(best.x, best.z)) best.copy(near);
      }
      balls.setXYZ(i, best.x, best.y, best.z);
      stairs.setMatrixAt(i, matrix.makeTranslation(at.x, at.y - dip, at.z));
    }
    for (const { mesh, items, poses } of groups) {
      for (let i = 0; i < poses.length; i++) {
        const { pose, step, y } = poses[i];
        pose.elements[13] =
          y - (items[i].kind === CLOUD ? Math.sin(hops * 0.35 + step) * 0.07 : dips[step]);
        mesh.setMatrixAt(i, pose);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    balls.needsUpdate = true;
    glows.needsUpdate = true;
    ages.needsUpdate = true;
    stairs.instanceMatrix.needsUpdate = true;
  }

  function draw() {
    const azimuth = AZIMUTH + turn.x;
    const elevation = THREE.MathUtils.clamp(ELEVATION + turn.y, 0.12, 1.45);
    camera.position.set(
      TARGET.x + 30 * Math.cos(elevation) * Math.sin(azimuth),
      TARGET.y + 30 * Math.sin(elevation),
      TARGET.z + 30 * Math.cos(elevation) * Math.cos(azimuth),
    );
    camera.lookAt(TARGET);
    renderer.render(scene, camera);
  }

  function tick(now: number) {
    const delta = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (!still) {
      hops += delta / HOP_SECONDS;
      uTime.value += delta;
    }
    if (drag.id < 0) {
      turn.vx += (-90 * turn.x - 13 * turn.vx) * delta;
      turn.vy += (-90 * turn.y - 13 * turn.vy) * delta;
      turn.x += turn.vx * delta;
      turn.y += turn.vy * delta;
    }
    place();
    draw();
    frame = requestAnimationFrame(tick);
  }

  function run() {
    cancelAnimationFrame(frame);
    if (!visible) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function resize() {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    renderer.getDrawingBufferSize(uResolution.value);
    const aspect = width / height;
    const tall = Math.max(9.2, 9.6 / aspect);
    camera.top = tall / 2;
    camera.bottom = -tall / 2;
    camera.right = (tall * aspect) / 2;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    draw();
  }

  function down(event: PointerEvent) {
    if (drag.id >= 0 || event.button) return;
    drag.id = event.pointerId;
    drag.x = event.clientX - turn.x * -160;
    drag.y = event.clientY - turn.y * 220;
    canvas.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent) {
    if (event.pointerId !== drag.id) return;
    turn.x = (event.clientX - drag.x) / -160;
    turn.y = THREE.MathUtils.clamp((event.clientY - drag.y) / 220, -0.7, 0.6);
  }

  function up(event: PointerEvent) {
    if (event.pointerId !== drag.id) return;
    drag.id = -1;
    turn.x = Math.atan2(Math.sin(turn.x), Math.cos(turn.x));
    turn.vx = 0;
    turn.vy = 0;
  }

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  const sizes = new ResizeObserver(resize);
  sizes.observe(stage);
  const views = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    run();
  });
  views.observe(stage);
  place();
  resize();
  run();

  return () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
    views.disconnect();
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    stairs.dispose();
    groups.forEach(({ mesh }) => mesh.dispose());
    [skyGeometry, stepGeometry, ballGeometry, haloGeometry, ...Object.values(shapes)].forEach((geometry) => geometry.dispose());
    [skyMaterial, stepMaterial, ballMaterial, propMaterial, haloMaterial].forEach((material) => material.dispose());
    renderer.dispose();
  };
}

export function EndlessStaircase({ thumbnail = false }: { thumbnail?: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    let stop = () => {};
    const start = () => {
      stop();
      stop = createScene(canvas, stage, query.matches);
    };
    start();
    query.addEventListener("change", start);
    return () => {
      query.removeEventListener("change", start);
      stop();
    };
  }, []);

  return (
    <div
      ref={stageRef}
      className={thumbnail ? "" : "craft-fill not-prose"}
      style={{
        position: "relative",
        width: "100%",
        overflow: "hidden",
        background: "#e87a82",
        ...(thumbnail
          ? { maxWidth: "28rem", marginInline: "auto", aspectRatio: "16 / 9", pointerEvents: "none", borderRadius: 12 }
          : { minHeight: "30rem" }),
      }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="A ball bouncing down a square staircase that always leads back to its own top"
        className={thumbnail ? "" : "cursor-grab active:cursor-grabbing"}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", touchAction: "pan-y" }}
      />
      {!thumbnail && (
        <p
          data-og-hide
          className="pointer-events-none absolute inset-x-0 bottom-5 text-center text-[13px] font-medium text-[#5b2350]"
        >
          Drag to see how it cheats
        </p>
      )}
    </div>
  );
}
