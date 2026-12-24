"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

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
const KOI = 8;
const JOINTS = 18;
const LINK = 0.153;
const STONES = 15;
const REEDS = 10;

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

const WATER_VERTEX = `
varying vec3 vSpot;
void main() { vec4 spot = modelMatrix * vec4(position, 1.0); vSpot = spot.xyz; gl_Position = projectionMatrix * viewMatrix * spot; }`;

const LIGHT = `
uniform float uTime, uSun, uSize;
float speck(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + vec2(1, 1)), f.x), f.y);
}
float silt(vec2 p) { return cloud(p) * 0.5 + cloud(p * 2.3 + 5.0) * 0.28 + cloud(p * 5.1 + 9.0) * 0.14 + cloud(p * 11.0) * 0.08; }
float web(vec2 p, float pace) {
  float near = 9.0, second = 9.0;
  vec2 cell = floor(p), f = fract(p);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y); float s = speck(cell + o), q = speck(cell + o + 31.0);
    vec2 away = o + 0.5 + 0.4 * vec2(sin(uTime * pace + s * 30.0), cos(uTime * pace * 0.87 + q * 51.0)) - f;
    float d = dot(away, away);
    if (d < near) { second = near; near = d; } else if (d < second) second = d;
  }
  return sqrt(second) - sqrt(near);
}
float caustic(vec2 p) {
  vec2 bend = vec2(cloud(p * 0.55 + uTime * 0.16), cloud(p * 0.55 + 31.0 - uTime * 0.13)) - 0.5;
  bend += (vec2(cloud(p * 1.7 - uTime * 0.2), cloud(p * 1.7 + 17.0 + uTime * 0.2)) - 0.5) * 0.35;
  float a = web(p * 0.36 + bend * 0.75, 0.42);
  float b = web(p * 0.62 + 9.0 - bend * 0.6, 0.55);
  float knots = 0.35 + 1.25 * pow(cloud(p * 0.42 + vec2(uTime * 0.1, -uTime * 0.07)), 1.5);
  return (exp(-a * 15.0) * 0.95 + exp(-a * 4.2) * 0.42) * knots + exp(-b * 13.0) * 0.26 * knots;
}
float inside(vec2 p) { return 1.0 - smoothstep(uSize * 0.5 + 2.0, uSize * 0.5 + 5.0, max(abs(p.x), abs(p.y))); }
vec3 sunk(vec3 color, vec2 p, float deep) {
  vec3 murk = mix(vec3(0.13, 0.27, 0.2), vec3(0.72, 0.86, 0.73), uSun);
  return mix(color, murk, clamp(deep + uSun * 0.8 * inside(p), 0.0, 0.95));
}`;

const WATER_FRAGMENT = `
precision highp float;
varying vec3 vSpot;
uniform vec3 uWaves[${WAVES}];
${LIGHT}
void main() {
  vec2 p = vSpot.xz;
  vec2 slope = vec2(cloud(p * 0.8 + uTime * 0.16), cloud(p * 0.8 + 40.0 - uTime * 0.14)) - 0.5;
  slope += (vec2(cloud(p * 2.6 - uTime * 0.3), cloud(p * 2.6 + 23.0 + uTime * 0.27)) - 0.5) * 0.4;
  slope *= 0.34;
  float crest = 0.0;
  for (int i = 0; i < ${WAVES}; i++) {
    float age = uTime - uWaves[i].z;
    if (age < 0.0 || age > 6.0) continue;
    vec2 away = p - uWaves[i].xy; float d = length(away);
    float x = d - age * ${SPEED.toFixed(1)};
    float packet = exp(-x * x * 0.3) * exp(-age * 0.5) * smoothstep(0.0, 0.25, age);
    slope += away / max(d, 0.01) * cos(x * 3.0) * packet * 1.7;
    crest += sin(x * 3.0) * packet;
  }
  vec2 bed = p + slope * 1.5;
  float mud = silt(bed * 0.5);
  float grit = cloud(bed * 9.0) * 0.6 + cloud(bed * 21.0) * 0.4;
  vec3 deep = mix(vec3(0.045, 0.115, 0.085), vec3(0.2, 0.36, 0.27), smoothstep(0.25, 0.78, mud));
  deep *= 0.82 + grit * 0.36;
  vec3 lit = mix(vec3(0.66, 0.8, 0.66), vec3(0.82, 0.9, 0.77), smoothstep(0.25, 0.75, mud));
  lit *= 0.95 + grit * 0.09;
  vec3 color = mix(deep, lit, uSun);
  float glow = caustic(bed);
  color += glow * mix(vec3(0.46, 0.57, 0.45), vec3(0.16, 0.13, 0.12), uSun);
  color += dot(slope, vec2(-0.55, -0.7)) * mix(0.16, 0.12, uSun) + crest * 0.07;

  vec3 toEye = normalize(cameraPosition - vSpot);
  vec3 normal = normalize(vec3(-slope.x * 0.5, 1.0, -slope.y * 0.5));
  float graze = 0.02 + 0.98 * pow(1.0 - max(dot(normal, toEye), 0.0), 5.0);
  vec3 way = reflect(-toEye, normal);
  float leaves = smoothstep(0.42, 0.62, silt(way.xz / max(way.y, 0.15) * 2.2 + 3.0));
  vec3 sky = mix(vec3(0.86, 0.93, 0.95), vec3(0.2, 0.32, 0.22), leaves);
  color = mix(color, sky, clamp(graze * 1.7, 0.0, 0.8));
  vec3 half_ = normalize(normalize(vec3(-0.5, 0.75, -0.45)) + toEye);
  color += pow(max(dot(normal, half_), 0.0), 1400.0) * 0.5;
  color += (speck(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.045;
  gl_FragColor = vec4(color, 1.0);
}`;

const FISH_VERTEX = `
attribute vec4 aLook; attribute vec2 aSwim;
uniform float uTime, uShadow; uniform sampler2D uSpine;
vec2 joint(int at) { return texelFetch(uSpine, ivec2(clamp(at, 0, ${JOINTS - 1}), gl_InstanceID), 0).xy; }
varying vec2 vBody; varying vec4 vLook; varying vec2 vTurn; varying vec2 vSpot; varying vec2 vStroke;
void main() {
  vBody = position.xz; vLook = aLook;
  float along = (1.0 - position.x) / ${LINK.toFixed(3)};
  int near = int(clamp(floor(along), 0.0, ${(JOINTS - 2).toFixed(1)}));
  float t = along - float(near);
  vec2 a = joint(near - 1), b = joint(near), c = joint(near + 1), d = joint(near + 2);
  if (near == 0) a = 2.0 * b - c;
  if (near == ${JOINTS - 2}) d = 2.0 * c - b;
  vec2 mid = b + 0.5 * t * (c - a + t * (2.0 * a - 5.0 * b + 4.0 * c - d + t * (3.0 * (b - c) + d - a)));
  vec2 ahead = -normalize(c - a + t * (2.0 * (2.0 * a - 5.0 * b + 4.0 * c - d) + 3.0 * t * (3.0 * (b - c) + d - a)));
  vStroke = vec2(sin(uTime * 1.6 + aLook.x * 40.0), smoothstep(0.75, 1.5, aSwim.x));
  vec4 spot = vec4(mid.x - ahead.y * position.z * aSwim.y, 0.008, mid.y + ahead.x * position.z * aSwim.y, 1.0);
  vTurn = ahead;
  spot.xz += uShadow * vec2(0.55, 0.75);
  vSpot = spot.xz;
  gl_Position = projectionMatrix * viewMatrix * spot;
}`;

const FISH_FRAGMENT = `
precision highp float;
varying vec2 vBody; varying vec4 vLook; varying vec2 vTurn; varying vec2 vSpot; varying vec2 vStroke;
uniform float uShadow;
${LIGHT}
float girth(float u) {
  float t = clamp((u + 0.62) / 1.62, 0.0, 1.0);
  return 0.05 * (1.0 - t) + 0.222 * pow(t, 0.62) * sqrt(max(0.0, 1.0 - pow(t, 6.5)));
}
vec2 fan(vec2 p, float reach, float spread) {
  float r = length(p), a = atan(p.y, p.x);
  float rim = reach * (1.0 - 0.22 * pow(abs(a) / spread, 2.0)) * (1.0 + 0.025 * sin(a * 26.0));
  float mask = smoothstep(rim, rim - 0.035, r) * smoothstep(spread, spread - 0.14, abs(a));
  return vec2(mask * (0.92 - 0.38 * r / reach), 0.72 + 0.28 * sin(a * 44.0));
}
vec2 spin(vec2 p, float a) { return vec2(cos(a) * p.x + sin(a) * p.y, cos(a) * p.y - sin(a) * p.x); }
void main() {
  float u = vBody.x, v = vBody.y, flip = sign(v), av = abs(v);
  float w = girth(u);
  float edge = uShadow > 0.5 ? 0.07 : 0.008;
  float body = smoothstep(-edge, edge, w - av) * smoothstep(-0.7, -0.6, u) * step(u, 1.0);

  vec2 fins = vec2(0.0, 1.0);
  vec2 chest = fan(spin(vec2(-(u - 0.5), av - girth(0.5) * 0.72), 0.95 + vStroke.x * 0.24 * flip * (1.0 - vStroke.y) - vStroke.y * 0.62), 0.42, 0.55);
  vec2 hip = fan(spin(vec2(-(u + 0.02), av - girth(0.0) * 0.75), 0.6 - vStroke.x * 0.1 - vStroke.y * 0.32), 0.24, 0.42);
  if (chest.x > fins.x) fins = chest;
  if (hip.x > fins.x) fins = hip;
  float s = (-0.54 - u) / 1.02;
  if (s > 0.0) {
    float wide = 0.045 + 0.4 * pow(s, 0.8) * (1.0 - 0.16 * s);
    float rel = av / wide;
    float fray = cloud(vec2(v * 26.0, vLook.x * 90.0 + flip)) * 0.16 + cloud(vec2(v * 70.0, vLook.y * 60.0)) * 0.07;
    float stop = 0.56 + 0.52 * pow(rel, 1.25) - fray;
    float mask = smoothstep(1.0, 0.86, rel) * smoothstep(stop, stop - 0.13, s);
    fins = vec2(mask * (0.98 - 0.4 * s), 0.78 + 0.22 * sin(rel * 30.0 + s * 4.0 + cloud(vBody * 9.0) * 2.0));
  }

  if (uShadow > 0.5) {
    float dark = max(body, fins.x * 0.6);
    gl_FragColor = vec4(0.01, 0.035, 0.025, dark * mix(0.5, 0.1, uSun));
    return;
  }

  float q = clamp(v / max(w, 0.001), -1.0, 1.0);
  float roundness = sqrt(max(0.0, 1.0 - q * q));
  vec2 seed = vLook.xy * 37.0;
  vec2 warp = vec2(cloud(vBody * 7.0 + seed), cloud(vBody * 7.0 + seed + 9.0)) * 0.22;
  float map = cloud((vBody + warp) * vec2(3.2, 4.6) + seed);
  float ink = cloud((vBody + warp) * vec2(5.0, 6.5) + seed + 20.0);
  vec3 white = vec3(0.97, 0.94, 0.87), red = vec3(0.87, 0.25, 0.07), amber = vec3(0.95, 0.47, 0.1), gold = vec3(0.96, 0.7, 0.12), black = vec3(0.05, 0.05, 0.06);
  vec3 skin;
  if (vLook.z < 0.5) skin = mix(white, red, smoothstep(0.44, 0.47, map));
  else if (vLook.z < 1.5) skin = mix(amber, white, smoothstep(0.64, 0.67, map));
  else if (vLook.z < 2.5) skin = mix(gold, black, smoothstep(0.65, 0.67, ink));
  else {
    skin = mix(vec3(0.8, 0.86, 0.92), amber, smoothstep(0.58, 0.61, map));
    skin = mix(skin, black, smoothstep(0.8, 0.84, cloud(vBody * 26.0 + seed)) * 0.75);
  }
  skin = mix(skin, skin * vec3(1.05, 0.9, 0.78), smoothstep(0.35, 1.0, abs(q)) * 0.6);

  float scaled = smoothstep(0.62, 0.5, u) * smoothstep(-0.66, -0.5, u);
  vec2 net = vec2(u * 21.0, asin(q) * w * 27.0);
  net.x += mod(floor(net.y), 2.0) * 0.5;
  vec2 tile = vec2(fract(net.x) - 0.15, fract(net.y) - 0.5);
  float rim = smoothstep(0.42, 0.62, length(tile * vec2(0.85, 1.05)));
  float gill = exp(-pow((u - 0.6 + av * av * 3.2) * 42.0, 2.0)) * smoothstep(0.02, 0.08, av);

  vec3 n = vec3(-0.12 + rim * 0.22 * scaled, roundness, q);
  n = normalize(vec3(vTurn.x * n.x - vTurn.y * n.z, n.y + 0.12, vTurn.y * n.x + vTurn.x * n.z));
  vec3 sun = normalize(vec3(-0.5, 0.75, -0.45));
  float day = max(dot(n, sun), 0.0);
  float shine = pow(max(dot(n, normalize(sun + vec3(0.0, 1.0, 0.0))), 0.0), 60.0);
  vec3 color = skin * (0.3 + 0.85 * day);
  color *= 1.0 - rim * 0.24 * scaled;
  color *= 1.0 - gill * 0.35;
  color += shine * 0.32 * (1.0 - rim * scaled * 0.6);

  float back = exp(-pow(v / 0.012, 2.0)) * smoothstep(-0.2, -0.1, u) * smoothstep(0.42, 0.3, u);
  color = mix(color, skin * 0.55, back * 0.65);

  vec2 eye = vec2(u - 0.79, av - 0.135);
  float ball = length(eye * vec2(0.9, 1.15));
  color = mix(color, skin * 0.8 + 0.08, smoothstep(0.045, 0.036, ball));
  color = mix(color, vec3(0.02), smoothstep(0.027, 0.021, ball));
  color += smoothstep(0.011, 0.004, length(eye - vec2(0.006, -0.008))) * 0.85;
  color *= 1.0 - 0.55 * smoothstep(0.012, 0.006, length(vec2(u - 0.925, av - 0.045)));

  vec3 web_ = mix(skin, vec3(0.93, 0.92, 0.88), 0.62) * (0.85 + 0.4 * day) * mix(0.72, 1.0, fins.y) + 0.06;
  float alpha = max(body, fins.x);
  color = mix(web_, color, body);
  color *= 0.82 + 0.25 * cloud(vSpot * 1.3);
  color += caustic(vSpot) * vec3(0.34, 0.36, 0.28) * (0.35 + 0.65 * roundness) * (1.0 - uSun * 0.6);
  color = mix(color, vec3(0.16, 0.32, 0.24), 0.14 * (1.0 - uSun));
  color += (speck(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.04;
  gl_FragColor = vec4(color, alpha * (1.0 - uSun * inside(vSpot) * 0.55));
}`;

const BED_VERTEX = `
varying vec3 vNormal_; varying vec3 vSpot; varying float vTone; varying float vRise;
void main() {
  vec4 spot = instanceMatrix * vec4(position, 1.0);
  vNormal_ = normalize(mat3(instanceMatrix) * normal);
  vSpot = spot.xyz; vRise = position.y; vTone = fract(instanceMatrix[3].x * 7.31);
  gl_Position = projectionMatrix * viewMatrix * spot;
}`;

const STONE_FRAGMENT = `
precision highp float;
varying vec3 vNormal_; varying vec3 vSpot; varying float vTone; varying float vRise;
${LIGHT}
void main() {
  vec2 p = vSpot.xz;
  float grain = silt(p * 2.4 + vTone * 30.0), fine = cloud(p * 17.0);
  vec3 stone = mix(vec3(0.2, 0.21, 0.19), mix(vec3(0.46, 0.42, 0.33), vec3(0.36, 0.38, 0.36), step(0.5, vTone)), grain);
  stone *= 0.75 + fine * 0.4;
  stone = mix(stone, vec3(0.12, 0.22, 0.12), smoothstep(0.5, 0.75, cloud(p * 1.4 + 8.0)) * 0.55);
  float vein = smoothstep(0.03, 0.0, abs(cloud(p * 0.9 + vTone * 9.0) - 0.5)) * 0.18;
  float day = max(dot(normalize(vNormal_), normalize(vec3(-0.5, 0.75, -0.45))), 0.0);
  vec3 color = (stone + vein) * (0.22 + 1.05 * day);
  color += caustic(p) * vec3(0.5, 0.55, 0.42) * max(vNormal_.y, 0.0);
  color = sunk(color, p, 0.16);
  color += (speck(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.045;
  gl_FragColor = vec4(color, 1.0);
}`;

const REED_FRAGMENT = `
precision highp float;
varying vec3 vNormal_; varying vec3 vSpot; varying float vTone; varying float vRise;
${LIGHT}
void main() {
  vec2 p = vSpot.xz;
  float day = 0.45 + 0.55 * abs(dot(normalize(vNormal_), normalize(vec3(-0.5, 0.75, -0.45))));
  vec3 color = mix(vec3(0.03, 0.1, 0.045), vec3(0.2, 0.42, 0.13), vRise * 0.6 + 0.4 * cloud(p * 3.0)) * day * 1.25;
  color += caustic(p) * vec3(0.2, 0.36, 0.14) * 0.5;
  color = sunk(color, p, 0.05);
  gl_FragColor = vec4(color, 1.0);
}`;

function stoneGeometry() {
  const geometry = new THREE.IcosahedronGeometry(1, 5);
  const position = geometry.getAttribute("position");
  const way = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    way.fromBufferAttribute(position, i);
    const lump = 1 + 0.13 * Math.sin(way.x * 2.1 + 1) * Math.cos(way.z * 1.8) + 0.05 * Math.sin(way.x * 4.6 + way.z * 3.9);
    way.multiplyScalar(lump);
    position.setXYZ(i, way.x * 1.2, way.y * 0.5, way.z * 0.95);
  }
  const smooth = mergeVertices(geometry.deleteAttribute("uv").deleteAttribute("normal"), 0.001);
  smooth.computeVertexNormals();
  geometry.dispose();
  return smooth;
}

function reedGeometry() {
  const positions: number[] = [];
  for (let blade = 0; blade < 11; blade++) {
    const turn = rand(-0.75, 0.75);
    const long = rand(2.2, 5);
    const curl = rand(-0.5, 0.5);
    const lift = rand(0.12, 0.5);
    const at = (t: number, side: number) => {
      const angle = turn + curl * t;
      const wide = 0.11 * Math.pow(Math.sin(Math.PI * Math.min(0.98, t * 0.8 + 0.16)), 0.8) * side;
      return [Math.cos(angle) * long * t - Math.sin(angle) * wide, 0.05 + lift * Math.sin(t * Math.PI * 0.8) + (side ? 0 : -0.03), Math.sin(angle) * long * t + Math.cos(angle) * wide];
    };
    for (let i = 0; i < 12; i++) {
      const a = i / 12;
      const b = (i + 1) / 12;
      for (const [l, m] of [[-1, 0], [0, 1]]) positions.push(...at(a, l), ...at(b, l), ...at(b, m), ...at(a, l), ...at(b, m), ...at(a, m));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function padTextures() {
  const size = 512;
  const mid = size / 2;
  const [skin, bump] = [0, 1].map(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    return canvas.getContext("2d")!;
  });
  const fill = skin.createRadialGradient(mid, mid, 8, mid, mid, mid);
  fill.addColorStop(0, "#c3d68f");
  fill.addColorStop(0.1, "#8dab63");
  fill.addColorStop(0.7, "#6d9455");
  fill.addColorStop(0.92, "#5a7d47");
  fill.addColorStop(0.97, "#8a6a42");
  fill.addColorStop(1, "#6b4a34");
  skin.fillStyle = fill;
  skin.fillRect(0, 0, size, size);
  bump.fillStyle = "#808080";
  bump.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const [x, y, r] = [rand(0, size), rand(0, size), rand(3, 34)];
    const spot = skin.createRadialGradient(x, y, 0, x, y, r);
    const tone = pick(["40 70 30", "150 175 90", "70 105 55", "110 95 50"]);
    spot.addColorStop(0, `rgb(${tone} / ${rand(0.04, 0.16)})`);
    spot.addColorStop(1, `rgb(${tone} / 0)`);
    skin.fillStyle = spot;
    skin.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const vein = (x: number, y: number, angle: number, long: number, wide: number, depth: number) => {
    const bend = angle + rand(-0.07, 0.07);
    const ex = x + Math.cos(bend) * long;
    const ey = y + Math.sin(bend) * long;
    for (const [context, color] of [[skin, `rgb(205 222 150 / ${0.62 - depth * 0.13})`], [bump, `rgb(255 255 255 / ${0.75 - depth * 0.16})`]] as const) {
      context.strokeStyle = color;
      context.lineWidth = wide;
      context.beginPath();
      context.moveTo(x, y);
      context.quadraticCurveTo((x + ex) / 2 + rand(-3, 3), (y + ey) / 2 + rand(-3, 3), ex, ey);
      context.stroke();
    }
    if (depth < 3) for (const side of [-1, 1]) vein(ex, ey, bend + side * rand(0.16, 0.34), long * rand(0.5, 0.68), wide * 0.6, depth + 1);
  };
  for (let i = 0; i < 17; i++) vein(mid, mid, 0.16 + (i / 16) * (Math.PI * 2 - 0.32), rand(92, 112), 4.2, 0);
  for (let i = 0; i < 16; i++) {
    const [x, y, r] = [rand(70, size - 70), rand(70, size - 70), rand(3, 9)];
    const drop = skin.createRadialGradient(x - r * 0.35, y - r * 0.35, 0, x, y, r);
    drop.addColorStop(0, "rgb(255 255 255 / 0.95)");
    drop.addColorStop(0.25, "rgb(205 225 180 / 0.35)");
    drop.addColorStop(0.8, "rgb(30 55 25 / 0.35)");
    drop.addColorStop(1, "rgb(30 55 25 / 0)");
    skin.fillStyle = drop;
    skin.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return [skin, bump].map((context, i) => {
    const texture = new THREE.CanvasTexture(context.canvas);
    if (!i) texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  });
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

function blurTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d")!;
  const fill = context.createRadialGradient(32, 32, 14, 32, 32, 32);
  fill.addColorStop(0, "rgb(4 20 14 / 1)");
  fill.addColorStop(1, "rgb(4 20 14 / 0)");
  context.fillStyle = fill;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function createWorld({ renderer, still, thumbnail, report }: Setup): World {
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#2c4f3f");
  const camera = new THREE.PerspectiveCamera(20, 1, 1, 900);
  const sun = new THREE.DirectionalLight("#fff3dc", 2.3);
  sun.position.set(-5, 8, -4);
  scene.add(new THREE.HemisphereLight("#f4fbff", "#9fc0b4", 1.5), sun);

  const uniforms = { uTime: { value: 0 }, uSun: { value: 0 }, uSize: { value: 29 }, uWaves: { value: Array.from({ length: WAVES }, () => new THREE.Vector3(0, 0, -99)) } };
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({ uniforms, vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT }),
  );
  scene.add(water);

  const [leaf, ribs] = padTextures();
  const blur = blurTexture();
  const padMaterial = new THREE.MeshPhysicalMaterial({ map: leaf, bumpMap: ribs, bumpScale: 2.2, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35, side: THREE.DoubleSide });
  const pads = new THREE.InstancedMesh(padGeometry(), padMaterial, CAPACITY);
  const shadows = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2.3, 2.3).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: blur, transparent: true, opacity: 0.2, depthWrite: false }),
    CAPACITY,
  );
  const lotusMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6, emissive: "#c77f92", emissiveIntensity: 0.32 });
  const lotuses = new THREE.InstancedMesh(lotusGeometry(), lotusMaterial, FLOWERS);
  const hearts = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 12, 8).scale(1, 0.7, 1), new THREE.MeshStandardMaterial({ color: "#e9b63a", roughness: 0.8 }), FLOWERS);
  const school = Array.from({ length: thumbnail ? 5 : KOI }, (_, i) => ({ x: rand(-13, 13), z: rand(-8, 8), heading: rand(0, 6), turn: 0, speed: rand(0.5, 1.4), size: rand(2.05, 2.85), look: i % 4, aim: new THREE.Vector2(), rest: 0, effort: 0, kick: rand(0, 2), beat: rand(0, 6), sweep: 0.2, wait: -1, jolt: 0, alarm: 0, escape: 0, power: 0, curl: rand(-0.6, 0.6), spine: new Float32Array(JOINTS * 2) }));
  school.forEach((fish) => {
    for (let j = 0; j < JOINTS; j++) fish.spine.set([fish.x + Math.cos(fish.heading) * (1 - j * LINK) * fish.size, fish.z - Math.sin(fish.heading) * (1 - j * LINK) * fish.size], j * 2);
  });
  const spines = new THREE.DataTexture(new Float32Array(school.length * JOINTS * 4), JOINTS, school.length, THREE.RGBAFormat, THREE.FloatType);
  const koiShape = new THREE.PlaneGeometry(2.64, 1.3, 72, 8).rotateX(-Math.PI / 2).translate(-0.28, 0, 0);
  const bends = new THREE.InstancedBufferAttribute(new Float32Array(school.length * 2), 2);
  koiShape.setAttribute("aLook", new THREE.InstancedBufferAttribute(new Float32Array(school.flatMap((fish) => [Math.random(), Math.random(), fish.look, 0])), 4));
  koiShape.setAttribute("aSwim", bends);
  const [koi, koiShade] = [0, 1].map(
    (shadow) =>
      new THREE.InstancedMesh(
        koiShape,
        new THREE.ShaderMaterial({ uniforms: { ...uniforms, uShadow: { value: shadow }, uSpine: { value: spines } }, vertexShader: FISH_VERTEX, fragmentShader: FISH_FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
        school.length,
      ),
  );
  const stones = new THREE.InstancedMesh(stoneGeometry(), new THREE.ShaderMaterial({ uniforms, vertexShader: BED_VERTEX, fragmentShader: STONE_FRAGMENT }), STONES);
  const stoneShade = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.6, 3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blur, transparent: true, opacity: 0.6, depthWrite: false }), STONES);
  const reeds = new THREE.InstancedMesh(reedGeometry(), new THREE.ShaderMaterial({ uniforms, vertexShader: BED_VERTEX, fragmentShader: REED_FRAGMENT, side: THREE.DoubleSide }), REEDS);
  const layers = [stoneShade, stones, koiShade, koi, shadows, reeds, pads, lotuses, hearts];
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
    const [w, h] = [area.w * 1.45, area.h * 1.35];
    const cols = Math.ceil((w * 2) / Math.sqrt((w * h * 4) / count));
    const rows = Math.ceil(count / cols);
    const spots = Array.from({ length: cols * rows }, (_, i) => ({
      x: -w + (((i % cols) + 0.5 + rand(-0.46, 0.46)) / cols) * w * 2,
      z: -h + ((Math.floor(i / cols) + 0.5 + rand(-0.46, 0.46)) / rows) * h * 2,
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
    uniforms.uSize.value = size;
    const beside = aspect > 1;
    for (let i = 0; i < STONES; i++) {
      const loner = i % 3 === 0;
      const side = i % 2 ? 1 : -1;
      const out = size / 2 + rand(3, 7);
      const [x, z] = loner ? [rand(-area.w, area.w) * 0.8, rand(-area.h, area.h) * 0.7] : beside ? [side * out, rand(-area.h, area.h)] : [rand(-area.w, area.w), side * out];
      const big = loner ? rand(0.5, 1) : rand(0.7, 1.9);
      dummy.position.set(x, -0.42 * big, z);
      dummy.rotation.set(0, rand(0, 6.3), 0);
      dummy.scale.set(big, big, big);
      dummy.updateMatrix();
      stones.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x + 0.3 * big, 0.003, z + 0.4 * big);
      dummy.updateMatrix();
      stoneShade.setMatrixAt(i, dummy.matrix);
    }
    for (let i = 0; i < REEDS; i++) {
      const side = i % 2 ? 1 : -1;
      const out = size / 2 + (beside ? rand(4.6, 7) : rand(6, 9));
      const along = (((i >> 1) + 0.5) / (REEDS / 2)) * 2 - 1;
      dummy.position.set(beside ? side * out : along * area.w, 0.02, beside ? along * area.h : side * out);
      dummy.rotation.set(0, (beside ? (side > 0 ? Math.PI : 0) : (side * Math.PI) / 2) + rand(-1.1, 1.1), 0);
      dummy.scale.setScalar(rand(0.7, 1.1));
      dummy.updateMatrix();
      reeds.setMatrixAt(i, dummy.matrix);
    }
  };

  const ripple = (x: number, z: number) => {
    uniforms.uWaves.value[wave].set(x, z, time);
    wave = (wave + 1) % WAVES;
  };
  const bendSpine = (fish: (typeof school)[number], row: number, dt: number) => {
    const { spine, size: scale } = fish;
    const data = spines.image.data as Float32Array;
    const step = LINK * scale;
    const flex = fish.jolt > 0 ? 16 : fish.alarm > 0 ? 6 : 2.6;
    let angle = fish.heading;
    let x = fish.x + Math.cos(angle) * scale;
    let z = fish.z - Math.sin(angle) * scale;
    for (let j = 0; j < JOINTS; j++) {
      if (j) {
        const drag = Math.atan2(-(z - spine[j * 2 + 1]), x - spine[j * 2]);
        const fin = j / (JOINTS - 1);
        const muscle = smooth(0.08, 0.3, fin) * (1 - 0.6 * smooth(0.55, 0.8, fin));
        const limit = lerp(0.045, 0.27, smooth(0.08, 0.32, fin)) + 0.1 * smooth(0.6, 0.85, fin);
        const slack = Math.atan2(Math.sin(drag - angle), Math.cos(drag - angle));
        const bent = damp(slack, -(fish.curl * muscle) / 9.5, flex * (1 - 0.72 * smooth(0.55, 0.85, fin)), dt);
        angle += limit * Math.tanh(bent / limit);
        x -= Math.cos(angle) * step;
        z += Math.sin(angle) * step;
      }
      spine[j * 2] = x;
      spine[j * 2 + 1] = z;
      const part = j / (JOINTS - 1);
      const wave = (Math.sin(fish.beat - part * 4.4) * 0.27 * Math.pow(part, 1.55) - Math.sin(fish.beat) * 0.022 * (1 - part)) * fish.sweep * scale;
      data.set([x + Math.sin(angle) * wave, z + Math.cos(angle) * wave, 0, 1], (row * JOINTS + j) * 4);
    }
  };
  const touching = (x: number, z: number) =>
    school.map((fish) => {
      let [gap, at] = [Infinity, 0];
      for (let j = 0; j < JOINTS; j++) {
        const far = Math.hypot(x - fish.spine[j * 2], z - fish.spine[j * 2 + 1]);
        if (far < gap) [gap, at] = [far, j];
      }
      const [cos, sin] = [Math.cos(fish.heading), -Math.sin(fish.heading)];
      return { fish, along: (1 - at * LINK) * fish.size, side: (z - fish.spine[at * 2 + 1]) * cos - (x - fish.spine[at * 2]) * sin, gap };
    });
  const startle = (x: number, z: number, reach: number) => {
    if (still) return;
    touching(x, z).forEach(({ fish, along, side, gap }) => {
      if (gap > reach) return;
      const direct = gap < 0.7;
      const flip = side === 0 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(side);
      const away = direct ? fish.heading + flip * (along > 0.2 * fish.size ? rand(1.3, 2) : rand(0.35, 0.8)) : Math.atan2(-(fish.z - z), fish.x - x) + rand(-0.35, 0.35);
      const open = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, Math.PI].find((bend) => Math.abs(fish.x + Math.cos(away + bend) * 9) < area.w && Math.abs(fish.z - Math.sin(away + bend) * 9) < area.h);
      fish.escape = away + (open ?? 0);
      fish.power = direct ? 1 : 1 - (gap / reach) * 0.65;
      fish.wait = direct ? 0.02 : gap / 45 + rand(0, 0.06);
      fish.rest = rand(3, 5);
      fish.aim.set(fish.x + Math.cos(fish.escape) * 16, fish.z - Math.sin(fish.escape) * 16);
    });
  };
  const gather = (x: number, z: number) => {
    ripple(x, z);
    startle(x, z, 13);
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
      if (touching(spot.x, spot.z).some(({ gap }) => gap < 0.75)) {
        ripple(spot.x, spot.z);
        startle(spot.x, spot.z, 6);
      } else if (gathered && formedAt > 0) {
        startle(spot.x, spot.z, 6);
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
        dummy.position.set(pad.x + lerp(0.34, 0.14, rise), 0.012, pad.z + lerp(0.44, 0.18, rise));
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
        if (fish.rest < 0) {
          fish.rest = rand(4, 9);
          const side = Math.random() < 0.5 ? -1 : 1;
          const outer = size / 2 + rand(4, 8);
          if (gathered) fish.aim.set(wide ? side * outer : rand(-area.w, area.w), wide ? rand(-area.h, area.h) : side * outer);
          else fish.aim.set(rand(-area.w, area.w) * 0.9, rand(-area.h, area.h) * 0.8);
        }
        if (fish.wait >= 0) {
          fish.wait -= dt;
          if (fish.wait < 0) Object.assign(fish, { jolt: 0.24, alarm: 1.1 + fish.power, beat: Math.sin(fish.escape - fish.heading) > 0 ? 1.5 : -1.5 });
        }
        fish.jolt = Math.max(0, fish.jolt - dt);
        fish.alarm = Math.max(0, fish.alarm - dt);
        const scared = fish.alarm > 0;

        let pushX = 0;
        let pushZ = 0;
        school.forEach((other) => {
          const [dx, dz] = [fish.x - other.x, fish.z - other.z];
          const near = Math.hypot(dx, dz);
          if (other === fish || near > 5 || near < 0.01) return;
          const shove = (still ? 0 : Math.max(0, 3.4 - near) * 0.5 * dt) / near;
          fish.x += dx * shove;
          fish.z += dz * shove;
          pushX += (dx / near) * (5 - near) * 1.6;
          pushZ += (dz / near) * (5 - near) * 1.6;
        });
        const want = scared ? fish.escape : Math.atan2(-(fish.aim.y - fish.z + pushZ), fish.aim.x - fish.x + pushX);
        const gap = Math.atan2(Math.sin(want - fish.heading), Math.cos(want - fish.heading));
        const agile = fish.jolt > 0 ? 13 : scared ? 2.6 : 0.42 + fish.speed * 0.36;
        fish.turn = damp(fish.turn, clamp(gap * (scared ? 7 : 1.2), -agile, agile), fish.jolt > 0 ? 34 : scared ? 9 : 2.2, dt);
        if (!still) fish.heading += fish.turn * dt;

        fish.kick -= dt;
        if (fish.kick < 0) fish.kick = rand(1.8, 4.6);
        const stroke = scared ? smooth(0, 0.8, fish.alarm) : smooth(0, 0.35, fish.kick) * (1 - smooth(0.7, 1.35, fish.kick));
        fish.effort = damp(fish.effort, stroke, scared ? 20 : 4, dt);
        const dash = fish.jolt > 0 && fish.jolt < 0.17 ? 185 * fish.power : 0;
        fish.speed += (dash + fish.effort * (scared ? 19 : 2.6) + 0.22 - fish.speed * (scared ? 2.3 : 0.75)) * dt;
        fish.beat += Math.min(27, 1.6 + fish.effort * 4.2 + fish.speed * (scared ? 1.7 : 0.7)) * dt;
        fish.sweep = damp(fish.sweep, scared ? 0.7 + 1.05 * fish.effort : 0.16 + fish.effort * 0.72, scared ? 16 : 4, dt);
        const curl = fish.jolt > 0 ? clamp(fish.turn * 0.26, -2.7, 2.7) : clamp(fish.turn * 1.15, -1.7, 1.7);
        fish.curl = damp(fish.curl, curl, fish.jolt > 0 ? 26 : scared ? 7 : 2.4, dt);
        bends.setXY(i, fish.sweep, fish.size);
        const speed = still ? 0 : fish.speed;
        fish.x += Math.cos(fish.heading) * speed * dt;
        fish.z -= Math.sin(fish.heading) * speed * dt;
        bendSpine(fish, i, dt);
      });
      bends.needsUpdate = true;
      spines.needsUpdate = true;
      layers.forEach((mesh) => (mesh.instanceMatrix.needsUpdate = true));

      const climbing = gathered && since > 0.9;
      rise = still ? (gathered ? 1 : 0) : clamp(rise + (climbing ? dt / 3 : gathered ? 0 : -dt / 5), 0, 1);
      if (!tilt.held) {
        tilt.yaw = damp(tilt.yaw, 0, 3, dt);
        tilt.pitch = damp(tilt.pitch, 0, 3, dt);
      }
      const k = smoother(rise);
      uniforms.uSun.value = k;
      padMaterial.color.setScalar(lerp(1.55, 0.95, k));
      (shadows.material as THREE.MeshBasicMaterial).opacity = lerp(0.5, 0.16, k);
      (stoneShade.material as THREE.MeshBasicMaterial).opacity = lerp(0.6, 0.12, k);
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
      ribs.dispose();
      spines.dispose();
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
        background: "#2c4f3f",
        ...(thumbnail
          ? { maxWidth: "28rem", marginInline: "auto", aspectRatio: "16 / 9", pointerEvents: "none", borderRadius: 12 }
          : { minHeight: "34rem" }),
      }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={on ? "Lily pads drifting into a QR code on pale water" : "Lily pads and koi in a deep green pond"}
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
                  "Touch the water, or a koi"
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
