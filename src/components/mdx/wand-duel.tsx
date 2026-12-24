"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Phase = "idle" | "duel" | "won" | "lost";
type Vec = THREE.Vector3;
type Palette = { core: THREE.Color; mid: THREE.Color; glow: THREE.Color; ramp: THREE.Color[] };

const palette = (core: string, mid: string, glow: string, ramp: string[]): Palette => ({
  core: new THREE.Color(core),
  mid: new THREE.Color(mid),
  glow: new THREE.Color(glow),
  ramp: ramp.map((c) => new THREE.Color(c)),
});

const PLAYER = palette("#ffe2b8", "#ff6a1c", "#d92a08", ["#fff3d0", "#ffc65a", "#ff7d1c", "#c9340c", "#4a1004", "#000000"]);
const RIVAL = palette("#dcffe0", "#35f07a", "#06a64a", ["#ecffe6", "#9dffa0", "#3fe873", "#128f45", "#043a1c", "#000000"]);

const FOG = "#36424f";
const MAX_SPARKS = 2600;
const CLOTH_COLS = 28;
const CLOTH_ROWS = 20;
const CLOTH_LENGTH = 1.3;
const STEP = 1 / 120;
const FALL_END = 4.2;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const wave = (x: number, seed: number) =>
  Math.sin(x * 1.7 + seed) * 0.5 + Math.sin(x * 3.1 - seed * 1.3) * 0.3 + Math.sin(x * 5.3 + seed * 0.7) * 0.2;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tileNoise(u: number, v: number, period: number, seed: number) {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const at = (i: number, j: number) => hash2(((i % period) + period) % period, ((j % period) + period) % period, seed);
  return lerp(lerp(at(x0, y0), at(x0 + 1, y0), sx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), sx), sy);
}

function tileFbm(u: number, v: number, period: number, seed: number, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileNoise(u, v, period << i, seed + i);
    amp *= 0.5;
  }
  return sum / (1 - Math.pow(0.5, octaves));
}

function dataTexture(data: Uint8Array, size: number, color: boolean) {
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function surface(size: number, strength: number, sample: (u: number, v: number, out: number[]) => void) {
  const height = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const out = [0, 0, 0, 0];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      sample(x / size, y / size, out);
      height[i] = out[0];
      albedo[i * 4] = clamp(out[1], 0, 255);
      albedo[i * 4 + 1] = clamp(out[2], 0, 255);
      albedo[i * 4 + 2] = clamp(out[3], 0, 255);
      albedo[i * 4 + 3] = 255;
    }
  }
  const scale = (strength * size) / 512;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const dx = (height[y * size + ((x + 1) % size)] - height[y * size + ((x + size - 1) % size)]) * scale;
      const dy = (height[((y + 1) % size) * size + x] - height[((y + size - 1) % size) * size + x]) * scale;
      const inv = 1 / Math.hypot(dx, dy, 1);
      normal[i * 4] = (-dx * inv * 0.5 + 0.5) * 255;
      normal[i * 4 + 1] = (-dy * inv * 0.5 + 0.5) * 255;
      normal[i * 4 + 2] = (inv * 0.5 + 0.5) * 255;
      normal[i * 4 + 3] = clamp(height[i], 0, 1) * 255;
    }
  }
  return { map: dataTexture(albedo, size, true), normalMap: dataTexture(normal, size, false) };
}

function cobbleSurface(size: number) {
  const cells = 12;
  return surface(size, 7, (u, v, out) => {
    const x = u * cells;
    const y = v * cells;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    let f1 = 9;
    let f2 = 9;
    let id = 0;
    for (let j = -1; j <= 1; j++) {
      const row = (((cy + j) % cells) + cells) % cells;
      for (let i = -1; i <= 2; i++) {
        const col = (((cx + i) % cells) + cells) % cells;
        const px = cx + i + 0.5 - (row % 2) * 0.5 + (hash2(col, row, 1) - 0.5) * 0.56;
        const py = cy + j + 0.5 + (hash2(col, row, 2) - 0.5) * 0.52;
        const d = Math.hypot((x - px) * 0.92, (y - py) * 1.08);
        if (d < f1) {
          f2 = f1;
          f1 = d;
          id = row * cells + col;
        } else if (d < f2) f2 = d;
      }
    }
    const edge = smooth(0.03, 0.36, f2 - f1);
    const tone = hash2(id, 5, 3);
    const grit = tileFbm(u, v, 48, 11, 3);
    const stain = tileFbm(u, v, 5, 23, 4);
    out[0] = edge * (0.66 + tone * 0.22) + (grit - 0.5) * 0.16 * edge + 0.05;
    const shade = lerp(22, 74 + tone * 44, edge) * (0.62 + grit * 0.5) * (0.72 + stain * 0.5);
    const moss = smooth(0.5, 0.75, stain) * (1 - edge * 0.75);
    out[1] = shade * lerp(1.02, 0.72, moss);
    out[2] = shade * lerp(1.0, 0.98, moss);
    out[3] = shade * lerp(0.98, 0.5, moss);
  });
}

function masonrySurface(size: number) {
  const rows = 8;
  const random = seeded(9);
  const layout = Array.from({ length: rows }, () => {
    const cuts = Array.from({ length: 5 }, (_, i) => (i + (random() - 0.5) * 0.5) / 5 + 0.05);
    return cuts;
  });
  return surface(size, 6, (u, v, out) => {
    const warpedV = v + (tileFbm(u, v, 10, 71, 2) - 0.5) * 0.008;
    const rowF = (((warpedV * rows) % rows) + rows) % rows;
    const row = Math.floor(rowF);
    const cuts = layout[row];
    const dv = Math.min(rowF - row, 1 - (rowF - row)) / rows;
    let du = 1;
    let block = 4;
    for (let i = 0; i < cuts.length; i++) {
      const d = Math.abs(u - cuts[i]);
      du = Math.min(du, d, 1 - d);
      if (u >= cuts[i]) block = i;
    }
    const wear = tileFbm(u, v, 24, 31, 4);
    const edge = smooth(0.002, 0.012, Math.min(du, dv) - (wear - 0.45) * 0.012);
    const tone = hash2(block, row, 7);
    const grit = tileFbm(u, v, 60, 41, 3);
    const stain = tileFbm(u, v, 4, 53, 5);
    const streak = tileNoise(u, v * 0.25, 40, 61) * smooth(0.35, 0.7, stain);
    const pit = smooth(0.62, 0.72, wear);
    out[0] = edge * (0.62 + tone * 0.18) + (grit - 0.5) * 0.24 - pit * 0.14 + 0.1;
    const shade = lerp(54, 118 + tone * 40, edge) * (0.6 + grit * 0.55) * (1 - pit * 0.25) * (1.08 - streak * 0.5);
    const moss = smooth(0.56, 0.74, stain) * 0.7;
    out[1] = shade * lerp(1.02, 0.66, moss);
    out[2] = shade * lerp(1, 0.8, moss);
    out[3] = shade * lerp(0.95, 0.5, moss);
  });
}

function weaveSurface(size: number) {
  return surface(size, 2.4, (u, v, out) => {
    const a = Math.sin(u * Math.PI * 2 * 64);
    const b = Math.sin(v * Math.PI * 2 * 64);
    const slub = tileFbm(u, v, 12, 91, 4);
    out[0] = 0.5 + a * b * 0.16 + (slub - 0.5) * 0.7;
    const shade = 176 + slub * 90 + a * b * 14;
    out[1] = shade;
    out[2] = shade;
    out[3] = shade;
  });
}

function noiseTexture(size: number) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      data[i] = tileFbm(x / size, y / size, 4, 101, 5) * 255;
      data[i + 1] = tileFbm(x / size, y / size, 8, 151, 4) * 255;
      data[i + 2] = tileFbm(x / size, y / size, 3, 181, 3) * 255;
      data[i + 3] = 255;
    }
  }
  return dataTexture(data, size, false);
}

function pointedArch(cx: number, w: number, base: number, spring: number, apex: number) {
  const path = new THREE.Path();
  path.moveTo(cx - w / 2, base);
  path.lineTo(cx + w / 2, base);
  path.lineTo(cx + w / 2, spring);
  path.quadraticCurveTo(cx + w / 2, lerp(spring, apex, 0.72), cx, apex);
  path.quadraticCurveTo(cx - w / 2, lerp(spring, apex, 0.72), cx - w / 2, spring);
  path.closePath();
  return path;
}

function archRing(cx: number, w: number, base: number, spring: number, apex: number, band: number, depth: number) {
  const shape = new THREE.Shape(pointedArch(cx, w + band * 2, base, spring, apex + band * 1.3).getPoints(14));
  shape.holes.push(pointedArch(cx, w, base + 0.01, spring, apex));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 14 });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

function ruinedWall(x0: number, x1: number, profile: (x: number) => number, holes: THREE.Path[], depth: number, random: () => number) {
  const shape = new THREE.Shape();
  shape.moveTo(x0, 0);
  shape.lineTo(x1, 0);
  let x = x1;
  while (x > x0) {
    const next = Math.max(x0, x - lerp(0.4, 1, random()));
    const h = Math.round((profile((x + next) / 2) + (random() - 0.5) * 0.7) / 0.45) * 0.45;
    shape.lineTo(x - random() * 0.06, h);
    shape.lineTo(next + random() * 0.06, h + (random() - 0.5) * 0.12);
    x = next;
  }
  shape.closePath();
  shape.holes.push(...holes);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 14 });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

function boxMapped(source: THREE.BufferGeometry, scale: number) {
  const geometry = source.index ? source.toNonIndexed() : source;
  const position = geometry.attributes.position;
  const uv = new Float32Array(position.count * 2);
  const a = v3();
  const b = v3();
  const c = v3();
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1).sub(a);
    c.fromBufferAttribute(position, i + 2).sub(a);
    b.cross(c);
    const nx = Math.abs(b.x);
    const ny = Math.abs(b.y);
    const nz = Math.abs(b.z);
    for (let k = i; k < i + 3; k++) {
      const x = position.getX(k);
      const y = position.getY(k);
      const z = position.getZ(k);
      uv[k * 2] = (nx > nz && nx > ny ? z : x) * scale;
      uv[k * 2 + 1] = (ny > nx && ny > nz ? z : y) * scale;
    }
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  if (geometry !== source) source.dispose();
  return geometry;
}

function columnGeometry(height: number, radius: number, broken: boolean) {
  const points = [
    [radius * 1.7, 0],
    [radius * 1.7, 0.16],
    [radius * 1.35, 0.24],
    [radius * 1.42, 0.32],
    [radius * 1.05, 0.42],
    [radius, 0.5],
    [radius * 0.96, height - 0.5],
  ];
  if (broken) points.push([radius * 0.6, height - 0.38], [0, height - 0.45]);
  else points.push([radius * 1.12, height - 0.44], [radius * 1.05, height - 0.38], [radius * 1.7, height - 0.1], [radius * 1.7, height], [0, height]);
  return new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 14);
}

function loft(sections: [number, number, number, number?][], sides = 20) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  sections.forEach(([y, rx, rz, cx = 0], j) => {
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      positions.push(cx + Math.cos(a) * rx, y, Math.sin(a) * rz);
      uvs.push((i / sides) * 3, y * 3);
      if (j < sections.length - 1 && i < sides) {
        const p = j * (sides + 1) + i;
        index.push(p, p + sides + 1, p + 1, p + 1, p + sides + 1, p + sides + 2);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const NOISE = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
    return v;
  }
  float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
`;

function boltMaterial(pal: Palette, seed: number, filaments: number) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    defines: { FILAMENTS: filaments },
    uniforms: {
      uFrom: { value: v3() },
      uTo: { value: v3(1, 0, 0) },
      uWidth: { value: 1.1 },
      uTime: { value: 0 },
      uSeed: { value: seed },
      uPower: { value: 0.5 },
      uSpread: { value: 0.12 },
      uPulse: { value: -1 },
      uOpacity: { value: 1 },
      uCore: { value: pal.core.clone() },
      uMid: { value: pal.mid.clone() },
      uGlow: { value: pal.glow.clone() },
    },
    vertexShader: /* glsl */ `
      uniform vec3 uFrom;
      uniform vec3 uTo;
      uniform float uWidth;
      varying float vAcross;
      varying float vAlong;
      varying float vLength;
      void main() {
        vec3 axis = uTo - uFrom;
        vLength = length(axis);
        vec3 dir = axis / max(vLength, 0.0001);
        vAlong = position.y * (vLength + 0.8) - 0.4;
        vec3 p = uFrom + dir * vAlong;
        vec3 side = normalize(cross(dir, cameraPosition - p));
        vAcross = position.x * uWidth;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + side * vAcross, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uWidth;
      uniform float uTime;
      uniform float uSeed;
      uniform float uPower;
      uniform float uSpread;
      uniform float uPulse;
      uniform float uOpacity;
      uniform vec3 uCore;
      uniform vec3 uMid;
      uniform vec3 uGlow;
      varying float vAcross;
      varying float vAlong;
      varying float vLength;
      ${NOISE}
      float jag(float s, float seed) {
        float a = noise(vec2(s * 1.7 - uTime * 5.0, seed)) - 0.5;
        float b = noise(vec2(s * 5.5 - uTime * 11.0, seed + 9.0)) - 0.5;
        float c = noise(vec2(s * 17.0 - uTime * 17.0, seed + 21.0)) - 0.5;
        return a * 1.1 + b * 0.55 + c * 0.24;
      }
      void main() {
        float s = vAlong;
        float left = vLength - s;
        float pinned = smoothstep(-0.02, 0.55, s) * smoothstep(-0.05, 0.4, left);
        float pulse = exp(-pow((s - uPulse * vLength) * 3.2, 2.0)) * step(0.0, uPulse);
        float trunk = jag(s, uSeed) * uSpread * 0.55 * pinned;
        float beyond = max(max(-s, -left), 0.0);
        float d = length(vec2(vAcross - trunk, beyond));
        float width = (0.0085 + uPower * 0.0085) * (1.0 + pulse * 2.2) * (0.75 + 0.5 * noise(vec2(s * 7.0 - uTime * 26.0, uSeed)));
        float hot = pow(width / (d + width), 1.9);
        vec3 color = mix(uMid * 1.6, uCore * 3.4, smoothstep(0.35, 0.95, hot)) * hot;
        for (int i = 1; i < FILAMENTS; i++) {
          float fi = float(i);
          float seed = uSeed + fi * 13.7;
          float offset = trunk + jag(s * (1.0 + fi * 0.12), seed) * uSpread * (1.0 + fi * 0.32) * pinned;
          float fd = length(vec2(vAcross - offset, beyond * 2.0));
          float life = smoothstep(0.42, 0.78, noise(vec2(s * 1.5 - uTime * 6.0, seed + floor(uTime * 14.0) * 0.37)));
          float w = 0.0034 + 0.002 * uPower;
          color += mix(uGlow, uMid, 0.75) * pow(w / (fd + w), 1.45) * life * 2.1;
        }
        float sheath = exp(-d * mix(17.0, 9.5, clamp(uPower, 0.0, 1.2)) / (1.0 + pulse));
        color += uGlow * sheath * (0.34 + 0.4 * noise(vec2(s * 3.0 - uTime * 12.0, vAcross * 9.0 + uSeed))) * (0.6 + uPower * 0.55);
        color += uMid * pulse * exp(-d * 9.0) * 1.6;
        float ends = 1.0 - smoothstep(0.12, 0.4, beyond);
        float side = 1.0 - smoothstep(0.32, 0.5, abs(vAcross) / uWidth);
        gl_FragColor = vec4(color * ends * side * uOpacity, 1.0);
      }
    `,
  });
}

function plasmaMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uCenter: { value: v3() },
      uAxis: { value: v3(1, 0, 0) },
      uSize: { value: 0.7 },
      uTime: { value: 0 },
      uPower: { value: 0.5 },
      uFlash: { value: 0 },
      uOpacity: { value: 1 },
      uA: { value: PLAYER.mid.clone() },
      uB: { value: RIVAL.mid.clone() },
    },
    vertexShader: /* glsl */ `
      uniform vec3 uCenter;
      uniform vec3 uAxis;
      uniform float uSize;
      varying vec2 vP;
      varying vec3 vAxis;
      void main() {
        vP = position.xy * 2.0;
        vAxis = normalize(mat3(viewMatrix) * uAxis);
        vec4 mv = viewMatrix * vec4(uCenter, 1.0);
        mv.xy += vP * uSize;
        mv.z += 0.12;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPower;
      uniform float uFlash;
      uniform float uOpacity;
      uniform vec3 uA;
      uniform vec3 uB;
      varying vec2 vP;
      varying vec3 vAxis;
      ${NOISE}
      void main() {
        float r2 = dot(vP, vP);
        if (r2 > 1.0) discard;
        vec3 sum = vec3(0.0);
        for (int i = 0; i < 16; i++) {
          float z = (float(i) + 0.5) / 8.0 - 1.0;
          vec3 q = vec3(vP, z);
          float along = dot(q, vAxis);
          vec3 radial = q - vAxis * along;
          float rr = length(radial);
          float shape = length(vec2(along * 1.75, rr));
          vec3 flow = normalize(q + 0.0001) * 1.9 + q * 1.8 + vec3(length(q) * 2.2 - uTime * 2.6);
          float n = noise3(flow) * 0.62 + noise3(flow * 2.3 + 7.0) * 0.38;
          float ridge = 1.0 - abs(n * 2.0 - 1.0);
          float density = max(0.0, pow(ridge, 5.0) * 1.7 * smoothstep(0.85, 0.1, shape) - shape * 0.35);
          density += exp(-shape * 9.0) * 0.8;
          float side = smoothstep(-0.16, 0.16, along + (n - 0.5) * 0.5);
          vec3 tint = mix(uA, uB, side);
          float seam = exp(-pow((along + (n - 0.5) * 0.25) * 9.0, 2.0)) * smoothstep(0.6, 0.0, rr);
          sum += tint * density + vec3(1.0, 0.92, 0.78) * (seam * 0.32 + exp(-shape * 15.0) * 1.1);
        }
        float edge = smoothstep(1.0, 0.45, sqrt(r2));
        vec3 color = sum / 16.0 * (2.4 + uPower * 2.6 + uFlash * 3.0);
        gl_FragColor = vec4(color * edge * uOpacity, 1.0);
      }
    `,
  });
}

const LIT_BY_CLASH = /* glsl */ `
  uniform vec3 uClash;
  uniform vec3 uClashColor;
  uniform float uClashPower;
  uniform vec3 uTipA;
  uniform vec3 uTipB;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  float segment(vec3 p, vec3 a, vec3 b) {
    vec3 ab = b - a;
    float h = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0);
    return length(p - a - ab * h);
  }
  vec3 clashGlow(vec3 p) {
    float d = distance(p, uClash);
    float a = segment(p, uTipA, uClash);
    float b = segment(p, uTipB, uClash);
    return uClashColor * uClashPower / (0.5 + d * d * 1.1) + (uColorA / (0.6 + a * a * 3.0) + uColorB / (0.6 + b * b * 3.0)) * uClashPower * 0.28;
  }
`;

const GRADE = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uClash: { value: new THREE.Vector2(0.5, 0.4) },
    uHeat: { value: 0 },
    uAspect: { value: 1 },
    uFlash: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uClash;
    uniform float uHeat;
    uniform float uAspect;
    uniform float uFlash;
    varying vec2 vUv;
    ${NOISE}
    void main() {
      vec2 toClash = (vUv - uClash) * vec2(uAspect, 1.0);
      float near = exp(-dot(toClash, toClash) * 34.0) * uHeat;
      vec2 haze = vec2(noise(vUv * vec2(60.0, 38.0) - vec2(0.0, uTime * 5.0)), noise(vUv * vec2(48.0, 44.0) + vec2(9.0, -uTime * 6.0))) - 0.5;
      vec2 uv = vUv + haze * near * 0.012;
      vec2 fringe = (vUv - 0.5) * dot(vUv - 0.5, vUv - 0.5) * (0.004 + uFlash * 0.005);
      vec3 color = vec3(texture2D(tDiffuse, uv + fringe).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - fringe).b);
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(color, color * vec3(0.9, 1.0, 1.12), (1.0 - smoothstep(0.0, 0.5, luma)) * 0.7);
      color *= mix(0.5, 1.0, smoothstep(0.98, 0.28, length((vUv - vec2(0.5, 0.46)) * vec2(1.1, 1.0))));
      color += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.028;
      gl_FragColor = vec4(color, 1.0);
    }
  `,
};

type Pose = { pelvis: Vec; chest: Vec; footR: Vec; footL: Vec; handR: Vec; handL: Vec };
const JOINTS = ["pelvis", "chest", "footR", "footL", "handR", "handL"] as const;

const pose = (values: Record<(typeof JOINTS)[number], [number, number, number]>): Pose => ({
  pelvis: v3(...values.pelvis),
  chest: v3(...values.chest),
  footR: v3(...values.footR),
  footL: v3(...values.footL),
  handR: v3(...values.handR),
  handL: v3(...values.handL),
});

const STANCE = pose({
  pelvis: [-0.04, 0.85, 0],
  chest: [0.05, 1.37, 0],
  footR: [0.4, 0.08, 0.1],
  footL: [-0.46, 0.08, -0.14],
  handR: [0.6, 1.36, 0.14],
  handL: [-0.36, 1.06, -0.36],
});
const BRACED = pose({
  pelvis: [-0.16, 0.74, 0],
  chest: [0.08, 1.21, 0],
  footR: [0.44, 0.08, 0.12],
  footL: [-0.68, 0.08, -0.16],
  handR: [0.58, 1.3, 0.12],
  handL: [0.4, 1.2, 0.04],
});
const FALLEN = pose({
  pelvis: [-1.55, 0.15, 0],
  chest: [-2.06, 0.17, 0.08],
  footR: [-0.76, 0.09, 0.2],
  footL: [-0.9, 0.09, -0.2],
  handR: [-1.95, 0.06, 0.66],
  handL: [-2.05, 0.06, -0.58],
});
const KNEEL = pose({
  pelvis: [-0.95, 0.5, 0],
  chest: [-0.72, 0.96, 0],
  footR: [-0.5, 0.08, 0.14],
  footL: [-1.36, 0.08, -0.12],
  handR: [-0.3, 0.62, 0.3],
  handL: [-0.42, 0.08, -0.28],
});

const blendPose = (out: Pose, a: Pose, b: Pose, t: number) => {
  for (const joint of JOINTS) out[joint].lerpVectors(a[joint], b[joint], t);
};

function solveLimb(from: Vec, target: Vec, upper: number, lower: number, pole: Vec, middle: Vec, end: Vec) {
  const dir = end.subVectors(target, from);
  const reach = clamp(dir.length(), Math.abs(upper - lower) + 0.02, (upper + lower) * 0.998);
  dir.normalize();
  const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
  const out = Math.sqrt(Math.max(0, upper * upper - along * along));
  middle.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize().multiplyScalar(out).addScaledVector(dir, along).add(from);
  end.multiplyScalar(reach).add(from);
}

type Capsule = { a: Vec; b: Vec; r: number };

class Cloak {
  readonly geometry = new THREE.PlaneGeometry(1, 1, CLOTH_COLS - 1, CLOTH_ROWS - 1);
  private readonly count = CLOTH_COLS * CLOTH_ROWS;
  private readonly now: Float32Array;
  private readonly before = new Float32Array(this.count * 3);
  private readonly links: Uint16Array;
  private readonly rest: Float32Array;
  private readonly stiff: Float32Array;

  constructor() {
    this.now = this.geometry.attributes.position.array as Float32Array;
    const uv = this.geometry.attributes.uv;
    const links: number[] = [];
    const rest: number[] = [];
    const stiff: number[] = [];
    const drop = CLOTH_LENGTH / (CLOTH_ROWS - 1);
    const gap = (row: number) => lerp(0.62, 3.1, Math.pow(row / (CLOTH_ROWS - 1), 0.8)) / (CLOTH_COLS - 1);
    const link = (a: number, b: number, length: number, s: number) => {
      links.push(a, b);
      rest.push(length);
      stiff.push(s);
    };
    for (let row = 0; row < CLOTH_ROWS; row++) {
      for (let col = 0; col < CLOTH_COLS; col++) {
        const i = row * CLOTH_COLS + col;
        uv.setXY(i, (col / (CLOTH_COLS - 1)) * 3, (row / (CLOTH_ROWS - 1)) * 2);
        if (col < CLOTH_COLS - 1) link(i, i + 1, gap(row), 1);
        if (row < CLOTH_ROWS - 1) link(i, i + CLOTH_COLS, drop, 1);
        if (row < CLOTH_ROWS - 1 && col < CLOTH_COLS - 1) {
          const diagonal = Math.hypot(drop, (gap(row) + gap(row + 1)) / 2);
          link(i, i + CLOTH_COLS + 1, diagonal, 0.35);
          link(i + 1, i + CLOTH_COLS, diagonal, 0.35);
        }
        if (col < CLOTH_COLS - 2) link(i, i + 2, gap(row) * 2, 0.12);
        if (row < CLOTH_ROWS - 2) link(i, i + CLOTH_COLS * 2, drop * 2, 0.16);
      }
    }
    this.links = new Uint16Array(links);
    this.rest = new Float32Array(rest);
    this.stiff = new Float32Array(stiff);
  }

  private collar(col: number, chest: Vec, f: Vec, u: Vec, r: Vec, spread: number, drop: number, out: Vec) {
    const angle = lerp(-2.45, 2.45, col / (CLOTH_COLS - 1));
    return out
      .copy(chest)
      .addScaledVector(f, -Math.cos(angle) * (0.095 + spread * 0.32) - 0.01)
      .addScaledVector(r, Math.sin(angle) * (0.115 + spread * 0.32))
      .addScaledVector(u, 0.035 - drop);
  }

  drape(chest: Vec, f: Vec, u: Vec, r: Vec) {
    const p = v3();
    for (let i = 0; i < this.count; i++) {
      const t = Math.floor(i / CLOTH_COLS) / (CLOTH_ROWS - 1);
      this.collar(i % CLOTH_COLS, chest, f, u, r, t === 0 ? 0 : 0.35 + t, t * CLOTH_LENGTH, p);
      p.toArray(this.now, i * 3);
      p.toArray(this.before, i * 3);
    }
    this.geometry.computeVertexNormals();
  }

  step(chest: Vec, f: Vec, u: Vec, r: Vec, capsules: Capsule[], source: Vec, gust: number, time: number, iterations: number) {
    const { now, before, links, rest, stiff } = this;
    const normals = this.geometry.attributes.normal.array;
    const dt2 = STEP * STEP;
    for (let i = CLOTH_COLS; i < this.count; i++) {
      const k = i * 3;
      const dx = now[k] - source.x;
      const dz = now[k + 2] - source.z;
      const far = Math.max(0.6, Math.hypot(dx, dz));
      const flutter = 0.55 + 0.75 * Math.sin(time * 6.5 + now[k + 1] * 4.5 + now[k + 2] * 5 + Math.sin(time * 2.7 + now[k] * 3) * 1.6);
      const push = (gust * flutter * 5) / (0.8 + far * 0.22);
      const vx = (now[k] - before[k]) / STEP;
      const vy = (now[k + 1] - before[k + 1]) / STEP;
      const vz = (now[k + 2] - before[k + 2]) / STEP;
      const wx = (dx / far) * push + 0.35 - vx;
      const wy = push * 0.1 - vy;
      const wz = (dz / far) * push + Math.sin(time * 3.4 + now[k + 1] * 5) * gust * 0.9 - vz;
      const force = (normals[k] * wx + normals[k + 1] * wy + normals[k + 2] * wz) * 3.4;
      const nx = now[k] + (now[k] - before[k]) * 0.988 + normals[k] * force * dt2;
      const ny = now[k + 1] + (now[k + 1] - before[k + 1]) * 0.988 + (normals[k + 1] * force - 9.8) * dt2;
      const nz = now[k + 2] + (now[k + 2] - before[k + 2]) * 0.988 + normals[k + 2] * force * dt2;
      before[k] = now[k];
      before[k + 1] = now[k + 1];
      before[k + 2] = now[k + 2];
      now[k] = nx;
      now[k + 1] = ny;
      now[k + 2] = nz;
    }
    const p = scratchCloth;
    for (let col = 0; col < CLOTH_COLS; col++) {
      this.collar(col, chest, f, u, r, 0, 0, p);
      p.toArray(now, col * 3);
      p.toArray(before, col * 3);
    }
    for (let pass = 0; pass < iterations; pass++) {
      for (let l = 0; l < rest.length; l++) {
        const ia = links[l * 2];
        const a = ia * 3;
        const b = links[l * 2 + 1] * 3;
        const dx = now[b] - now[a];
        const dy = now[b + 1] - now[a + 1];
        const dz = now[b + 2] - now[a + 2];
        const length = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const pinned = ia < CLOTH_COLS;
        const amount = ((length - rest[l]) / length) * stiff[l] * (pinned ? 1 : 0.5);
        if (!pinned) {
          now[a] += dx * amount;
          now[a + 1] += dy * amount;
          now[a + 2] += dz * amount;
        }
        if (links[l * 2 + 1] >= CLOTH_COLS) {
          now[b] -= dx * amount;
          now[b + 1] -= dy * amount;
          now[b + 2] -= dz * amount;
        }
      }
      if (pass % 2 === 1 || pass === iterations - 1) this.collide(capsules);
    }
  }

  private collide(capsules: Capsule[]) {
    const { now, before } = this;
    for (const { a, b, r } of capsules) {
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const abz = b.z - a.z;
      const inv = 1 / Math.max(1e-6, abx * abx + aby * aby + abz * abz);
      for (let i = CLOTH_COLS; i < this.count; i++) {
        const k = i * 3;
        const px = now[k] - a.x;
        const py = now[k + 1] - a.y;
        const pz = now[k + 2] - a.z;
        const h = clamp((px * abx + py * aby + pz * abz) * inv, 0, 1);
        const dx = px - abx * h;
        const dy = py - aby * h;
        const dz = pz - abz * h;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= r * r || d2 < 1e-9) continue;
        const d = Math.sqrt(d2);
        const push = (r - d) / d;
        now[k] += dx * push;
        now[k + 1] += dy * push;
        now[k + 2] += dz * push;
      }
    }
    for (let i = CLOTH_COLS; i < this.count; i++) {
      const k = i * 3;
      if (now[k + 1] < 0.02) {
        now[k + 1] = 0.02;
        before[k] = lerp(before[k], now[k], 0.5);
        before[k + 2] = lerp(before[k + 2], now[k + 2], 0.5);
      }
    }
  }

  commit() {
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }
}

const scratchCloth = v3();
const UP = v3(0, 1, 0);

type Look = { cloak: string; lining: string; cloth: string; skin: string; metal: number };

class Duelist {
  readonly group = new THREE.Group();
  readonly tip = v3();
  readonly cloak = new Cloak();
  private readonly pose = pose({ pelvis: [0, 0, 0], chest: [0, 0, 0], footR: [0, 0, 0], footL: [0, 0, 0], handR: [0, 0, 0], handL: [0, 0, 0] });
  private readonly f = v3(1, 0, 0);
  private readonly u = v3(0, 1, 0);
  private readonly r = v3(0, 0, 1);
  private readonly points = Object.fromEntries(
    ["shoulderR", "shoulderL", "elbowR", "elbowL", "wristR", "wristL", "hipR", "hipL", "kneeR", "kneeL", "ankleR", "ankleL", "sideR", "sideL", "lowR", "lowL"].map((name) => [name, v3()]),
  ) as Record<string, Vec>;
  private readonly capsules: Capsule[];
  private readonly parts: Record<string, THREE.Object3D> = {};
  private readonly aimDir = v3(1, 0, 0);
  private readonly matrix = new THREE.Matrix4();
  private readonly tmp = v3();
  private readonly tmp2 = v3();
  private readonly tmp3 = v3();
  private draped = false;

  constructor(
    private readonly face: 1 | -1,
    look: Look,
    weave: { map: THREE.Texture; normalMap: THREE.Texture },
    geometries: THREE.BufferGeometry[],
    materials: THREE.Material[],
  ) {
    const fabric = (color: string, sheen: number) => {
      const material = new THREE.MeshPhysicalMaterial({
        color,
        map: weave.map,
        normalMap: weave.normalMap,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.82,
        sheen,
        sheenRoughness: 0.5,
        sheenColor: new THREE.Color(look.lining),
        side: THREE.DoubleSide,
      });
      materials.push(material);
      return material;
    };
    const cloakMat = fabric(look.cloak, 0.35);
    const clothMat = fabric(look.cloth, 0.3);
    const leather = new THREE.MeshStandardMaterial({ color: "#1b120c", roughness: 0.42 });
    const skin = new THREE.MeshStandardMaterial({ color: look.skin, roughness: look.metal ? 0.34 : 0.58, metalness: look.metal });
    const wood = new THREE.MeshStandardMaterial({ color: "#3b2212", roughness: 0.4 });
    const glove = new THREE.MeshStandardMaterial({ color: "#20160f", roughness: 0.6 });
    materials.push(leather, skin, wood, glove);

    const add = (name: string, geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = this.group) => {
      geometries.push(geometry);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      if (parent === this.group) mesh.matrixAutoUpdate = false;
      parent.add(mesh);
      this.parts[name] = mesh;
      return mesh;
    };

    add("cloak", this.cloak.geometry, cloakMat);
    add(
      "torso",
      loft([
        [-0.1, 0.12, 0.165],
        [0, 0.135, 0.17],
        [0.1, 0.12, 0.155],
        [0.22, 0.112, 0.15, 0.01],
        [0.36, 0.128, 0.18, 0.015],
        [0.45, 0.112, 0.19, 0.005],
        [0.5, 0.075, 0.12],
        [0.54, 0.056, 0.062],
        [0.62, 0.052, 0.055, 0.015],
      ]),
      clothMat,
    );
    add("belt", loft([[0.09, 0.128, 0.163], [0.094, 0.14, 0.175], [0.136, 0.137, 0.172], [0.14, 0.125, 0.16]]), leather);
    add("skirt", loft([[0.1, 0.12, 0.155], [0, 0.145, 0.18], [-0.16, 0.18, 0.205], [-0.34, 0.225, 0.225]], 24), clothMat);

    const limb = (a: number, b: number, c: number) => loft([[-0.02, a * 0.75, a * 0.75], [0.04, a, a], [0.4, b, b], [0.96, c, c], [1.02, c * 0.7, c * 0.7]], 12);
    for (const side of ["R", "L"]) {
      add(`upper${side}`, limb(0.072, 0.062, 0.052), clothMat);
      add(`fore${side}`, loft([[-0.04, 0.048, 0.048], [0.05, 0.056, 0.056], [0.55, 0.064, 0.064], [0.86, 0.082, 0.082], [0.9, 0.079, 0.079], [0.84, 0.05, 0.05]], 14), clothMat);
      add(`thigh${side}`, limb(0.094, 0.082, 0.06), clothMat);
      add(`shin${side}`, loft([[-0.03, 0.05, 0.05], [0.03, 0.062, 0.062], [0.12, 0.069, 0.069], [0.18, 0.066, 0.066], [0.4, 0.062, 0.062], [0.85, 0.045, 0.045], [1.05, 0.05, 0.05]], 14), leather);
      const boot = new THREE.CapsuleGeometry(0.047, 0.16, 6, 12);
      boot.rotateZ(Math.PI / 2);
      boot.scale(1, 0.92, 1);
      boot.translate(0.06, -0.035, 0);
      add(`boot${side}`, boot, leather);

      const hand = new THREE.Group();
      hand.matrixAutoUpdate = false;
      this.group.add(hand);
      this.parts[`hand${side}`] = hand;
      const palm = new THREE.SphereGeometry(0.042, 14, 10);
      palm.scale(1.12, 0.86, 0.6);
      add(`palm${side}`, palm, glove, hand);
      for (let i = 0; i < 4; i++) {
        const finger = new THREE.CapsuleGeometry(0.0105, 0.036, 4, 8);
        if (side === "R") {
          finger.rotateX(0.35);
          finger.translate(0.045 - i * 0.022, -0.012, 0.024);
        } else {
          finger.rotateZ(-Math.PI / 2 + (i - 1.5) * 0.22);
          finger.translate(0.062, (i - 1.5) * -0.022, 0);
        }
        add(`finger${side}${i}`, finger, glove, hand);
      }
      const thumb = new THREE.CapsuleGeometry(0.012, 0.034, 4, 8);
      thumb.rotateZ(-1.1);
      thumb.translate(0.03, 0.03, side === "R" ? 0.008 : 0.018);
      add(`thumb${side}`, thumb, glove, hand);
    }

    const wandProfile = [
      [0, -0.085], [0.013, -0.08], [0.0155, -0.068], [0.0105, -0.055], [0.0125, 0.0], [0.0145, 0.045], [0.0115, 0.056], [0.0135, 0.066], [0.0085, 0.08], [0.0068, 0.2], [0.0034, 0.345], [0, 0.35],
    ];
    const wandGeometry = new THREE.LatheGeometry(wandProfile.map(([x, y]) => new THREE.Vector2(x, y)), 12);
    wandGeometry.rotateZ(-Math.PI / 2);
    add("wand", wandGeometry, wood, this.parts.handR);

    const head = new THREE.Group();
    head.matrixAutoUpdate = false;
    this.group.add(head);
    this.parts.head = head;
    const skull = new THREE.SphereGeometry(0.1, 24, 20);
    const skullPos = skull.attributes.position;
    for (let i = 0; i < skullPos.count; i++) {
      const x = skullPos.getX(i);
      const y = skullPos.getY(i);
      const z = skullPos.getZ(i);
      const front = Math.max(0, x) / 0.1;
      const jaw = smooth(0.02, -0.1, y);
      const nose = Math.exp(-((z / 0.014) ** 2) - (((y + 0.012) / 0.026) ** 2)) * front * 0.024;
      const eyes = Math.exp(-(((Math.abs(z) - 0.034) / 0.018) ** 2) - (((y - 0.014) / 0.014) ** 2)) * front * 0.013;
      skullPos.setXYZ(i, x * (1 - jaw * 0.08) + nose - eyes, y * 1.24, z * (0.82 - jaw * 0.24));
    }
    skull.computeVertexNormals();
    add("skull", skull, skin, head);

    const hood = new THREE.SphereGeometry(0.15, 30, 22, 0.86, Math.PI * 2 - 1.72, 0, Math.PI * 0.86);
    hood.rotateY(Math.PI);
    const hoodPos = hood.attributes.position;
    for (let i = 0; i < hoodPos.count; i++) {
      const x = hoodPos.getX(i);
      const y = hoodPos.getY(i);
      const z = hoodPos.getZ(i);
      const back = Math.max(0, -x) / 0.15;
      const high = Math.max(0, y) / 0.15;
      const low = smooth(0, -0.13, y);
      const fold = Math.sin(Math.atan2(z, x) * 9 + y * 26) * 0.004 * (1 + low);
      hoodPos.setXYZ(i, x * (0.98 + low * 0.1) - back * high * 0.055 + high * 0.028 + fold, y * 1.18 + back * high * 0.012, z * (0.88 + low * 0.2) + fold);
    }
    hood.computeVertexNormals();
    add("hood", hood, cloakMat, head);
    add("cowl", loft([[0.12, 0.085, 0.09, -0.01], [0.07, 0.112, 0.118, 0], [0.03, 0.128, 0.15], [-0.02, 0.135, 0.178], [-0.055, 0.128, 0.186]], 26), cloakMat);

    const p = this.points;
    this.capsules = [
      { a: p.lowR, b: p.sideR, r: 0.142 },
      { a: p.lowL, b: p.sideL, r: 0.142 },
      { a: p.shoulderR, b: p.shoulderL, r: 0.098 },
      { a: p.shoulderR, b: p.elbowR, r: 0.09 },
      { a: p.shoulderL, b: p.elbowL, r: 0.09 },
      { a: p.elbowR, b: p.wristR, r: 0.1 },
      { a: p.elbowL, b: p.wristL, r: 0.1 },
      { a: p.hipR, b: p.kneeR, r: 0.115 },
      { a: p.hipL, b: p.kneeL, r: 0.115 },
      { a: p.kneeR, b: p.ankleR, r: 0.085 },
      { a: p.kneeL, b: p.ankleL, r: 0.085 },
    ];
  }

  private place(out: Vec, rootX: number) {
    return out.set(out.x * this.face + rootX, out.y, out.z * this.face);
  }

  private bone(name: string, a: Vec, b: Vec) {
    const y = this.tmp.subVectors(b, a);
    const length = y.length();
    y.divideScalar(length || 1);
    const x = this.tmp2.copy(this.r).cross(y).normalize();
    const z = this.tmp3.crossVectors(x, y);
    this.parts[name].matrix.makeBasis(x, y.multiplyScalar(length), z).setPosition(a);
  }

  private basis(name: string, at: Vec, f: Vec, u: Vec, r: Vec) {
    this.parts[name].matrix.makeBasis(f, u, r).setPosition(at);
  }

  update(state: { rootX: number; strain: number; push: number; fall: number; aim: Vec; time: number; power: number; recoil: number; still: boolean }) {
    const { rootX, strain, push, fall, aim, time, power, recoil, still } = state;
    const p = this.pose;
    const q = this.points;
    blendPose(p, STANCE, BRACED, strain);
    p.pelvis.x -= push * 0.1;
    p.chest.x -= push * 0.14 + recoil * 0.05;
    const standing = 1 - clamp(fall * 4, 0, 1) * (1 - smooth(3.2, 4, fall));
    if (fall > 0) {
      if (fall < 0.62) {
        const t = 1 - Math.pow(1 - fall / 0.62, 1.7);
        blendPose(p, p, FALLEN, t);
        const lift = Math.sin(Math.min(1, fall / 0.62) * Math.PI);
        p.pelvis.y += lift * 0.42;
        p.chest.y += lift * 0.3;
        p.footR.y += lift * 0.75;
        p.footL.y += lift * 0.6;
        p.handR.y += lift * 0.8;
        p.handL.y += lift * 0.7;
      } else if (fall < 2.2) blendPose(p, FALLEN, FALLEN, 0);
      else if (fall < 3.2) blendPose(p, FALLEN, KNEEL, smooth(2.2, 3.1, fall));
      else blendPose(p, KNEEL, p, smooth(3.25, 4.05, fall));
    }
    if (!still) {
      const breath = Math.sin(time * 1.9 + this.face) * 0.007;
      p.chest.y += breath;
      p.chest.x += (Math.sin(time * 27) * 0.0035 + wave(time * 2.1, this.face) * 0.008) * power * standing;
      p.chest.z += Math.sin(time * 23 + 1) * 0.003 * power * standing;
    }
    for (const joint of JOINTS) this.place(p[joint], rootX);

    this.u.subVectors(p.chest, p.pelvis).normalize();
    this.r.set(-0.26 * standing * this.face, 0, this.face);
    this.r.addScaledVector(this.u, -this.r.dot(this.u)).normalize();
    this.f.crossVectors(this.u, this.r);
    const { f, u, r } = this;

    q.shoulderR.copy(p.chest).addScaledVector(r, 0.165).addScaledVector(u, -0.055);
    q.shoulderL.copy(p.chest).addScaledVector(r, -0.165).addScaledVector(u, -0.055);
    q.hipR.copy(p.pelvis).addScaledVector(r, 0.085).addScaledVector(u, -0.02);
    q.hipL.copy(p.pelvis).addScaledVector(r, -0.085).addScaledVector(u, -0.02);
    q.sideR.copy(p.chest).addScaledVector(r, 0.06).addScaledVector(u, -0.12);
    q.sideL.copy(p.chest).addScaledVector(r, -0.06).addScaledVector(u, -0.12);
    q.lowR.copy(p.pelvis).addScaledVector(r, 0.045);
    q.lowL.copy(p.pelvis).addScaledVector(r, -0.045);

    const aimDir = this.tmp.subVectors(aim, q.shoulderR).normalize();
    this.aimDir.lerp(aimDir, still ? 1 : 0.35).normalize();
    const reach = 0.5 + strain * 0.02 - push * 0.09 - recoil * 0.14;
    const aimed = this.tmp2.copy(q.shoulderR).addScaledVector(this.aimDir, reach);
    if (!still) aimed.y += Math.sin(time * 31) * 0.004 * power;
    p.handR.lerp(aimed, standing);

    const pole = this.tmp3.set(0, -1, 0).addScaledVector(r, 0.55);
    solveLimb(q.shoulderR, p.handR, 0.285, 0.265, pole, q.elbowR, q.wristR);
    if (strain > 0 && standing > 0) {
      const brace = this.tmp.copy(q.wristR).addScaledVector(this.aimDir, -0.05).addScaledVector(r, -0.03).addScaledVector(UP, -0.045);
      p.handL.lerp(brace, smooth(0.45, 0.95, strain) * standing);
    }
    pole.set(0, -1, 0).addScaledVector(r, -0.5).addScaledVector(f, -0.3);
    solveLimb(q.shoulderL, p.handL, 0.285, 0.265, pole, q.elbowL, q.wristL);
    pole.copy(f).addScaledVector(r, 0.22).addScaledVector(UP, 0.3);
    solveLimb(q.hipR, p.footR, 0.43, 0.43, pole, q.kneeR, q.ankleR);
    pole.copy(f).addScaledVector(r, -0.34).addScaledVector(UP, 0.3);
    solveLimb(q.hipL, p.footL, 0.43, 0.43, pole, q.kneeL, q.ankleL);

    this.basis("torso", p.pelvis, f, u, r);
    this.basis("belt", p.pelvis, f, u, r);
    this.basis("skirt", p.pelvis, f, u, r);
    this.basis("cowl", p.chest, f, u, r);
    for (const side of ["R", "L"]) {
      this.bone(`upper${side}`, q[`shoulder${side}`], q[`elbow${side}`]);
      this.bone(`fore${side}`, q[`elbow${side}`], q[`wrist${side}`]);
      this.bone(`thigh${side}`, q[`hip${side}`], q[`knee${side}`]);
      this.bone(`shin${side}`, q[`knee${side}`], q[`ankle${side}`]);
      const toe = this.tmp.set(this.face, 0, 0).addScaledVector(r, side === "R" ? 0.12 : -0.7).normalize();
      if (standing < 0.5 && fall < 2.6) toe.lerp(UP, 0.8).normalize();
      const across = this.tmp2.crossVectors(toe, UP).normalize();
      this.basis(`boot${side}`, q[`ankle${side}`], toe, this.tmp3.crossVectors(across, toe), across);
    }

    const handDir = this.tmp.subVectors(q.wristR, q.elbowR).normalize().lerp(this.aimDir, standing).normalize();
    const handR = this.tmp2.copy(r).addScaledVector(handDir, -r.dot(handDir)).normalize();
    const handU = this.tmp3.crossVectors(handR, handDir);
    this.parts.handR.matrix.makeBasis(handDir, handU, handR).setPosition(q.wristR);
    this.tip.copy(q.wristR).addScaledVector(handDir, 0.35);
    const leftDir = this.tmp.subVectors(q.wristL, q.elbowL).normalize();
    const leftR = this.tmp2.copy(r).addScaledVector(leftDir, -r.dot(leftDir)).normalize();
    this.parts.handL.matrix.makeBasis(leftDir, this.tmp3.crossVectors(leftR, leftDir), leftR).setPosition(q.wristL);

    const headAt = q.sideR.clone().lerp(q.sideL, 0.5).addScaledVector(u, 0.31).addScaledVector(f, 0.045);
    const headF = this.tmp.copy(f).lerp(this.tmp2.subVectors(aim, headAt).normalize(), standing * 0.8).normalize();
    const headU = this.tmp3.copy(UP).lerp(u, 1 - standing * 0.6).addScaledVector(headF, 0);
    headU.addScaledVector(headF, -headU.dot(headF)).normalize();
    this.parts.head.matrix.makeBasis(headF, headU, this.tmp2.crossVectors(headF, headU)).setPosition(headAt);
    this.group.updateMatrixWorld(true);
  }

  simulate(steps: number, source: Vec, gust: number, time: number, iterations: number) {
    const chest = this.pose.chest;
    if (!this.draped) {
      this.draped = true;
      this.cloak.drape(chest, this.f, this.u, this.r);
      for (let i = 0; i < 90; i++) {
        this.cloak.step(chest, this.f, this.u, this.r, this.capsules, source, gust * 0.5, i * STEP, iterations);
        if (i % 4 === 0) this.cloak.commit();
      }
    }
    for (let i = 0; i < steps; i++) this.cloak.step(chest, this.f, this.u, this.r, this.capsules, source, gust, time + i * STEP, iterations);
    this.cloak.commit();
  }

  reset() {
    this.draped = false;
  }
}

export function WandDuel({ thumbnail = false }: { thumbnail?: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState<{ phase: Phase; wins: number }>({ phase: "idle", wins: 0 });

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const button = buttonRef.current;
    if (!stage || !canvas) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    let pixelRatio = Math.min(window.devicePixelRatio || 1, thumbnail ? 1 : 1.75);
    renderer.setPixelRatio(pixelRatio);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];
    const track = <T extends THREE.BufferGeometry>(geometry: T) => {
      geometries.push(geometry);
      return geometry;
    };
    const trackMat = <T extends THREE.Material>(material: T) => {
      materials.push(material);
      return material;
    };

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(FOG, 0.021);
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
    const mirrorCamera = new THREE.PerspectiveCamera();
    const set = new THREE.Group();
    scene.add(set);

    const noiseMap = noiseTexture(thumbnail ? 128 : 256);
    const cobble = cobbleSurface(thumbnail ? 256 : 768);
    const masonry = masonrySurface(thumbnail ? 256 : 768);
    const weave = weaveSurface(256);
    textures.push(noiseMap, cobble.map, cobble.normalMap, masonry.map, masonry.normalMap, weave.map, weave.normalMap);

    const skyMat = trackMat(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uTop;
          uniform vec3 uHorizon;
          uniform vec3 uGlow;
          uniform float uTime;
          varying vec3 vDir;
          ${NOISE}
          void main() {
            vec3 dir = normalize(vDir);
            float h = clamp(dir.y, 0.0, 1.0);
            vec3 color = mix(uHorizon, uTop, pow(h, 0.5));
            vec2 p = dir.xz / (h + 0.22);
            float a = fbm(p * 1.3 + vec2(uTime * 0.006, 0.0));
            float b = fbm(p * 2.9 + a * 1.8 - vec2(uTime * 0.01, 0.0));
            float cloud = smoothstep(0.36, 0.78, a * 0.55 + b * 0.5);
            float moon = max(dot(dir, normalize(vec3(0.1, 0.34, -1.0))), 0.0);
            float lit = pow(moon, 14.0);
            color = mix(color, mix(uTop * 0.55, uHorizon * 1.15, b), cloud * 0.8 * smoothstep(0.02, 0.25, h));
            color += uGlow * (lit * (0.35 + 0.65 * (1.0 - cloud)) * 0.75 + pow(moon, 160.0) * 0.9 * (1.0 - cloud * 0.6));
            color = mix(uHorizon, color, smoothstep(-0.02, 0.12, dir.y));
            gl_FragColor = vec4(color, 1.0);
          }
        `,
        uniforms: {
          uTop: { value: new THREE.Color("#10161f") },
          uHorizon: { value: new THREE.Color(FOG) },
          uGlow: { value: new THREE.Color("#c3cbc9") },
          uTime: { value: 0 },
        },
      }),
    );
    const skyGeo = track(new THREE.SphereGeometry(300, 40, 24));
    const sky = new THREE.Mesh(skyGeo, skyMat);
    set.add(sky);

    const skyScene = new THREE.Scene();
    skyScene.add(new THREE.Mesh(skyGeo, skyMat));
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = pmrem.fromScene(skyScene, 0, 1, 1000);
    pmrem.dispose();
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.75;

    const ridge = (z: number, base: number, height: number, color: string, seed: number) => {
      const shape = new THREE.Shape();
      shape.moveTo(-220, -4);
      for (let x = -220; x <= 220; x += 1.6) {
        const y =
          tileFbm((x + 220) / 440, seed * 0.13, 7, seed, 7) * height * 1.35 - height * 0.32 + Math.abs(x) * 0.045;
        shape.lineTo(x, base + Math.max(0, y));
      }
      shape.lineTo(220, -4);
      const mesh = new THREE.Mesh(track(new THREE.ShapeGeometry(shape)), trackMat(new THREE.MeshBasicMaterial({ color, fog: false })));
      mesh.position.z = z;
      set.add(mesh);
    };
    ridge(-190, 0, 44, "#414f5e", 5);
    ridge(-130, -2, 24, "#36434f", 12);

    const random = seeded(17);
    const stoneParts: THREE.BufferGeometry[] = [];
    const stone = (geometry: THREE.BufferGeometry, x: number, y: number, z: number, turn = 0) => {
      if (turn) geometry.rotateY(turn);
      geometry.translate(x, y, z);
      stoneParts.push(boxMapped(geometry, 1 / 3.6));
    };

    const nave = (x: number) => (x < -5.6 ? 15.5 : x < 0.4 ? 15 + (x + 5.6) * 0.75 : x < 3.4 ? 18 - (x - 0.4) * 1.1 : Math.max(5.4, 14 - (x - 3.4) * 2.5));
    const facadeZ = -25;
    stone(
      ruinedWall(-8, 9, nave, [
        pointedArch(-0.6, 5, 6.2, 9.6, 13.4),
        pointedArch(-0.6, 3, 0.02, 2.7, 4.7),
        pointedArch(-5.6, 1.1, 5, 8.2, 9.8),
        pointedArch(4.9, 1.1, 3.6, 6.2, 7.7),
      ], 1.5, random),
      0, 0, facadeZ,
    );
    stone(archRing(-0.6, 5, 6.2, 9.6, 13.4, 0.3, 2.1), 0, 0, facadeZ);
    stone(archRing(-0.6, 3, 0, 2.7, 4.7, 0.34, 2.3), 0, 0, facadeZ);
    stone(archRing(-0.6, 2.2, 0, 2.6, 4.2, 0.3, 1.9), 0, 0, facadeZ);
    for (const [cx, spring, apex] of [[-2.2, 8.7, 10], [-0.6, 8.9, 10.4], [1, 8.7, 10]]) stone(archRing(cx, 1.32, 6.2, spring, apex, 0.12, 0.34), 0, 0, facadeZ);
    const rose = new THREE.TorusGeometry(0.82, 0.1, 6, 28);
    stone(rose, -0.6, 11.4, facadeZ);
    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.BoxGeometry(0.09, 0.8, 0.2);
      spoke.translate(0, 0.42, 0);
      spoke.rotateZ((i / 6) * Math.PI * 2);
      stone(spoke, -0.6, 11.4, facadeZ);
    }
    for (const [x, h] of [[-8.2, 17], [-3.8, 14.2], [3, 11.5], [8.4, 6.2]]) {
      stone(new THREE.BoxGeometry(1, h, 2.4), x, h / 2, facadeZ + 0.7);
      stone(new THREE.BoxGeometry(1.2, h * 0.5, 3.3), x, h * 0.25, facadeZ + 1);
    }
    const spire = new THREE.ConeGeometry(0.75, 4, 4);
    stone(spire, -8.2, 19, facadeZ + 0.7, Math.PI / 4);
    stone(new THREE.BoxGeometry(5, 26, 5), -13.4, 13, facadeZ - 3);
    for (let i = 0; i < 5; i++) if (i !== 3) stone(new THREE.BoxGeometry(0.62, 1, 0.62), -15.4 + i, 26.4, facadeZ - 0.7);

    const arcade = (x: number, zNear: number, bays: number, bay: number, profile: (t: number) => number, turn: number) => {
      const length = bays * bay;
      const spring = 2.9;
      const holes: THREE.Path[] = [];
      for (let i = 0; i < bays; i++) if (profile((i + 0.5) / bays) > 5.2) holes.push(pointedArch((i + 0.5) * bay, bay * 0.7, 0.02, spring, 4.6));
      const center = zNear - length / 2;
      const shifted = (geometry: THREE.BufferGeometry) => geometry.translate(-length / 2, 0, 0);
      stone(shifted(ruinedWall(0, length, (at) => profile(at / length), holes, 0.9, random)), x, 0, center, turn);
      for (let i = 0; i < bays; i++) {
        if (profile((i + 0.5) / bays) <= 5.2) continue;
        stone(shifted(archRing((i + 0.5) * bay, bay * 0.7, 0, spring, 4.6, 0.2, 1.25)), x, 0, center, turn);
      }
      for (let i = 0; i <= bays; i++) {
        const top = profile(clamp(i / bays, 0.01, 0.99));
        const column = columnGeometry(Math.min(4.6, top), 0.2, top < 4.6);
        column.translate(i * bay, 0, 0.62);
        stone(shifted(column), x, 0, center, turn);
      }
    };
    arcade(-7.4, -3, 6, 3.3, (t) => 6.6 + Math.sin(t * 9) * 0.5 - smooth(0.2, 0, t) * 3.8, Math.PI / 2);
    arcade(8, -5, 5, 3.3, (t) => (t < 0.36 ? 2 + t * 3 : 5.9 + Math.sin(t * 13) * 0.5), -Math.PI / 2);

    const drum = columnGeometry(2.6, 0.3, true);
    drum.rotateZ(Math.PI / 2 + 0.08);
    stone(drum, 6.4, 0.48, -4.8, 0.4);
    const stump = columnGeometry(1.7, 0.3, true);
    stone(stump, -5.1, 0, -5.2);

    const stoneMat = trackMat(new THREE.MeshStandardMaterial({ map: masonry.map, normalMap: masonry.normalMap, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.86, color: "#b4b3ae" }));
    const merged = mergeGeometries(stoneParts);
    stoneParts.forEach((geometry) => geometry.dispose());
    const ruins = new THREE.Mesh(track(merged), stoneMat);
    ruins.castShadow = true;
    ruins.receiveShadow = true;
    set.add(ruins);

    const blockGeo = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2);
    const blockPos = blockGeo.attributes.position;
    for (let i = 0; i < blockPos.count; i++) {
      const x = blockPos.getX(i);
      const y = blockPos.getY(i);
      const z = blockPos.getZ(i);
      const key = Math.round(x * 2 + 1) + Math.round(y * 2 + 1) * 3 + Math.round(z * 2 + 1) * 9;
      const corner = Math.abs(x) + Math.abs(y) + Math.abs(z) > 1.2 ? 0.86 : 1.02;
      blockPos.setXYZ(i, x * corner + (hash2(key, 1, 5) - 0.5) * 0.16, y * corner + (hash2(key, 2, 5) - 0.5) * 0.16, z * corner + (hash2(key, 3, 5) - 0.5) * 0.16);
    }
    const blockFlat = track(boxMapped(blockGeo, 0.22));
    blockFlat.computeVertexNormals();
    const piles: [number, number, number, number, number][] = [
      [5.6, -22, 5, 1.2, 240],
      [-6.2, -5, 1.9, 0.4, 80],
      [7, -7.5, 2.6, 0.7, 170],
      [-3.4, -22.5, 3, 0.5, 80],
      [6, -2.4, 1.2, 0.3, 26],
    ];
    const scatter = 170;
    const rubble = new THREE.InstancedMesh(blockFlat, stoneMat, piles.reduce((sum, pile) => sum + pile[4], 0) + scatter);
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const tint = new THREE.Color();
    let index = 0;
    const between = (a: number, b: number) => lerp(a, b, random());
    const dropBlock = (x: number, y: number, z: number, s: number) => {
      quaternion.setFromEuler(euler.set(random() * 6, random() * 6, random() * 6));
      matrix.compose(v3(x, y, z), quaternion, v3(s * between(0.9, 1.7), s * between(0.6, 1), s));
      rubble.setMatrixAt(index, matrix);
      rubble.setColorAt(index, tint.setScalar(between(0.55, 1)));
      index++;
    };
    for (const [cx, cz, radius, height, count] of piles) {
      for (let i = 0; i < count; i++) {
        const angle = random() * Math.PI * 2;
        const d = Math.sqrt(random());
        const s = between(0.1, 0.52) * (1.15 - d * 0.6);
        dropBlock(cx + Math.cos(angle) * d * radius, s * 0.3 + (1 - d) * height * random(), cz + Math.sin(angle) * d * radius * 0.7, s);
      }
    }
    for (let i = 0; i < scatter; i++) {
      const s = between(0.03, 0.13);
      const x = between(-7, 7.6);
      const z = between(-14, 4);
      dropBlock(x, s * 0.2, z, Math.abs(z) < 2 ? s * 0.45 : s);
    }
    rubble.castShadow = true;
    rubble.receiveShadow = true;
    set.add(rubble);

    const bladeGeo = track(new THREE.BufferGeometry());
    bladeGeo.setAttribute("position", new THREE.Float32BufferAttribute([-0.012, 0, 0, 0.012, 0, 0, -0.007, 0.5, 0.05, 0.007, 0.5, 0.05, 0, 1, 0.2], 3));
    bladeGeo.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
    bladeGeo.computeVertexNormals();
    const grassCount = thumbnail ? 700 : 2600;
    const grass = new THREE.InstancedMesh(bladeGeo, trackMat(new THREE.MeshStandardMaterial({ color: "#3a4632", roughness: 0.8, side: THREE.DoubleSide })), grassCount);
    let tuftX = 0;
    let tuftZ = 0;
    for (let i = 0; i < grassCount; i++) {
      if (i % 22 === 0) {
        const side = random();
        tuftX = side < 0.42 ? between(-7, -5.2) : side < 0.84 ? between(5.4, 7.6) : between(-6, 6);
        tuftZ = side < 0.84 ? between(-15, 0.5) : between(-13, -4);
      }
      const h = between(0.08, 0.34);
      quaternion.setFromEuler(euler.set(between(-0.3, 0.3), random() * 6.3, between(-0.3, 0.3)));
      matrix.compose(v3(tuftX + between(-0.22, 0.22), 0, tuftZ + between(-0.22, 0.22)), quaternion, v3(1, h, h));
      grass.setMatrixAt(i, matrix);
      grass.setColorAt(i, tint.setHSL(between(0.17, 0.27), 0.3, between(0.35, 0.8)));
    }
    grass.receiveShadow = true;
    set.add(grass);

    const mirrorTarget = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    const groundUniforms = {
      uMirror: { value: mirrorTarget.texture },
      uMirrorMatrix: { value: new THREE.Matrix4() },
      uNoise: { value: noiseMap },
      uTime: { value: 0 },
      uMirrorOn: { value: thumbnail ? 0 : 1 },
    };
    cobble.map.repeat.set(42, 42);
    cobble.normalMap.repeat.set(42, 42);
    const groundMat = trackMat(
      new THREE.MeshStandardMaterial({ map: cobble.map, normalMap: cobble.normalMap, normalScale: new THREE.Vector2(1.15, 1.15), roughness: 1, envMapIntensity: 0.5, color: "#a4a8ae" }),
    );
    groundMat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, groundUniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform mat4 uMirrorMatrix;\nvarying vec3 vWorld;\nvarying vec4 vMirror;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvec4 worldAt = modelMatrix * vec4(transformed, 1.0);\nvWorld = worldAt.xyz;\nvMirror = uMirrorMatrix * worldAt;");
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform sampler2D uMirror;\nuniform sampler2D uNoise;\nuniform float uTime;\nuniform float uMirrorOn;\nvarying vec3 vWorld;\nvarying vec4 vMirror;",
        )
        .replace(
          "#include <map_fragment>",
          /* glsl */ `
            #include <map_fragment>
            float stoneHeight = texture2D(normalMap, vNormalMapUv).a;
            float lowGround = texture2D(uNoise, vWorld.xz * 0.055 + 0.13).r * 0.7 + texture2D(uNoise, vWorld.xz * 0.19).g * 0.3;
            lowGround += 0.13 * exp(-dot(vWorld.xz - vec2(-0.6, 3.6), vWorld.xz - vec2(-0.6, 3.6)) * 0.09);
            float wet = smoothstep(0.42, 0.64, lowGround);
            float puddle = smoothstep(-0.05, 0.16, wet * 1.0 - stoneHeight - 0.1);
            diffuseColor.rgb *= mix(0.95, 0.5, wet) * (0.75 + 0.5 * texture2D(uNoise, vWorld.xz * 0.11).b);
            diffuseColor.rgb *= mix(1.0, 0.12, puddle);
          `,
        )
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(0.68, 0.42, wet), 0.36, puddle);")
        .replace(
          "#include <normal_fragment_maps>",
          /* glsl */ `
            #include <normal_fragment_maps>
            vec2 ripple = texture2D(uNoise, vWorld.xz * 1.7 + uTime * 0.05).rg - texture2D(uNoise, vWorld.xz * 1.9 - uTime * 0.04).gr;
            vec3 still = normalize(nonPerturbedNormal + (viewMatrix * vec4(ripple.x, 0.0, ripple.y, 0.0)).xyz * 0.035);
            normal = normalize(mix(normal, still, puddle));
          `,
        )
        .replace(
          "#include <opaque_fragment>",
          /* glsl */ `
            vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
            vec2 mirrorUv = vMirror.xy / vMirror.w + vec2(worldNormal.x * 0.06, worldNormal.z * 0.1) * mix(1.0, 0.5, puddle);
            float fresnel = 0.03 + 0.97 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
            vec3 mirrored = min(textureLod(uMirror, mirrorUv, mix(4.6, 1.2, puddle)).rgb, vec3(1.6));
            outgoingLight += mirrored * fresnel * mix(mix(0.3, 0.75, wet), 1.0, puddle) * uMirrorOn;
            #include <opaque_fragment>
          `,
        );
    };
    const ground = new THREE.Mesh(track(new THREE.PlaneGeometry(110, 110)), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    scene.add(new THREE.HemisphereLight("#8ba3bf", "#1a1c1c", 0.55));
    const moon = new THREE.DirectionalLight("#bdd0e6", 2.6);
    moon.position.set(4.5, 11, -14);
    moon.target.position.set(0, 0, -2);
    moon.castShadow = true;
    moon.shadow.mapSize.setScalar(thumbnail ? 512 : 2048);
    moon.shadow.camera.left = -12;
    moon.shadow.camera.right = 12;
    moon.shadow.camera.top = 12;
    moon.shadow.camera.bottom = -12;
    moon.shadow.camera.far = 40;
    moon.shadow.bias = -0.0004;
    moon.shadow.normalBias = 0.03;
    moon.shadow.radius = 3;
    set.add(moon, moon.target);

    const fill = new THREE.DirectionalLight("#93a7bd", 0.85);
    fill.position.set(-7, 5, 9);
    set.add(fill);

    const player = new Duelist(1, { cloak: "#7a2f20", lining: "#e0a080", cloth: "#4a4038", skin: "#b98d70", metal: 0 }, weave, geometries, materials);
    const rival = new Duelist(-1, { cloak: "#1d3a35", lining: "#8fb8a8", cloth: "#2a3233", skin: "#5f645d", metal: 0.35 }, weave, geometries, materials);
    scene.add(player.group, rival.group);

    const clashLight = new THREE.PointLight("#ffffff", 30, 0, 2);
    clashLight.castShadow = !thumbnail;
    clashLight.shadow.mapSize.setScalar(512);
    clashLight.shadow.camera.near = 0.15;
    clashLight.shadow.camera.far = 14;
    clashLight.shadow.bias = -0.004;
    clashLight.shadow.radius = 3;
    const playerLight = new THREE.PointLight(PLAYER.mid, 4, 0, 2);
    const rivalLight = new THREE.PointLight(RIVAL.mid, 4, 0, 2);
    scene.add(clashLight, playerLight, rivalLight);

    const stripGeo = track(new THREE.PlaneGeometry(1, 1));
    stripGeo.translate(0, 0.5, 0);
    const makeBolt = (pal: Palette, seed: number, filaments: number) => {
      const material = trackMat(boltMaterial(pal, seed, filaments));
      const mesh = new THREE.Mesh(stripGeo, material);
      mesh.frustumCulled = false;
      scene.add(mesh);
      return { mesh, uniforms: material.uniforms };
    };
    const playerBolt = makeBolt(PLAYER, 1.3, 7);
    const rivalBolt = makeBolt(RIVAL, 57.9, 7);
    const strikes = [PLAYER, RIVAL, PLAYER, RIVAL].map((pal, i) => ({ ...makeBolt(pal, 100 + i * 31, 3), life: 0 }));
    let nextStrike = 0.4;

    const plasma = new THREE.Mesh(track(new THREE.PlaneGeometry(1, 1)), trackMat(plasmaMaterial()));
    plasma.frustumCulled = false;
    scene.add(plasma);
    const plasmaUniforms = (plasma.material as THREE.ShaderMaterial).uniforms;

    const lit = {
      uClash: { value: v3() },
      uClashColor: { value: new THREE.Color() },
      uClashPower: { value: 0 },
      uTipA: { value: v3() },
      uTipB: { value: v3() },
      uColorA: { value: PLAYER.mid.clone() },
      uColorB: { value: RIVAL.mid.clone() },
    };
    const time$ = { value: 0 };

    const mistGeo = track(new THREE.PlaneGeometry(1, 1));
    const mistLayers: [number, number, number][] = [[-20, 60, 0.6], [-13, 44, 0.42], [-8, 34, 0.36], [-4, 26, 0.3], [-1.4, 20, 0.24], [1.6, 16, 0.16]];
    mistLayers.forEach(([z, width, density], i) => {
      const material = trackMat(
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: { ...lit, uTime: time$, uNoise: { value: noiseMap }, uDensity: { value: density }, uSeed: { value: i * 0.37 }, uFog: { value: new THREE.Color("#54616e") } },
          vertexShader: /* glsl */ `
            varying vec3 vWorld;
            varying vec2 vUv;
            void main() {
              vUv = uv;
              vec4 world = modelMatrix * vec4(position, 1.0);
              vWorld = world.xyz;
              gl_Position = projectionMatrix * viewMatrix * world;
            }
          `,
          fragmentShader: /* glsl */ `
            uniform sampler2D uNoise;
            uniform float uTime;
            uniform float uDensity;
            uniform float uSeed;
            uniform vec3 uFog;
            varying vec3 vWorld;
            varying vec2 vUv;
            ${LIT_BY_CLASH}
            void main() {
              vec2 p = vec2(vWorld.x + vWorld.z * 0.6, vWorld.y * 1.7) * 0.052 + uSeed;
              float a = texture2D(uNoise, p + vec2(uTime * 0.006, 0.0)).r;
              float b = texture2D(uNoise, p * 2.7 + vec2(-uTime * 0.011, a * 0.35 - uTime * 0.004)).g;
              float body = smoothstep(0.34, 0.86, a * 0.6 + b * 0.5);
              float height = exp(-max(vWorld.y, 0.0) * 0.62) * smoothstep(0.0, 0.5, vWorld.y);
              float edge = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
              float near = 1.0 / (1.0 + dot(vWorld - uClash, vWorld - uClash) * 0.22);
              float alpha = body * (height + near * 0.16) * edge * uDensity;
              gl_FragColor = vec4(uFog * 0.75 + clashGlow(vWorld) * 0.95, alpha);
            }
          `,
        }),
      );
      const mesh = new THREE.Mesh(mistGeo, material);
      mesh.scale.set(width, 9, 1);
      mesh.position.set(0, 4.5, z);
      mesh.renderOrder = i - 10;
      set.add(mesh);
    });

    const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
    const rainCount = thumbnail ? 300 : 1100;
    const rainGeo = track(new THREE.InstancedBufferGeometry());
    rainGeo.setAttribute("position", new THREE.BufferAttribute(quad, 3));
    rainGeo.setIndex([0, 1, 2, 0, 2, 3]);
    rainGeo.setAttribute("seed", new THREE.InstancedBufferAttribute(Float32Array.from({ length: rainCount * 4 }, () => Math.random()), 4));
    rainGeo.instanceCount = rainCount;
    const rain = new THREE.Mesh(
      rainGeo,
      trackMat(
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: { ...lit, uTime: time$ },
          vertexShader: /* glsl */ `
            attribute vec4 seed;
            uniform float uTime;
            varying vec3 vLight;
            varying vec2 vQuad;
            ${LIT_BY_CLASH}
            void main() {
              float speed = 5.5 + seed.w * 2.5;
              float y = mod(seed.y * 7.0 - uTime * speed, 7.0);
              vec3 p = vec3((seed.x - 0.5) * 15.0 - y * 0.06, y, (seed.z - 0.62) * 13.0);
              vec4 mv = viewMatrix * vec4(p, 1.0);
              mv.xy += vec2(position.x * 0.0028 + position.y * 0.005, position.y * 0.085);
              vLight = vec3(0.16, 0.2, 0.25) * 0.55 + clashGlow(p) * 0.55;
              vQuad = position.xy;
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: /* glsl */ `
            varying vec3 vLight;
            varying vec2 vQuad;
            void main() {
              gl_FragColor = vec4(vLight * (1.0 - abs(vQuad.x)) * (1.0 - vQuad.y * vQuad.y) * 0.5, 1.0);
            }
          `,
        }),
      ),
    );
    rain.frustumCulled = false;
    rain.visible = !reduce;
    scene.add(rain);

    const sparkPos = new Float32Array(MAX_SPARKS * 3);
    const sparkVel = new Float32Array(MAX_SPARKS * 3);
    const sparkColor = new Float32Array(MAX_SPARKS * 3);
    const sparkSize = new Float32Array(MAX_SPARKS);
    const sparkHeat = new Float32Array(MAX_SPARKS);
    const sparkCool = new Float32Array(MAX_SPARKS);
    const sparkKind = new Uint8Array(MAX_SPARKS);
    const sparkPal = new Uint8Array(MAX_SPARKS);
    const sparkGround = new Uint8Array(MAX_SPARKS);
    let sparkCursor = 0;
    const sparkGeo = track(new THREE.InstancedBufferGeometry());
    sparkGeo.setAttribute("position", new THREE.BufferAttribute(quad, 3));
    sparkGeo.setIndex([0, 1, 2, 0, 2, 3]);
    const sparkAttributes = {
      iPos: new THREE.InstancedBufferAttribute(sparkPos, 3),
      iVel: new THREE.InstancedBufferAttribute(sparkVel, 3),
      iColor: new THREE.InstancedBufferAttribute(sparkColor, 3),
      iSize: new THREE.InstancedBufferAttribute(sparkSize, 1),
    };
    for (const [name, attribute] of Object.entries(sparkAttributes)) {
      attribute.setUsage(THREE.DynamicDrawUsage);
      sparkGeo.setAttribute(name, attribute);
    }
    sparkGeo.instanceCount = MAX_SPARKS;
    const sparks = new THREE.Mesh(
      sparkGeo,
      trackMat(
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          vertexShader: /* glsl */ `
            attribute vec3 iPos;
            attribute vec3 iVel;
            attribute vec3 iColor;
            attribute float iSize;
            varying vec3 vColor;
            varying vec2 vQuad;
            void main() {
              vec4 head = viewMatrix * vec4(iPos, 1.0);
              vec4 tail = viewMatrix * vec4(iPos - iVel * 0.022, 1.0);
              vec2 streak = head.xy - tail.xy;
              float len = length(streak);
              vec2 along = len > 0.0005 ? streak / len : vec2(0.0, 1.0);
              vec2 across = vec2(-along.y, along.x);
              vec4 mv = mix(head, tail, 0.5);
              mv.xy += along * position.y * (len * 0.5 + iSize) + across * position.x * iSize;
              vColor = iColor;
              vQuad = position.xy;
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: /* glsl */ `
            varying vec3 vColor;
            varying vec2 vQuad;
            void main() {
              float body = pow(1.0 - abs(vQuad.x), 2.0) * (1.0 - vQuad.y * vQuad.y) * (0.45 + 0.55 * smoothstep(-1.0, 0.8, vQuad.y));
              gl_FragColor = vec4(vColor * body, 1.0);
            }
          `,
        }),
      ),
    );
    sparks.frustumCulled = false;
    scene.add(sparks);

    const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: thumbnail ? 0 : 4 }));
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.62, 1);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    const grade = new ShaderPass(GRADE);
    composer.addPass(grade);

    let phase: Phase = "idle";
    let phaseTime = 0;
    let clash = 0.5;
    let clashVel = 0;
    let playerPower = 0.45;
    let rivalPower = 0.45;
    let holding = false;
    let wiggle = 0;
    let surge = 0;
    let surgeWarn = 0;
    let nextSurge = rand(2.2, 3.6);
    let shake = 0;
    let flash = 0;
    let wins = 0;
    let grow = 0;
    let playerPulse = -1;
    let rivalPulse = -1;
    let charge = 0;
    let gap = 2.45;
    let lastPointer: { x: number; y: number } | null = null;
    let lastPointerTime = 0;
    let time = 0;
    let clothDebt = 0;
    let sparkBudget = 0;
    let emberBudget = 0;
    let slowFrames = 0;
    let frame = 0;
    let last = performance.now();
    let running = false;
    let visible = true;
    let yaw = 0.3;
    let distance = 10;

    const tipL = v3(-1.5, 1.35, 0);
    const tipR = v3(1.5, 1.35, 0);
    const point = v3(0, 1.4, 0);
    const axis = v3(1, 0, 0);
    const ahead = v3();
    const look = v3();
    const projected = v3();
    const scratch = new THREE.Color();
    const warm = new THREE.Color("#fff0d8");
    const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(pixelRatio);
      composer.setSize(w, h);
      mirrorTarget.setSize(Math.max(2, Math.round(w * pixelRatio * 0.5)), Math.max(2, Math.round(h * pixelRatio * 0.5)));
      const aspect = w / h;
      const narrow = 1 - smooth(0.6, 1.05, aspect);
      const nextGap = lerp(2.45, 2, narrow);
      if (nextGap !== gap) {
        gap = nextGap;
        player.reset();
        rival.reset();
      }
      yaw = lerp(0.3, 0.86, narrow);
      camera.aspect = aspect;
      camera.fov = lerp(32, 42, narrow);
      const half = Math.tan((camera.fov * Math.PI) / 360);
      distance = Math.max((gap * Math.cos(yaw) + 0.95) / (half * aspect) + gap * Math.sin(yaw), 2.5 / half);
      set.rotation.y = -yaw;
      camera.updateProjectionMatrix();
      grade.uniforms.uAspect.value = aspect;
    };

    const setPhase = (next: Phase) => {
      phase = next;
      phaseTime = 0;
      if (next === "won") wins += 1;
      if (!thumbnail) setStatus({ phase: next, wins });
    };

    const emit = (origin: Vec, kind: number, pal: number, speed: number, lean: number) => {
      const i = sparkCursor;
      sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
      const k = i * 3;
      sparkPos[k] = origin.x + rand(-0.04, 0.04);
      sparkPos[k + 1] = origin.y + rand(-0.04, 0.04);
      sparkPos[k + 2] = origin.z + rand(-0.04, 0.04);
      if (kind === 0) {
        const angle = rand(0, Math.PI * 2);
        const s = speed * Math.pow(Math.random(), 0.6);
        sparkVel[k] = lean * rand(0, 0.5) * speed + rand(-0.22, 0.22) * speed;
        sparkVel[k + 1] = Math.sin(angle) * s + 0.9;
        sparkVel[k + 2] = Math.cos(angle) * s;
        sparkSize[i] = rand(0.005, 0.013);
        sparkCool[i] = rand(0.55, 1.3);
      } else {
        sparkVel[k] = rand(-0.7, 0.7);
        sparkVel[k + 1] = rand(0.1, 1.1);
        sparkVel[k + 2] = rand(-0.7, 0.7);
        sparkSize[i] = rand(0.004, 0.009);
        sparkCool[i] = rand(0.3, 0.7);
      }
      sparkHeat[i] = 1;
      sparkKind[i] = kind;
      sparkPal[i] = pal;
      sparkGround[i] = 0;
    };

    const explode = (origin: Vec, pal: number, lean: number) => {
      for (let i = 0; i < (reduce ? 250 : 900); i++) emit(origin, 0, pal, rand(2, 8), lean);
      for (let i = 0; i < 160; i++) emit(origin, 1, pal, 1, 0);
      shake = 1;
      flash = 1;
    };

    const ramp = (pal: Palette, heat: number) => {
      const t = clamp(1 - heat, 0, 0.999) * (pal.ramp.length - 1);
      const i = Math.floor(t);
      return scratch.copy(pal.ramp[i]).lerp(pal.ramp[i + 1], t - i);
    };

    const press = () => {
      holding = true;
      if (phase === "idle" && grow > 0.6) setPhase("duel");
    };
    const release = () => {
      holding = false;
      lastPointer = null;
    };

    const updateRules = (dt: number) => {
      if (thumbnail) {
        holding = Math.sin(time * 0.9) > -0.2;
        if (phase === "idle") phase = "duel";
      }
      if (phase === "idle") {
        grow = Math.min(1, grow + dt * 1.5);
        playerPower = lerp(playerPower, 0.42, dt * 2);
        rivalPower = lerp(rivalPower, 0.42, dt * 2);
        clash = lerp(clash, 0.5 + Math.sin(time * 0.8) * 0.03, dt * 3);
        if (holding && grow >= 1) setPhase("duel");
      } else if (phase === "duel") {
        grow = Math.min(1, grow + dt * 1.5);
        const goal = holding ? clamp(0.82 + wiggle * 0.55, 0, 1.45) : 0.18;
        playerPower = lerp(playerPower, goal, dt * (holding ? 3.2 : 1.6));
        nextSurge -= dt;
        if (nextSurge <= 0 && surge <= 0 && surgeWarn <= 0) surgeWarn = 0.6;
        if (surgeWarn > 0) {
          surgeWarn -= dt;
          if (surgeWarn <= 0) {
            surge = rand(0.6, 0.95);
            nextSurge = rand(2, 3.8);
            rivalPulse = 0;
          }
        }
        if (surge > 0) surge -= dt;
        const pressure = Math.min(0.25, phaseTime * 0.012);
        rivalPower = lerp(rivalPower, 0.7 + pressure + wave(time * 0.7, 3) * 0.12 + (surge > 0 ? 0.5 : 0), dt * 4);
        clashVel = lerp(clashVel, (playerPower - rivalPower) * 0.6, dt * 5);
        clash += clashVel * dt;
        if (thumbnail) clash = clamp(clash, 0.3, 0.7);
        if (clash >= 0.95) {
          clash = 0.95;
          setPhase("won");
          explode(tipR, 0, 0.8);
        } else if (clash <= 0.05) {
          clash = 0.05;
          setPhase("lost");
          explode(tipL, 1, -0.8);
        }
      } else {
        playerPower = lerp(playerPower, phase === "won" ? 0.7 : 0, dt * 3);
        rivalPower = lerp(rivalPower, phase === "won" ? 0 : 0.7, dt * 3);
        if (phaseTime > 1) grow = 0;
        if (phaseTime > FALL_END) {
          clash = 0.5;
          clashVel = 0;
          surge = 0;
          surgeWarn = 0;
          playerPower = 0.2;
          rivalPower = 0.2;
          nextSurge = rand(2.2, 3.6);
          setPhase("idle");
        }
      }
      if (playerPulse >= 0) {
        playerPulse += dt * 4.5;
        if (playerPulse > 1) {
          playerPulse = -1;
          flash = Math.max(flash, 0.4);
        }
      }
      if (rivalPulse >= 0) {
        rivalPulse += dt * 4.5;
        if (rivalPulse > 1) {
          rivalPulse = -1;
          flash = Math.max(flash, 0.55);
          shake = Math.max(shake, 0.5);
        }
      }
    };

    const updateSparks = (dt: number) => {
      for (let i = 0; i < MAX_SPARKS; i++) {
        const k = i * 3;
        if (sparkHeat[i] <= 0) {
          sparkSize[i] = 0;
          continue;
        }
        if (sparkKind[i] === 1) {
          const drag = 1 - dt * 1.6;
          sparkVel[k] = sparkVel[k] * drag + Math.sin(time * 3.1 + i) * dt * 1.6;
          sparkVel[k + 1] = sparkVel[k + 1] * drag + (0.9 + Math.sin(time * 2.3 + i * 1.7) * 0.8) * dt;
          sparkVel[k + 2] = sparkVel[k + 2] * drag + Math.cos(time * 2.7 + i * 1.3) * dt * 1.6;
          sparkHeat[i] -= dt * sparkCool[i];
        } else if (!sparkGround[i]) {
          const drag = 1 - dt * 0.9;
          sparkVel[k] *= drag;
          sparkVel[k + 1] = sparkVel[k + 1] * drag - 9.8 * dt;
          sparkVel[k + 2] *= drag;
          sparkHeat[i] -= dt * sparkCool[i] * 0.6;
        } else {
          const friction = Math.pow(0.02, dt);
          sparkVel[k] *= friction;
          sparkVel[k + 2] *= friction;
          sparkHeat[i] -= dt * sparkCool[i] * 0.9;
        }
        sparkPos[k] += sparkVel[k] * dt;
        sparkPos[k + 1] += sparkVel[k + 1] * dt;
        sparkPos[k + 2] += sparkVel[k + 2] * dt;
        if (sparkKind[i] === 0 && sparkPos[k + 1] < 0.02) {
          sparkPos[k + 1] = 0.02;
          if (sparkVel[k + 1] < -1.1) {
            sparkVel[k + 1] *= -rand(0.2, 0.42);
            sparkVel[k] = sparkVel[k] * 0.6 + rand(-0.4, 0.4);
            sparkVel[k + 2] = sparkVel[k + 2] * 0.6 + rand(-0.4, 0.4);
          } else {
            sparkVel[k + 1] = 0;
            sparkGround[i] = 1;
          }
        }
        const heat = Math.max(0, sparkHeat[i]);
        const color = ramp(sparkPal[i] === 0 ? PLAYER : RIVAL, heat);
        const brightness = (sparkKind[i] === 1 ? 2.6 * (0.6 + 0.4 * Math.sin(time * 14 + i)) : 6) * Math.min(1, heat * 3);
        sparkColor[k] = color.r * brightness;
        sparkColor[k + 1] = color.g * brightness;
        sparkColor[k + 2] = color.b * brightness;
      }
      for (const attribute of Object.values(sparkAttributes)) attribute.needsUpdate = true;
    };

    const update = (real: number) => {
      const resolvedNow = phase === "won" || phase === "lost";
      const dt = real * (resolvedNow && !reduce ? lerp(0.22, 1, smooth(0.1, 0.42, phaseTime)) : 1);
      time += dt;
      phaseTime += dt;
      wiggle = Math.max(0, wiggle - dt * 1.6);
      shake = Math.max(0, shake - real * 1.7);
      flash = Math.max(0, flash - dt * 3.2);
      updateRules(dt);

      const resolved = phase === "won" || phase === "lost";
      const fade = resolved ? 1 - smooth(0.05, 0.5, phaseTime) : 1;
      const warn = surgeWarn > 0 ? 1 - Math.abs(surgeWarn / 0.6 - 0.5) * 2 : 0;
      const rivalShown = rivalPower + (surge > 0 ? 0.25 : 0);

      const aimFor = (winner: boolean, from: Vec, direction: number) => {
        if (!resolved) return point;
        return ahead.set(from.x + direction * 3, winner ? lerp(1.4, 0.7, smooth(0.6, 1.6, phaseTime) * (1 - smooth(3.2, 4, phaseTime))) : 1.4, 0);
      };
      const loss = clamp((0.5 - clash) * 2, -1, 1);
      player.update({
        rootX: -gap,
        strain: resolved ? 0.25 * (1 - smooth(0.4, 1.4, phaseTime)) : clamp((playerPower - 0.35) * 1.25 + Math.max(0, loss) * 0.5, 0, 1),
        push: resolved ? 0 : Math.max(0, loss),
        fall: phase === "lost" ? phaseTime : 0,
        aim: aimFor(phase === "won", tipL, 1),
        time,
        power: resolved ? 0 : playerPower,
        recoil: flash * 0.5,
        still: reduce,
      });
      rival.update({
        rootX: gap,
        strain: resolved ? 0.25 * (1 - smooth(0.4, 1.4, phaseTime)) : clamp((rivalShown - 0.4) * 0.95 + Math.max(0, -loss) * 0.5, 0, 1),
        push: resolved ? 0 : Math.max(0, -loss),
        fall: phase === "won" ? phaseTime : 0,
        aim: aimFor(phase === "lost", tipR, -1),
        time,
        power: resolved ? 0 : rivalShown,
        recoil: warn,
        still: reduce,
      });
      tipL.copy(player.tip);
      tipR.copy(rival.tip);
      if (!resolved) {
        point.lerpVectors(tipL, tipR, clash);
        const arch = Math.sin(clash * Math.PI);
        point.y += (0.07 + wave(time * 1.7, 9) * 0.035) * arch;
        point.z += wave(time * 1.3, 4) * 0.04 * arch;
      }

      const strength = resolved ? shake * 1.6 : grow * (0.24 + playerPower * 0.34 + rivalShown * 0.34 + flash * 0.6);
      clothDebt = Math.min(clothDebt + dt, 4 * STEP);
      const steps = Math.floor(clothDebt / STEP);
      clothDebt -= steps * STEP;
      const gust = reduce ? 0.12 : strength;
      player.simulate(steps, point, gust, time, thumbnail ? 4 : 6);
      rival.simulate(steps, point, gust, time, thumbnail ? 4 : 6);

      const burning = !resolved && grow > 0.92;
      if (burning) {
        const heat = phase === "duel" ? 0.7 + Math.abs(playerPower - rivalPower) * 1.6 + flash * 2 : 0.24;
        const lead = playerPower >= rivalPower ? 0 : 1;
        sparkBudget += dt * (reduce ? 50 : 230) * heat;
        while (sparkBudget > 1) {
          sparkBudget -= 1;
          emit(point, 0, Math.random() < 0.6 ? lead : 1 - lead, rand(1.2, 3.8), lead === 0 ? 0.6 : -0.6);
        }
        emberBudget += dt * (reduce ? 6 : 34);
        while (emberBudget > 1) {
          emberBudget -= 1;
          emit(point, 1, Math.random() < 0.5 ? 0 : 1, 1, 0);
        }
        nextStrike -= dt * (phase === "duel" ? 1 : 0.3);
        if (nextStrike <= 0 && !reduce) {
          nextStrike = rand(0.12, 0.6);
          const strike = strikes.find((entry) => entry.life <= 0);
          if (strike) {
            strike.life = rand(0.1, 0.2);
            strike.uniforms.uSeed.value = rand(0, 400);
            strike.uniforms.uFrom.value.copy(point);
            strike.uniforms.uTo.value.set(point.x + rand(-1.1, 1.1), 0.02, point.z + rand(-1, 1));
            const pal = strikes.indexOf(strike) % 2;
            for (let i = 0; i < 9; i++) emit(strike.uniforms.uTo.value, 0, pal, rand(0.6, 1.8), 0);
          }
        }
      }
      strikes.forEach((strike) => {
        strike.life -= dt;
        strike.mesh.visible = strike.life > 0;
        strike.uniforms.uTime.value = time;
        strike.uniforms.uPower.value = 0.1;
        strike.uniforms.uSpread.value = 0.3;
        strike.uniforms.uOpacity.value = clamp(strike.life * 9, 0, 0.9);
      });
      updateSparks(dt);

      const reachEase = 1 - Math.pow(1 - grow, 3);
      const aim = (bolt: typeof playerBolt, from: Vec, power: number, opacity: number, pulse: number) => {
        bolt.uniforms.uFrom.value.copy(from);
        bolt.uniforms.uTo.value.lerpVectors(from, point, reachEase);
        bolt.uniforms.uTime.value = reduce ? time * 0.25 : time;
        bolt.uniforms.uPower.value = power;
        bolt.uniforms.uSpread.value = (0.075 + power * 0.085) * (reduce ? 0.5 : 1);
        bolt.uniforms.uPulse.value = pulse;
        bolt.uniforms.uOpacity.value = opacity;
        bolt.mesh.visible = opacity > 0.005 && grow > 0.01;
      };
      const flicker = warn > 0 && !reduce ? 0.45 + 0.75 * Math.abs(Math.sin(time * 34)) : 1;
      aim(playerBolt, tipL, playerPower, phase === "lost" ? 0 : fade, playerPulse);
      aim(rivalBolt, tipR, rivalShown, (phase === "won" ? 0 : fade) * flicker, rivalPulse);

      const lead = playerPower / Math.max(0.01, playerPower + rivalShown);
      const locked = resolved ? fade : smooth(0.8, 1, grow);
      axis.subVectors(tipR, tipL).normalize();
      plasmaUniforms.uCenter.value.copy(point);
      plasmaUniforms.uAxis.value.copy(axis);
      plasmaUniforms.uTime.value = reduce ? time * 0.25 : time;
      plasmaUniforms.uPower.value = (playerPower + rivalShown) * 0.5;
      plasmaUniforms.uFlash.value = flash;
      plasmaUniforms.uOpacity.value = locked;
      plasmaUniforms.uSize.value = (0.46 + (playerPower + rivalShown) * 0.17 + flash * 0.4) * (resolved ? 1 + phaseTime * 2 : 1);
      plasma.visible = locked > 0.005;

      const flutter = reduce ? 1 : 1 + wave(time * 25, 2) * 0.16;
      scratch.copy(PLAYER.mid).lerp(RIVAL.mid, 1 - lead).lerp(warm, 0.3);
      clashLight.color.copy(scratch);
      clashLight.position.copy(point);
      clashLight.intensity = (5 + (playerPower + rivalShown) * 8 + flash * 14) * (1 - Math.abs(clash - 0.5) * 1.1) * flutter * locked;
      playerLight.position.lerpVectors(tipL, bolted(playerBolt), 0.35);
      playerLight.intensity = (0.8 + playerPower * 3.4) * (phase === "lost" ? 0 : fade) * reachEase * flutter;
      rivalLight.position.lerpVectors(tipR, bolted(rivalBolt), 0.35);
      rivalLight.intensity = (0.8 + rivalShown * 3.4 + warn * 5) * (phase === "won" ? 0 : fade) * reachEase * flicker;

      lit.uClash.value.copy(point);
      lit.uClashColor.value.copy(scratch);
      lit.uClashPower.value = (0.28 + (playerPower + rivalShown) * 0.26 + flash * 0.45) * locked * flutter;
      lit.uTipA.value.copy(tipL);
      lit.uTipB.value.copy(tipR);

      time$.value = time;
      skyMat.uniforms.uTime.value = time;
      groundUniforms.uTime.value = time;

      const drift = reduce ? 0 : 1;
      const jolt = reduce ? 0 : shake * shake * 0.075;
      const intensity = phase === "duel" ? smooth(0, 1.4, phaseTime) : 0;
      const settle = resolved ? smooth(0, 0.9, phaseTime) * (1 - smooth(3.1, FALL_END, phaseTime)) : 0;
      const close = distance * (1 - intensity * 0.05 * drift + settle * 0.06);
      const follow = resolved ? lerp(0, clash - 0.5, 1 - smooth(3.1, FALL_END, phaseTime)) : clash - 0.5;
      const turn = yaw + (Math.sin(time * 0.21) * 0.025 + follow * -0.07) * drift;
      look.set(follow * 0.6 * drift + Math.sign(follow) * settle * (reduce ? 1.25 : 0.85), 1.78, 0);
      camera.position.set(
        look.x - Math.sin(turn) * close + wave(time * 21, 1) * jolt,
        1.5 + Math.sin(time * 0.27) * 0.05 * drift + wave(time * 24, 5) * jolt,
        Math.cos(turn) * close,
      );
      look.y += wave(time * 19, 8) * jolt * 0.6;
      camera.lookAt(look);
      camera.updateMatrixWorld();

      projected.copy(point).project(camera);
      grade.uniforms.uClash.value.set(projected.x * 0.5 + 0.5, projected.y * 0.5 + 0.5);
      grade.uniforms.uHeat.value = reduce ? 0 : locked * (0.5 + flash);
      grade.uniforms.uFlash.value = reduce ? 0 : flash;
      grade.uniforms.uTime.value = time % 100;
    };

    function bolted(bolt: { uniforms: Record<string, THREE.IUniform> }) {
      return bolt.uniforms.uTo.value as Vec;
    }

    const renderMirror = () => {
      mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);
      mirrorCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      mirrorCamera.position.set(camera.position.x, -camera.position.y, camera.position.z);
      mirrorCamera.up.set(0, -1, 0);
      mirrorCamera.lookAt(look.x, -look.y, look.z);
      mirrorCamera.updateMatrixWorld();
      groundUniforms.uMirrorMatrix.value.copy(bias).multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse);
      ground.visible = false;
      rain.visible = false;
      grass.visible = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(mirrorTarget);
      renderer.clear();
      renderer.render(scene, mirrorCamera);
      renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = true;
      ground.visible = true;
      rain.visible = !reduce;
      grass.visible = true;
    };

    const tick = (now: number) => {
      const elapsed = now - last;
      const dt = Math.min(0.033, elapsed / 1000);
      last = now;
      update(dt);
      if (!thumbnail) renderMirror();
      composer.render();
      slowFrames = elapsed > 24 && elapsed < 200 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5);
      if (slowFrames > 40 && pixelRatio > 0.8) {
        slowFrames = 0;
        pixelRatio = Math.max(0.8, pixelRatio * 0.8);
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

    const surgeBy = (amount: number) => {
      wiggle = Math.min(1, wiggle + amount);
      charge += amount;
      if (charge > 0.45 && playerPulse < 0 && phase === "duel") {
        charge = 0;
        playerPulse = 0;
      }
    };
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      try {
        (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      } catch {}
      lastPointer = { x: event.clientX, y: event.clientY };
      lastPointerTime = performance.now();
      press();
    };
    const onMove = (event: PointerEvent) => {
      if (!holding) return;
      const now = performance.now();
      if (lastPointer) {
        const moved = Math.hypot(event.clientX - lastPointer.x, event.clientY - lastPointer.y);
        surgeBy((moved / Math.max(8, now - lastPointerTime)) * 0.045);
      }
      lastPointer = { x: event.clientX, y: event.clientY };
      lastPointerTime = now;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      if (event.repeat) surgeBy(0.05);
      else press();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === " " || event.key === "Enter") release();
    };

    resize();
    update(0.016);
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

    if (button && !thumbnail) {
      button.addEventListener("pointerdown", onDown);
      button.addEventListener("pointermove", onMove);
      button.addEventListener("pointerup", release);
      button.addEventListener("pointercancel", release);
      button.addEventListener("lostpointercapture", release);
      button.addEventListener("keydown", onKeyDown);
      button.addEventListener("keyup", onKeyUp);
      button.addEventListener("blur", release);
    }
    start();

    return () => {
      stop();
      resizeObserver.disconnect();
      visibility.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      if (button) {
        button.removeEventListener("pointerdown", onDown);
        button.removeEventListener("pointermove", onMove);
        button.removeEventListener("pointerup", release);
        button.removeEventListener("pointercancel", release);
        button.removeEventListener("lostpointercapture", release);
        button.removeEventListener("keydown", onKeyDown);
        button.removeEventListener("keyup", onKeyUp);
        button.removeEventListener("blur", release);
      }
      rubble.dispose();
      grass.dispose();
      moon.dispose();
      clashLight.dispose();
      environment.dispose();
      mirrorTarget.dispose();
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      textures.forEach((texture) => texture.dispose());
      composer.passes.forEach((pass) => pass.dispose());
      composer.dispose();
      renderer.dispose();
    };
  }, [thumbnail]);

  const message =
    status.phase === "won"
      ? "You won the duel"
      : status.phase === "lost"
        ? "Overpowered. Try again"
        : status.phase === "duel"
          ? "Shake while holding to surge"
          : "Hold to cast. Shake to surge";

  return (
    <div
      ref={stageRef}
      className={thumbnail ? "" : "craft-fill not-prose"}
      style={{
        position: "relative",
        width: "100%",
        overflow: "hidden",
        touchAction: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
        background: "#232d3a",
        ...(thumbnail
          ? { maxWidth: "28rem", marginInline: "auto", aspectRatio: "16 / 9", pointerEvents: "none", borderRadius: 12 }
          : { minHeight: "30rem" }),
      }}
    >
      <canvas ref={canvasRef} aria-hidden style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />
      {!thumbnail && (
        <>
          <button
            ref={buttonRef}
            type="button"
            aria-label="Hold to push your spell. Press and hold Space or Enter, or press and hold anywhere."
            className="focus-visible:outline-2 focus-visible:-outline-offset-8 focus-visible:outline-amber-400"
            style={{ position: "absolute", inset: 0, background: "transparent", border: 0, cursor: "pointer", touchAction: "none" }}
          />
          <div
            aria-live="polite"
            style={{
              position: "absolute",
              bottom: "1.75rem",
              left: 0,
              right: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "0.25rem",
              pointerEvents: "none",
              color: "#e9eef4",
              textShadow: "0 1px 8px rgb(0 0 0 / 0.7)",
              fontSize: "0.9rem",
              fontWeight: 500,
            }}
          >
            <span>{message}</span>
            {status.wins > 0 && (
              <span style={{ fontSize: "0.8rem", opacity: 0.7, fontVariantNumeric: "tabular-nums" }}>
                {status.wins} {status.wins === 1 ? "win" : "wins"}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
