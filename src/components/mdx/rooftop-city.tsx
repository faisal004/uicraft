"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

const EDGE = 5.6;
const TOWER = 0.78;
const SCALE = TOWER / EDGE;
const DROP = 4.6;
const QUARTER = Math.PI / 2;
const LOOP_SECONDS = 15;
const STILL = 0.12;
const LEVELS = [3, 2, 1, 0, -1];
const DISTANCE = 15.5;
const ELEVATION = 0.6;
const AIM = -3.05;
const AZIMUTH = 0.5;
const FOV = 36;

const BUILDING = 0;
const PLAIN = 1;
const LAMP = 2;
const TREE = 3;
const POOL = 4;
const SIGN = 5;
const GLOW = 6;
const WOOD = 7;
const CAR = 8;
const CABIN = 9;
const BLIMP = 10;

const CAR_GAP = 2;
const CAR_SPEED = 0.46;
const ROADS = [-5, -3, -1, 1, 3, 5];
const TRAFFIC = ROADS.flatMap((road, index) =>
  [0, 1].flatMap((vertical) =>
    [1, -1].flatMap((side) =>
      Array.from({ length: 6 }, (_, slot) => ({ road, vertical, side, slot, lane: index * 5 + vertical * 3 + (side > 0 ? 1 : 0) })),
    ),
  ),
);

type Box = { x: number; y: number; z: number; w: number; h: number; d: number; kind: number; seed: number };

function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function planCity() {
  const random = createRandom(41);
  const boxes: Box[] = [];
  const trees: Box[] = [];
  const tubes: Box[] = [];
  const cones: Box[] = [];
  const add = (x: number, y: number, z: number, w: number, h: number, d: number, kind: number) =>
    boxes.push({ x, y, z, w, h, d, kind, seed: random() });

  const tank = (x: number, y: number, z: number) => {
    for (const lx of [-1, 1]) for (const lz of [-1, 1]) add(x + lx * 0.045, y, z + lz * 0.045, 0.014, 0.1, 0.014, PLAIN);
    tubes.push({ x, y: y + 0.1, z, w: 0.17, h: 0.17, d: 0.17, kind: WOOD, seed: random() });
    cones.push({ x, y: y + 0.27, z, w: 0.19, h: 0.08, d: 0.19, kind: WOOD, seed: 0.1 });
  };

  const billboard = (x: number, y: number, z: number, wide: number) => {
    for (const leg of [-1, 1]) add(x + leg * wide * 0.36, y, z, 0.016, 0.13, 0.016, PLAIN);
    add(x, y + 0.12, z, wide, 0.26, 0.03, SIGN);
  };

  const dress = (x: number, y: number, z: number, w: number, d: number, tall: boolean) => {
    for (const side of [-1, 1]) {
      add(x + side * (w * 0.5 - 0.014), y, z, 0.028, 0.05, d, PLAIN);
      add(x, y, z + side * (d * 0.5 - 0.014), w - 0.056, 0.05, 0.028, PLAIN);
    }
    const feature = random();
    if (!tall && w > 1 && d > 1) {
      if (feature < 0.55) {
        add(x + 0.12, y, z + 0.16, 0.66, 0.035, 0.42, WOOD);
        add(x + 0.12, y + 0.004, z + 0.16, 0.54, 0.04, 0.3, POOL);
        for (let bed = 0; bed < 4; bed++) add(x - 0.12 + bed * 0.16, y, z - 0.18, 0.06, 0.03, 0.13, GLOW);
        tank(x - 0.42, y, z - 0.4);
        return;
      }
      tank(x + 0.38, y, z - 0.36);
      billboard(x - 0.1, y, z + 0.44, 0.7);
    } else if (!tall && w > 0.5 && feature < 0.4) {
      tank(x + w * 0.18, y, z - d * 0.2);
    } else if (!tall && w > 0.5 && feature < 0.6) {
      billboard(x, y, z + d * 0.32, w * 0.72);
    } else if (!tall && w > 0.5 && feature < 0.8) {
      for (let bush = 0; bush < 5; bush++) {
        trees.push({
          x: x - w * 0.34 + bush * w * 0.17,
          y: y + 0.05,
          z: z + d * 0.34,
          w: 0.1,
          h: 0.1,
          d: 0.1,
          kind: TREE,
          seed: random(),
        });
      }
    }
    const count = 1 + Math.floor(random() * 3);
    for (let i = 0; i < count; i++) {
      const size = 0.07 + random() * 0.1;
      add(
        x + (random() - 0.5) * (w - 0.24),
        y + 0.03,
        z + (random() - 0.5) * (d - 0.24),
        size,
        0.05 + random() * 0.1,
        size * (0.7 + random() * 0.6),
        PLAIN,
      );
    }
    if (tall) {
      const mast = 0.35 + random() * 0.4;
      add(x, y, z, 0.022, mast, 0.022, PLAIN);
      add(x, y + mast, z, 0.05, 0.05, 0.05, LAMP);
    }
  };

  const build = (x: number, z: number, w: number, d: number, height: number) => {
    const tiers = height > 1.7 ? 3 : height > 1.1 && random() < 0.6 ? 2 : 1;
    let y = 0;
    let width = w;
    let depth = d;
    for (let tier = 0; tier < tiers; tier++) {
      const share = tiers === 1 ? 1 : tier === 0 ? 0.55 : 0.45 / (tiers - 1);
      const tierHeight = height * share;
      add(x, y, z, width, tierHeight, depth, BUILDING);
      if (random() < 0.5 && tierHeight > 0.5) {
        const floors = Math.max(1, Math.floor(tierHeight / 0.165));
        for (let level = 2; level < floors; level += 2) {
          const at = y + (level * tierHeight) / floors - 0.012;
          for (const side of [-1, 1]) {
            add(x + side * (width * 0.5 + 0.02), at, z, 0.045, 0.02, depth * 0.42, PLAIN);
            add(x + side * (width * 0.5 + 0.039), at + 0.02, z, 0.007, 0.035, depth * 0.42, PLAIN);
          }
        }
      }
      y += height * share;
      if (tier < tiers - 1) {
        width *= 0.78;
        depth *= 0.78;
      }
    }
    dress(x, y, z, width, depth, height > 2);
  };

  for (let column = -2; column <= 2; column++) {
    for (let row = -2; row <= 2; row++) {
      for (const side of [-1, 1]) {
        for (const post of [-0.42, 0.42]) {
          for (const [px, pz, ax, az] of [
            [side * 0.8, post, side * 0.05, 0],
            [post, side * 0.8, 0, side * 0.05],
          ]) {
            const x = column * 2 + px;
            const z = row * 2 + pz;
            add(x, 0, z, 0.012, 0.2, 0.012, PLAIN);
            add(x + ax, 0.195, z + az, 0.03 + Math.abs(ax) * 1.4, 0.014, 0.03 + Math.abs(az) * 1.4, GLOW);
          }
        }
      }
    }
  }

  for (let column = -2; column <= 2; column++) {
    for (let row = -2; row <= 2; row++) {
      if (!column && !row) continue;
      const x = column * 2;
      const z = row * 2;
      const ring = Math.max(Math.abs(column), Math.abs(row));
      const park = (column === -1 && row === 1) || (column === 2 && row === -1);
      if (park) {
        for (let i = 0; i < 26; i++) {
          const size = 0.13 + random() * 0.14;
          const angle = random() * Math.PI * 2;
          const reach = 0.46 + random() * 0.24;
          trees.push({
            x: x + Math.cos(angle) * reach,
            y: size * 0.75,
            z: z + Math.sin(angle) * reach,
            w: size,
            h: size * 1.25,
            d: size,
            kind: TREE,
            seed: random(),
          });
        }
        continue;
      }
      add(x, 0, z + 0.74, 0.16, 0.035, 0.05, WOOD);
      add(x + 0.74, 0, z + 0.2, 0.05, 0.035, 0.16, WOOD);
      const reach = ring === 1 ? 1.35 + random() * 1.75 : 0.55 + random() * 1.5;
      const plan = random();
      if (plan < 0.3) {
        build(x, z, 1.22, 1.22, reach);
      } else if (plan < 0.62) {
        const across = random() < 0.5;
        for (const side of [-1, 1]) {
          build(
            x + (across ? side * 0.36 : 0),
            z + (across ? 0 : side * 0.36),
            across ? 0.6 : 1.32,
            across ? 1.32 : 0.6,
            reach * (0.55 + random() * 0.55),
          );
        }
      } else {
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            build(x + sx * 0.36, z + sz * 0.36, 0.6, 0.6, reach * (0.4 + random() * 0.65));
          }
        }
      }
      for (let i = 0; i < 4; i++) {
        const size = 0.09 + random() * 0.05;
        trees.push({
          x: x + (i % 2 ? 0.77 : -0.77),
          y: size * 0.9,
          z: z + (i < 2 ? 0.77 : -0.77),
          w: size,
          h: size * 1.3,
          d: size,
          kind: TREE,
          seed: random(),
        });
      }
    }
  }

  for (let band = 1; band < 6; band++) {
    add(0, band * 0.72, 0, TOWER * 2 + 0.05, 0.035, TOWER * 2 + 0.05, PLAIN);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      add(sx * TOWER, 0, sz * TOWER, 0.07, DROP * (1 - SCALE) - 0.03, 0.07, PLAIN);
    }
  }
  add(0, 0, 0, TOWER * 2, DROP * (1 - SCALE) - 0.012, TOWER * 2, BUILDING);
  for (const side of [-1, 1]) {
    add(side * (EDGE - 0.06), 0, 0, 0.12, 0.22, EDGE * 2, PLAIN);
    add(0, 0, side * (EDGE - 0.06), EDGE * 2 - 0.24, 0.22, 0.12, PLAIN);
    for (const other of [-1, 1]) add(side * (EDGE - 0.06), 0.22, other * (EDGE - 0.06), 0.12, 0.1, 0.12, LAMP);
  }
  return { boxes, trees, tubes, cones };
}

const SKY = `
  uniform vec2 uResolution;
  uniform float uTime;
  float skyHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float skyNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), f.x),
      mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + 1.0), f.x),
      f.y
    );
  }
  float cloud(vec2 p) {
    return skyNoise(p) * 0.55 + skyNoise(p * 2.1 + 7.0) * 0.28 + skyNoise(p * 4.3 + 19.0) * 0.17;
  }
  vec3 sky() {
    float unit = min(uResolution.x, uResolution.y);
    vec2 uv = gl_FragCoord.xy / uResolution;
    vec2 p = (gl_FragCoord.xy - uResolution * vec2(0.5, 0.75)) / unit;
    float pixel = 1.5 / unit;
    vec3 color = mix(vec3(0.120, 0.115, 0.290), vec3(0.520, 0.265, 0.430), smoothstep(0.1, 0.72, uv.y));
    color = mix(color, vec3(0.960, 0.520, 0.400), smoothstep(0.62, 1.12, uv.y));
    float d = length(p);
    color += vec3(0.420, 0.200, 0.110) * exp(-max(d - 0.2, 0.0) * 4.2);
    vec3 sun = mix(vec3(1.0, 0.470, 0.390), vec3(1.0, 0.850, 0.570), smoothstep(-0.19, 0.17, p.y));
    color = mix(color, sun, 1.0 - smoothstep(0.2 - pixel, 0.2 + pixel, d));
    if (uv.y > 0.42) {
      vec2 drift = vec2(p.x * 1.7 + uTime * 0.012, p.y * 9.0);
      float bank = smoothstep(0.5, 0.74, cloud(drift + 3.0)) * smoothstep(0.42, 0.6, uv.y);
      float lit = smoothstep(0.42, 0.78, cloud(drift + vec2(0.06, 0.55) + 3.0));
      vec3 puff = mix(vec3(1.0, 0.690, 0.520), vec3(0.560, 0.260, 0.420), lit);
      color = mix(color, puff, bank * 0.72);
    }
    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    return color + grain / 180.0;
  }
`;

const SKY_VERTEX = `
  void main() {
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;

const SKY_FRAGMENT = `
  ${SKY}
  void main() {
    gl_FragColor = vec4(sky(), 1.0);
  }
`;

const FOG = `
  ${SKY}
  varying float vFar;
  vec3 haze(vec3 color) {
    float amount = 1.0 - exp(-pow(max(vFar - 13.0, 0.0) / 46.0, 1.25));
    if (amount < 0.004) return color;
    return mix(color, sky(), amount);
  }
`;

const HASH = `
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
`;

const BLOCK_VERTEX = `
  attribute vec2 aInfo;
  uniform float uZoom;
  varying vec3 vSpot;
  varying vec3 vSize;
  varying vec3 vFace;
  varying float vKind;
  varying float vSeed;
  varying float vFar;
  varying float vHigh;
  void main() {
    vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    vSpot = position * vSize;
    vFace = normal;
    vKind = aInfo.x;
    vSeed = aInfo.y;
    vec4 local = instanceMatrix * vec4(position, 1.0);
    vHigh = local.y;
    vec4 view = modelViewMatrix * local;
    vFar = length(view.xyz) / uZoom;
    gl_Position = projectionMatrix * view;
  }
`;

const BLOCK_FRAGMENT = `
  ${FOG}
  ${HASH}
  varying vec3 vSpot;
  varying vec3 vSize;
  varying vec3 vFace;
  varying float vKind;
  varying float vSeed;
  varying float vHigh;

  void main() {
    vec3 n = normalize(vFace);
    vec3 tone = mix(vec3(0.085, 0.125, 0.235), vec3(0.200, 0.140, 0.285), fract(vSeed * 7.3));
    float facing = n.x * 0.62 + n.z * 0.3;
    vec3 color = tone * (0.78 + facing * 0.55);

    if (vKind > 9.5) {
      vec3 q = vSpot / vSize;
      float stripe = step(abs(q.y), 0.11);
      color = mix(vec3(0.960, 0.840, 0.720), vec3(0.900, 0.300, 0.300), stripe);
      color = mix(color, vec3(0.170, 0.440, 0.500), step(0.36, abs(q.z)));
      color *= 0.62 + 0.42 * n.y + 0.16 * n.x;
      color += vec3(0.300, 0.140, 0.080) * max(-n.y, 0.0);
    } else if (vKind > 8.5) {
      color = mix(vec3(0.060, 0.080, 0.150), vec3(0.420, 0.400, 0.520), step(0.5, n.y));
    } else if (vKind > 7.5) {
      vec3 paint = vSeed < 0.25 ? vec3(0.920, 0.700, 0.240) : vSeed < 0.5 ? vec3(0.780, 0.250, 0.220) : vSeed < 0.75 ? vec3(0.820, 0.800, 0.780) : vec3(0.200, 0.400, 0.520);
      color = paint * (0.5 + 0.35 * n.y + facing * 0.3);
      float lamps = step(0.02, abs(vSpot.x)) * step(vSpot.y, 0.05) * step(0.02, vSpot.y);
      if (n.z > 0.5) color = mix(color, vec3(1.0, 0.950, 0.800), lamps);
      if (n.z < -0.5) color = mix(color, vec3(1.0, 0.140, 0.120), lamps);
    } else if (vKind > 6.5) {
      float plank = step(0.12, fract((abs(n.x) > 0.5 ? vSpot.z : vSpot.x) * 34.0));
      color = mix(vec3(0.330, 0.175, 0.170), vec3(0.480, 0.265, 0.220), vSeed) * (0.72 + facing * 0.5 + 0.25 * n.y) * (0.82 + 0.18 * plank);
    } else if (vKind > 5.5) {
      color = vec3(1.0, 0.830, 0.560);
    } else if (vKind > 4.5) {
      color = vec3(0.070, 0.070, 0.130);
      if (abs(n.z) > 0.5) {
        vec2 q = vec2(vSpot.x / vSize.x + 0.5, vSpot.y / vSize.y);
        float inside = step(0.04, q.x) * step(q.x, 0.96) * step(0.09, q.y) * step(q.y, 0.91);
        float slide = floor(uTime * 0.25 + vSeed * 6.0);
        float pick = hash(vec2(slide, vSeed * 71.0));
        vec3 a = pick < 0.34 ? vec3(0.980, 0.300, 0.420) : pick < 0.67 ? vec3(0.150, 0.720, 0.740) : vec3(0.980, 0.640, 0.220);
        vec3 b = pick < 0.34 ? vec3(1.0, 0.800, 0.620) : pick < 0.67 ? vec3(0.880, 1.0, 0.920) : vec3(0.420, 0.150, 0.420);
        float disc = step(length((q - vec2(0.27, 0.5)) * vec2(vSize.x / vSize.y, 1.0)), 0.27);
        float words = step(0.5, q.x) * step(q.x, 0.9 - 0.18 * step(q.y, 0.45)) * step(0.45, fract(q.y * 3.6 + 0.1)) * step(0.2, q.y) * step(q.y, 0.8);
        color = mix(color, mix(a, b, max(disc, words)), inside);
      }
    } else if (vKind > 3.5) {
      float ripple = sin(vSpot.x * 46.0 + uTime * 1.6 + sin(vSpot.z * 38.0 - uTime)) * sin(vSpot.z * 52.0 + uTime * 1.1);
      color = vec3(0.120, 0.700, 0.760) + vec3(0.300, 0.300, 0.240) * smoothstep(0.35, 1.0, ripple);
    } else if (vKind > 2.5) {
      color = mix(vec3(0.050, 0.125, 0.180), vec3(0.150, 0.330, 0.310), n.y * 0.5 + 0.5) * (0.8 + vSeed * 0.4);
    } else if (vKind > 1.5) {
      color = vec3(1.0, 0.330, 0.260) * (0.75 + 0.35 * sin(uTime * 2.4 + vSeed * 40.0));
    } else if (n.y > 0.5) {
      color = tone * 1.3 + vec3(0.075, 0.060, 0.100);
      vec2 rim = vSize.xz * 0.5 - abs(vSpot.xz);
      float edge = min(rim.x, rim.y);
      if (vKind < 0.5) {
        float grainy = fwidth(vSpot.x) + fwidth(vSpot.z);
        float crisp = 1.0 - smoothstep(0.008, 0.035, grainy);
        vec2 sheet = abs(fract(vSpot.xz / 0.15 + vSeed * 9.0) - 0.5);
        float seam = smoothstep(0.46, 0.49, max(sheet.x, sheet.y));
        float worn = hash(floor(vSpot.xz / 0.15 + vSeed * 9.0) + floor(vSeed * 73.0));
        color *= 1.0 + crisp * ((worn - 0.5) * 0.2 - seam * 0.2);
        color *= 1.0 + crisp * (hash(floor(vSpot.xz * 130.0)) - 0.5) * 0.09;
        color *= 0.7 + 0.3 * smoothstep(0.02, 0.17, edge);
        color += vec3(0.250, 0.120, 0.090) * smoothstep(-0.7, 0.7, vSpot.x / vSize.x + vSpot.z / vSize.z) * 0.38;
        vec2 bulb = vSpot.xz - (vec2(fract(vSeed * 31.0), fract(vSeed * 57.0)) - 0.5) * vSize.xz * 0.6;
        color += vec3(1.0, 0.540, 0.220) * exp(-dot(bulb, bulb) * 42.0) * step(0.35, fract(vSeed * 5.1)) * 0.55;
        if (min(vSize.x, vSize.z) > 1.0 && fract(vSeed * 19.0) < 0.5 && vSize.y < 3.0) {
          vec2 pad = vSpot.xz - vec2(-0.26, 0.05);
          float circle = 1.0 - smoothstep(0.012, 0.012 + grainy, abs(length(pad) - 0.2));
          vec2 h = abs(pad);
          float letter = step(abs(h.x - 0.06), 0.014) * step(h.y, 0.1) + step(h.x, 0.06) * step(h.y, 0.014);
          color = mix(color, vec3(0.950, 0.760, 0.540), max(circle, min(letter, 1.0)) * 0.75);
        }
      }
      color += vec3(0.300, 0.190, 0.220) * step(0.3, min(vSize.x, vSize.z)) * (1.0 - smoothstep(0.018, 0.03, edge));
    } else if (vKind < 0.5) {
      bool side = abs(n.x) > 0.5;
      float width = side ? vSize.z : vSize.x;
      float along = (side ? vSpot.z : vSpot.x) + width * 0.5;
      float style = fract(vSeed * 13.7);
      vec2 module = style < 0.45 ? vec2(0.135, 0.165) : style < 0.72 ? vec2(0.3, 0.165) : vec2(0.1, 0.33);
      vec2 open = style < 0.45 ? vec2(0.27, 0.3) : style < 0.72 ? vec2(0.44, 0.26) : vec2(0.3, 0.43);
      if (vSize.y > 3.5) {
        module = vec2(0.135, 0.165);
        open = vec2(0.27, 0.3);
      }
      vec2 count = max(floor(vec2(width / module.x, vSize.y / module.y)), vec2(1.0));
      vec2 grid = vec2(along / width, vSpot.y / vSize.y) * count;
      vec2 cell = floor(grid);
      vec2 p = fract(grid) - 0.5;
      vec2 pixel = fwidth(grid);
      float blur = max(pixel.x, pixel.y);
      vec2 mask = 1.0 - smoothstep(open - pixel, open + pixel, abs(p));
      float pane = mix(mask.x * mask.y, 0.5, smoothstep(0.25, 0.65, blur));
      vec2 key = cell + floor(vSeed * 917.0) + (side ? 57.0 : 0.0) + (n.x + n.z > 0.0 ? 0.0 : 131.0);
      float pick = hash(key);
      float floorLit = hash(vec2(key.y, vSeed * 311.0));
      float lit = step(0.5 - step(0.8, floorLit) * 0.3, pick);
      float flicker = step(0.985, hash(key + floor(uTime * 0.35 + pick * 9.0)));
      float far = smoothstep(0.25, 0.65, blur);
      lit = mix(abs(lit - flicker), 0.66, far);
      vec3 warm = mix(vec3(1.0, 0.640, 0.270), vec3(1.0, 0.860, 0.590), hash(key + 11.0));
      warm = mix(warm, vec3(0.560, 0.820, 1.0), step(0.9, hash(key + 23.0)));
      vec3 glass = mix(tone * 0.55, warm * (0.8 + 0.4 * hash(key + 5.0)), lit);
      float close = 1.0 - smoothstep(0.035, 0.12, blur);
      float blind = hash(key + 41.0) * 0.6;
      float drawn = smoothstep(-0.01, 0.01, p.y - open.y + blind * open.y * 2.0);
      glass *= 1.0 - close * drawn * 0.28 * lit;
      float mullion = 1.0 - smoothstep(0.012, 0.012 + pixel.x, abs(p.x));
      glass *= 1.0 - close * mullion * 0.45;
      glass += close * (1.0 - lit) * vec3(0.110, 0.090, 0.160) * smoothstep(0.1, 0.5, p.x + p.y + 0.2);
      float sill = step(abs(p.x), open.x + 0.05) * step(-open.y - 0.07, p.y) * step(p.y, -open.y);
      color += close * sill * vec3(0.200, 0.140, 0.180);
      float brick = step(0.86, fract(vSpot.y * 48.0));
      color *= 1.0 - close * brick * 0.14;
      color = mix(color, glass, pane);
      if (vHigh < 0.2 && vSpot.y < 0.2) {
        float shop = floor(along / 0.3 + vSeed * 40.0);
        float bay = fract(along / 0.3 + vSeed * 40.0);
        vec3 front = mix(vec3(1.0, 0.700, 0.360), vec3(1.0, 0.880, 0.680), hash(vec2(shop, 3.0)));
        float goods = step(0.5, hash(vec2(floor(bay * 7.0), shop))) * step(vSpot.y, 0.07);
        front *= 1.0 - goods * 0.45;
        color = mix(tone * 0.6, front, step(0.06, bay) * step(0.02, vSpot.y) * step(vSpot.y, 0.125));
        vec3 cloth = hash(vec2(shop, 9.0)) < 0.5 ? vec3(0.160, 0.500, 0.530) : vec3(0.780, 0.250, 0.270);
        cloth = mix(cloth, vec3(0.960, 0.880, 0.780), step(0.5, fract(bay * 5.0)));
        color = mix(color, cloth, step(0.125, vSpot.y) * step(vSpot.y, 0.175) * step(0.06, bay));
      }
    }

    if (n.y < 0.5 && vKind < 0.5) {
      color += vec3(0.780, 0.350, 0.130) * exp(-vHigh * 3.0) * 0.72;
    }
    gl_FragColor = vec4(haze(color), 1.0);
  }
`;

const GROUND_VERTEX = `
  uniform float uZoom;
  varying vec2 vPlace;
  varying float vFar;
  void main() {
    vPlace = position.xz;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vFar = length(view.xyz) / uZoom;
    gl_Position = projectionMatrix * view;
  }
`;

const GROUND_FRAGMENT = `
  ${FOG}
  ${HASH}
  varying vec2 vPlace;

  float box(vec2 p, vec2 size) {
    vec2 q = abs(p) - size;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  }

  vec3 cars(float across, float along, float lane, float shift) {
    vec3 light = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      float side = i == 0 ? 1.0 : -1.0;
      float path = along * side - uTime * ${CAR_SPEED.toFixed(3)} - shift;
      float slot = floor(path / ${CAR_GAP.toFixed(1)} + 0.5);
      float at = path - slot * ${CAR_GAP.toFixed(1)};
      float exists = step(0.5, mod(slot * 2.0 + lane + (i == 0 ? 1.0 : 0.0), 5.0));
      float off = across - side * 0.095;
      float ahead = smoothstep(0.06, 0.13, at) * (1.0 - smoothstep(0.13, 0.5, at)) * exp(-pow(off / (0.035 + at * 0.12), 2.0));
      float behind = smoothstep(-0.34, -0.1, at) * step(at, -0.08) * exp(-pow(off / 0.045, 2.0));
      light += (vec3(1.0, 0.860, 0.600) * ahead * 0.8 + vec3(1.0, 0.180, 0.150) * behind * 0.5) * exists;
    }
    return light;
  }

  void main() {
    vec2 near = floor(vPlace * 0.5 + 0.5) * 2.0;
    vec2 p = vPlace - near;
    float pixel = max(fwidth(vPlace.x), fwidth(vPlace.y));
    float curb = box(p, vec2(0.78)) - 0.04;
    bool outside = max(abs(vPlace.x), abs(vPlace.y)) > 5.24;
    float pave = 1.0 - smoothstep(-pixel, pixel, curb);
    bool park = (near.x == -2.0 && near.y == 2.0) || (near.x == 4.0 && near.y == -2.0);

    vec3 road = vec3(0.080, 0.075, 0.150);
    vec3 walk = vec3(0.255, 0.225, 0.370);
    if (park) walk = mix(walk, vec3(0.085, 0.215, 0.225), 1.0 - smoothstep(-0.08 - pixel, -0.08 + pixel, curb));
    vec2 slab = abs(fract(vPlace * 8.0) - 0.5);
    float seams = smoothstep(0.5 - pixel * 8.0 - 0.02, 0.5, max(slab.x, slab.y)) * (1.0 - smoothstep(0.01, 0.03, pixel));
    if (!park) walk *= 1.0 - seams * 0.22;
    if (park) {
      float pond = length(p * vec2(1.0, 1.25)) - 0.33 - 0.03 * sin(atan(p.y, p.x) * 3.0);
      float path = abs(length(p) - 0.45);
      walk = mix(walk, vec3(0.420, 0.330, 0.390), 1.0 - smoothstep(0.03 - pixel, 0.03 + pixel, path));
      vec3 water = vec3(0.110, 0.290, 0.430) + vec3(0.520, 0.300, 0.260) * smoothstep(0.55, 1.0, sin(p.y * 60.0 + sin(p.x * 21.0 + uTime) * 1.6 + uTime * 0.8));
      walk = mix(walk, water, 1.0 - smoothstep(-pixel, pixel, pond));
    }
    vec3 color = mix(road, walk, pave);
    if (outside) color = vec3(0.255, 0.225, 0.370);

    vec2 fromRoad = abs(p) - 1.0;
    vec2 roads = floor(vPlace * 0.5) * 2.0 + 1.0;
    vec2 off = vPlace - roads;
    if (!outside && pave < 0.99) {
      float dash = step(0.5, fract(vPlace.y * 4.0)) * (1.0 - smoothstep(0.008, 0.008 + pixel, abs(off.x))) * step(abs(p.y), 0.74);
      dash += step(0.5, fract(vPlace.x * 4.0)) * (1.0 - smoothstep(0.008, 0.008 + pixel, abs(off.y))) * step(abs(p.x), 0.74);
      color += vec3(0.420, 0.390, 0.500) * dash * (1.0 - pave) * 0.6;
      float bay = max(step(0.8, abs(p.x)) * step(0.62, abs(p.y)) * step(abs(p.y), 0.76), 0.0);
      float walkY = bay * step(0.5, fract(vPlace.x * 14.0));
      float walkX = step(0.8, abs(p.y)) * step(0.62, abs(p.x)) * step(abs(p.x), 0.76) * step(0.5, fract(vPlace.y * 14.0));
      float crisp = 1.0 - smoothstep(0.012, 0.045, pixel);
      color = mix(color, vec3(0.560, 0.500, 0.590), max(walkX, walkY) * (1.0 - pave) * mix(0.35, 0.8, crisp));
      float index = (roads.x + 5.0) * 0.5;
      color += cars(off.x, vPlace.y, index * 5.0 + 3.0, 0.0) * (1.0 - pave);
      color += cars(off.y, vPlace.x, (roads.y + 5.0) * 2.5, 1.0) * (1.0 - pave);
    }
    if (!outside) {
      vec2 lamp = vec2(abs(abs(p.x) - 0.42), abs(abs(p.y) - 0.42));
      vec2 toX = vec2(fromRoad.x + 0.2, lamp.y);
      vec2 toY = vec2(lamp.x, fromRoad.y + 0.2);
      float pool = exp(-dot(toX, toX) * 26.0) + exp(-dot(toY, toY) * 26.0);
      color += vec3(1.0, 0.560, 0.230) * pool * 0.62;
      color += vec3(0.560, 0.280, 0.140) * exp(-abs(curb) * 5.0) * 0.4;
      color += vec3(0.620, 0.330, 0.190) * exp(-dot(off, off) * 9.0) * 0.42;
    }
    gl_FragColor = vec4(haze(color), 1.0);
  }
`;

function createScene(canvas: HTMLCanvasElement, stage: HTMLElement, still: boolean) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.4, 260);
  const uniforms = {
    uTime: { value: 20 },
    uZoom: { value: 1 },
    uResolution: { value: new THREE.Vector2(1, 1) },
  };

  const skyGeometry = new THREE.PlaneGeometry(2, 2);
  const skyMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    depthWrite: false,
  });
  const backdrop = new THREE.Mesh(skyGeometry, skyMaterial);
  backdrop.frustumCulled = false;
  backdrop.renderOrder = 100;
  scene.add(backdrop);

  const blockMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: BLOCK_VERTEX,
    fragmentShader: BLOCK_FRAGMENT,
  });
  const groundMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: GROUND_VERTEX,
    fragmentShader: GROUND_FRAGMENT,
  });
  const groundGeometry = new THREE.PlaneGeometry(EDGE * 2, EDGE * 2).rotateX(-Math.PI / 2);
  const boxGeometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const treeGeometry = new THREE.IcosahedronGeometry(0.6, 1);
  const tubeGeometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 12).translate(0, 0.5, 0);
  const coneGeometry = new THREE.ConeGeometry(0.5, 1, 12).translate(0, 0.5, 0);
  const blimpGeometry = new THREE.SphereGeometry(0.5, 24, 16);
  const carGeometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);

  const { boxes, trees, tubes, cones } = planCity();
  const blimps: Box[] = [
    { x: 0, y: 0, z: 0, w: 1, h: 1, d: 1, kind: BLIMP, seed: 0.2 },
    { x: 0, y: 0, z: 0, w: 1, h: 1, d: 1, kind: GLOW, seed: 0.2 },
    { x: 0, y: 0, z: 0, w: 1, h: 1, d: 1, kind: LAMP, seed: 0.2 },
  ];
  const cars: Box[] = TRAFFIC.flatMap(({ lane, slot }) =>
    [CAR, CABIN].map((kind) => ({
      x: 0,
      y: 0,
      z: 0,
      w: 0.001,
      h: 0.001,
      d: 0.001,
      kind,
      seed: ((lane * 7 + slot * 3) % 11) / 11,
    })),
  );
  const matrix = new THREE.Matrix4();
  const parts = [
    { geometry: boxGeometry, items: boxes },
    { geometry: treeGeometry, items: trees },
    { geometry: tubeGeometry, items: tubes },
    { geometry: coneGeometry, items: cones },
    { geometry: carGeometry, items: cars },
    { geometry: blimpGeometry, items: blimps },
  ].map(({ geometry, items }) => {
    geometry.setAttribute(
      "aInfo",
      new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap(({ kind, seed }) => [kind, seed])), 2),
    );
    const matrices = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 16), 16);
    items.forEach(({ x, y, z, w, h, d }, i) => {
      matrix.makeScale(w, h, d).setPosition(x, y, z).toArray(matrices.array, i * 16);
    });
    return { geometry, matrices, count: items.length };
  });

  const meshes: THREE.InstancedMesh[] = [];
  LEVELS.forEach((level, order) => {
    const city = new THREE.Group();
    city.scale.setScalar(SCALE ** level);
    city.rotation.y = QUARTER * level;
    const base = new THREE.Group();
    base.position.y = -DROP;
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.renderOrder = order * 2 + 1;
    base.add(ground);
    for (const { geometry, matrices, count } of parts) {
      const mesh = new THREE.InstancedMesh(geometry, blockMaterial, count);
      mesh.instanceMatrix = matrices;
      mesh.frustumCulled = false;
      mesh.renderOrder = order * 2;
      base.add(mesh);
      meshes.push(mesh);
    }
    city.add(base);
    scene.add(city);
  });

  const carMatrices = parts[4].matrices;
  const blimpMatrices = parts[5].matrices;
  const turned = new THREE.Matrix4();

  function drive() {
    const travel = uniforms.uTime.value * CAR_SPEED;
    TRAFFIC.forEach(({ road, vertical, side, slot, lane }, i) => {
      const shift = vertical ? 0 : 1;
      const first = Math.ceil((-5.2 - travel - shift) / CAR_GAP);
      const index = first + slot;
      const at = index * CAR_GAP + travel + shift;
      const real = (((index * 2 + lane) % 5) + 5) % 5 >= 0.5 && at < 5.2;
      const x = vertical ? road + side * 0.095 : at * side;
      const z = vertical ? at * side : road + side * 0.095;
      const heading = vertical ? (side > 0 ? 0 : Math.PI) : (side * Math.PI) / 2;
      const size = real ? Math.min(1, (5.2 - Math.abs(at)) * 6) : 0;
      turned.makeRotationY(heading);
      matrix.makeScale(0.095 * size + 1e-5, 0.055 * size + 1e-5, 0.21 * size + 1e-5).premultiply(turned).setPosition(x, 0.018, z);
      matrix.toArray(carMatrices.array, i * 32);
      matrix.makeScale(0.08 * size + 1e-5, 0.042 * size + 1e-5, 0.11 * size + 1e-5).premultiply(turned).setPosition(x, 0.018 + 0.055 * size, z);
      matrix.toArray(carMatrices.array, i * 32 + 16);
    });
    carMatrices.needsUpdate = true;

    const orbit = uniforms.uTime.value * 0.13;
    const bob = Math.sin(uniforms.uTime.value * 0.8) * 0.03;
    const bx = Math.sin(orbit) * 2.3;
    const bz = Math.cos(orbit) * 2.3;
    turned.makeRotationY(orbit + Math.PI / 2);
    const pieces = [
      [0.27, 0.27, 0.72, 0],
      [0.09, 0.06, 0.2, -0.15],
      [0.035, 0.035, 0.035, 0.15],
    ];
    pieces.forEach(([w, h, d, y], i) => {
      matrix.makeScale(w, h, d).premultiply(turned).setPosition(bx, 4.05 + bob + y, bz);
      matrix.toArray(blimpMatrices.array, i * 16);
    });
    blimpMatrices.needsUpdate = true;
  }

  const pointer = { x: 0, y: 0 };
  const lean = { x: 0, y: 0 };
  let phase = still ? STILL : 0;
  let held = false;
  let pace = 1;
  let distance = DISTANCE;
  let last = 0;
  let frame = 0;
  let visible = true;

  function draw() {
    drive();
    const zoom = SCALE ** phase;
    const azimuth = AZIMUTH + QUARTER * phase + lean.x * 0.16;
    const elevation = ELEVATION - lean.y * 0.07;
    const reach = distance * zoom;
    uniforms.uZoom.value = zoom * (distance / DISTANCE);
    camera.near = 0.03 * reach;
    camera.far = 16 * reach;
    camera.position.set(
      reach * Math.cos(elevation) * Math.sin(azimuth),
      reach * Math.sin(elevation),
      reach * Math.cos(elevation) * Math.cos(azimuth),
    );
    camera.lookAt(0, AIM * zoom * (distance / DISTANCE), 0);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }

  function tick(now: number) {
    const delta = Math.min((now - last) / 1000, 0.05);
    last = now;
    pace = THREE.MathUtils.damp(pace, held ? 3.6 : 1, 4, delta);
    phase = (phase + (delta * pace) / LOOP_SECONDS) % 1;
    uniforms.uTime.value += delta;
    lean.x = THREE.MathUtils.damp(lean.x, pointer.x, 3, delta);
    lean.y = THREE.MathUtils.damp(lean.y, pointer.y, 3, delta);
    draw();
    frame = requestAnimationFrame(tick);
  }

  function run() {
    cancelAnimationFrame(frame);
    if (still || !visible) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function resize() {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.setSize(width, height, false);
    renderer.getDrawingBufferSize(uniforms.uResolution.value);
    camera.aspect = width / height;
    distance = DISTANCE * Math.max(1, 0.86 / camera.aspect);
    draw();
  }

  function move(event: PointerEvent) {
    const box = stage.getBoundingClientRect();
    pointer.x = ((event.clientX - box.left) / box.width) * 2 - 1;
    pointer.y = 1 - ((event.clientY - box.top) / box.height) * 2;
  }
  function press(event: PointerEvent) {
    if (!event.button) held = true;
  }
  function release() {
    held = false;
  }
  function leave() {
    pointer.x = 0;
    pointer.y = 0;
    held = false;
  }

  stage.addEventListener("pointermove", move);
  stage.addEventListener("pointerdown", press);
  stage.addEventListener("pointerleave", leave);
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  const sizes = new ResizeObserver(resize);
  sizes.observe(stage);
  const views = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    run();
  });
  views.observe(stage);
  resize();
  run();

  return () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
    views.disconnect();
    stage.removeEventListener("pointermove", move);
    stage.removeEventListener("pointerdown", press);
    stage.removeEventListener("pointerleave", leave);
    window.removeEventListener("pointerup", release);
    window.removeEventListener("pointercancel", release);
    meshes.forEach((mesh) => mesh.dispose());
    [skyGeometry, groundGeometry, ...parts.map(({ geometry }) => geometry)].forEach((geometry) => geometry.dispose());
    [skyMaterial, blockMaterial, groundMaterial].forEach((material) => material.dispose());
    renderer.dispose();
  };
}

export function RooftopCity({ thumbnail = false }: { thumbnail?: boolean }) {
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
        background: "#2b295e",
        ...(thumbnail
          ? { maxWidth: "28rem", marginInline: "auto", aspectRatio: "16 / 9", pointerEvents: "none", borderRadius: 12 }
          : { minHeight: "30rem" }),
      }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="A night city seen from above, with a smaller city glowing on the roof of its tallest tower"
        className="select-none"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", touchAction: "pan-y" }}
      />
      {!thumbnail && (
        <p
          data-og-hide
          className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-[#1d1838]/80 px-3 py-1 text-[13px] leading-5 font-medium whitespace-nowrap text-white/90 motion-reduce:hidden"
        >
          Hold to fall faster
        </p>
      )}
    </div>
  );
}
