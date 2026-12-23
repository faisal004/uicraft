"use client";

import { useEffect, useRef, useState } from "react";

type Piece = {
  state: 0 | 1 | 2;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  tilt: number;
  turn: number;
  roll: number;
  tiltSpeed: number;
  turnSpeed: number;
  rollSpeed: number;
  baseTilt: number;
  restTilt: number;
  restTurn: number;
  length: number;
  width: number;
  curl: number;
  kind: number;
  color: number;
  seed: number;
  sink: number;
  slides: number;
  deposit: number;
  column: number;
  shade: number;
};

const DEAD = 0;
const AIR = 1;
const REST = 2;

const MAX_PIECES = 9000;
const SEGMENTS = 20;
const STRIDE = 12;
const COLUMN = 8;
const KERNEL = [0.1, 0.2, 0.4, 0.2, 0.1];
const GRAVITY = 950;
const FACE_DRAG = 7.5;
const EDGE_DRAG = 1.5;
const REPOSE = 0.9;
const FAN_RADIUS = 130;
const CHARGE_TIME = 1.6;
const SWEEP_TIME = 1.7;

const PALETTE = ["#ff4b3e", "#ffb703", "#16b364", "#2f6bff", "#ff70b8", "#8b5cf6", "#f4b942", "#d5dbe6"];

const VERTEX = `#version 300 es
in vec2 aCorner;
in vec4 aPlace;
in vec4 aSpin;
in vec4 aShape;
uniform vec2 uSize;
uniform vec2 uShake;
uniform vec3 uPalette[${PALETTE.length}];
out vec3 vNormal;
out vec3 vColor;
out float vShade;
out float vFoil;

vec3 rotate(vec3 p) {
  float c = cos(aSpin.z), s = sin(aSpin.z);
  p = vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
  c = cos(aSpin.x); s = sin(aSpin.x);
  p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  c = cos(aSpin.y); s = sin(aSpin.y);
  return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}

void main() {
  float curl = aShape.z;
  float kind = aShape.w;
  float along = aCorner.x;
  float angle = along * curl;
  float across = aCorner.y * aShape.y;
  if (kind > 0.5 && kind < 1.5) across *= sqrt(max(0.0, 1.0 - 4.0 * along * along));
  if (kind > 1.5) across += along * aShape.x * 0.42;
  vec3 local = vec3(sin(angle) / curl * aShape.x, across, (1.0 - cos(angle)) / curl * aShape.x);
  float scale = 900.0 / (900.0 - aPlace.z);
  vec3 turned = rotate(local) * scale;
  vec2 point = aPlace.xy + turned.xy + uShake;
  gl_Position = vec4(point.x / uSize.x * 2.0 - 1.0, 1.0 - point.y / uSize.y * 2.0, -(aPlace.z + turned.z) / 1000.0, 1.0);
  vNormal = rotate(vec3(-sin(angle), 0.0, cos(angle)));
  vColor = uPalette[int(aSpin.w + 0.5)];
  vShade = aPlace.w;
  vFoil = aSpin.w > 5.5 ? 1.0 : 0.0;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vColor;
in float vShade;
in float vFoil;
out vec4 outColor;

void main() {
  vec3 normal = normalize(vNormal);
  bool back = normal.z < 0.0;
  if (back) normal = -normal;
  vec3 light = normalize(vec3(-0.35, -0.7, 0.75));
  vec3 halfway = normalize(light + vec3(0.0, 0.0, 1.0));
  vec3 base = back ? mix(vColor, vec3(1.0), 0.28) : vColor;
  float diffuse = max(dot(normal, light), 0.0);
  float shine = pow(max(dot(normal, halfway), 0.0), mix(26.0, 60.0, vFoil));
  vec3 color = base * (0.58 + 0.5 * diffuse);
  color += mix(vec3(0.16), vec3(0.85, 0.8, 0.68), vFoil) * shine;
  outColor = vec4(min(color, vec3(1.0)) * vShade, 1.0);
}`;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function createPiece(): Piece {
  return {
    state: DEAD, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    tilt: 0, turn: 0, roll: 0, tiltSpeed: 0, turnSpeed: 0, rollSpeed: 0, baseTilt: 0,
    restTilt: 0, restTurn: 0, length: 0, width: 0, curl: 0.1, kind: 0, color: 0,
    seed: 0, sink: 0, slides: 0, deposit: 0, column: 0, shade: 1,
  };
}

function createProgram(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    return null;
  }
  return program;
}

export function ConfettiChaos({ thumbnail = false }: { thumbnail?: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const sweepRef = useRef<() => void>(() => {});
  const [count, setCount] = useState(0);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const button = buttonRef.current;
    if (!stage || !canvas) return;
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: true });
    if (!gl) return;
    const program = createProgram(gl);
    if (!program) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const energy = reduce ? 0.35 : 1;
    const limit = thumbnail ? 1400 : MAX_PIECES;
    const pieces = Array.from({ length: limit }, createPiece);
    const data = new Float32Array(limit * STRIDE);
    const pointer = { x: 0, y: 0, vx: 0, vy: 0, time: 0 };
    let heights = new Float32Array(1);
    let cursor = 0;
    let width = 0;
    let height = 0;
    let unit = 1;
    let holding = false;
    let charge = 0;
    let owed = 0;
    let swirl = 0;
    let sweep = -1;
    let shake = 0;
    let dirty = true;
    let shown = 0;
    let countTimer = 0;
    let loopTimer = 0;
    let loopStep = 0;
    let frame = 0;
    let running = false;
    let visible = true;
    let last = 0;

    const corners = new Float32Array((SEGMENTS + 1) * 4);
    for (let i = 0; i <= SEGMENTS; i++) {
      const along = i / SEGMENTS - 0.5;
      corners.set([along, -0.5, along, 0.5], i * 4);
    }
    const vao = gl.createVertexArray();
    const cornerBuffer = gl.createBuffer();
    const pieceBuffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    const cornerSlot = gl.getAttribLocation(program, "aCorner");
    gl.enableVertexAttribArray(cornerSlot);
    gl.vertexAttribPointer(cornerSlot, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, pieceBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    ["aPlace", "aSpin", "aShape"].forEach((name, index) => {
      const slot = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, STRIDE * 4, index * 16);
      gl.vertexAttribDivisor(slot, 1);
    });
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    const sizeUniform = gl.getUniformLocation(program, "uSize");
    const shakeUniform = gl.getUniformLocation(program, "uShake");
    gl.uniform3fv(
      gl.getUniformLocation(program, "uPalette"),
      PALETTE.flatMap((hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)),
    );

    const columnAt = (x: number) => clamp(Math.floor(x / COLUMN), 0, heights.length - 1);
    const pileAt = (x: number) => heights[columnAt(x)];

    const stack = (piece: Piece, sign: number) => {
      for (let i = 0; i < KERNEL.length; i++) {
        const column = clamp(piece.column + i - 2, 0, heights.length - 1);
        heights[column] = Math.max(0, heights[column] + (sign * piece.deposit * KERNEL[i]) / COLUMN);
      }
    };

    const lift = (piece: Piece) => {
      if (piece.state !== REST) return;
      stack(piece, -1);
      piece.state = AIR;
      piece.slides = 0;
      piece.baseTilt = rand(4, 12) * (Math.random() < 0.5 ? -1 : 1) * energy;
      piece.tiltSpeed = piece.baseTilt * 1.6;
      piece.turnSpeed = rand(-3, 3) * energy;
      piece.rollSpeed = rand(-4, 4) * energy;
    };

    const settle = (piece: Piece) => {
      piece.state = REST;
      piece.column = columnAt(piece.x);
      piece.restTilt = Math.round(piece.tilt / Math.PI) * Math.PI + rand(-1.05, 1.05);
      piece.restTurn = Math.round(piece.turn / Math.PI) * Math.PI + rand(-0.6, 0.6);
      piece.vx = piece.vy = piece.vz = 0;
      stack(piece, 1);
    };

    const spawn = (x: number, y: number) => {
      const piece = pieces[cursor];
      cursor = (cursor + 1) % limit;
      if (piece.state === REST) stack(piece, -1);
      const roll = Math.random();
      piece.kind = roll < 0.05 ? 2 : roll < 0.24 ? 1 : 0;
      const scale = thumbnail ? 0.8 : 1;
      if (piece.kind === 2) {
        piece.length = rand(55, 95) * scale;
        piece.width = rand(3.5, 5) * scale;
        piece.curl = rand(9, 16) * (Math.random() < 0.5 ? -1 : 1);
      } else if (piece.kind === 1) {
        piece.length = piece.width = rand(7, 10) * scale;
        piece.curl = rand(0.2, 0.7);
      } else {
        piece.length = rand(9, 15) * scale;
        piece.width = rand(6, 9) * scale;
        piece.curl = rand(0.2, 1.3) * (Math.random() < 0.5 ? -1 : 1);
      }
      piece.state = AIR;
      piece.color = Math.floor(rand(0, PALETTE.length));
      piece.seed = Math.random();
      piece.sink = rand(-2, 12);
      piece.deposit = piece.kind === 2 ? 32 : piece.length * piece.width * 0.16;
      piece.x = x + rand(-8, 8);
      piece.y = y + rand(-8, 8);
      piece.z = rand(-60, 60);
      piece.vx = piece.vy = piece.vz = 0;
      piece.tilt = rand(0, 6.28);
      piece.turn = rand(0, 6.28);
      piece.roll = rand(0, 6.28);
      piece.baseTilt = rand(4, 13) * (Math.random() < 0.5 ? -1 : 1) * energy;
      piece.tiltSpeed = piece.baseTilt;
      piece.turnSpeed = rand(-3, 3) * energy;
      piece.rollSpeed = rand(-5, 5) * energy;
      piece.slides = 0;
      piece.shade = 1;
      return piece;
    };

    const kick = (piece: Piece, x: number, y: number, power: number) => {
      const dx = piece.x - x;
      const dy = piece.y - y;
      const angle = Math.hypot(dx, dy) > 14 ? Math.atan2(dy, dx) + rand(-0.5, 0.5) : rand(0, Math.PI * 2);
      const speed = power * (0.12 + Math.pow(Math.random(), 0.7) * 0.88);
      piece.vx = Math.cos(angle) * speed;
      piece.vy = Math.sin(angle) * speed - power * 0.36;
      piece.vz = rand(-0.2, 0.2) * power;
      piece.tiltSpeed = piece.baseTilt * rand(2, 4);
    };

    const explode = (x: number, y: number, strength: number, fresh: number) => {
      const power = (1700 + strength * 2900) * unit * energy;
      const radius = 70 + strength * 190;
      for (const piece of pieces) {
        if (piece.state === DEAD) continue;
        const distance = Math.hypot(piece.x - x, piece.y - y);
        if (distance > radius) continue;
        lift(piece);
        kick(piece, x, y, power * (1 - (distance / radius) * 0.6));
      }
      for (let i = 0; i < fresh; i++) kick(spawn(x, y), x, y, power);
      shake = reduce || thumbnail ? 0 : strength * 12;
    };

    const press = (x: number, y: number) => {
      pointer.x = x;
      pointer.y = y;
      pointer.vx = pointer.vy = 0;
      holding = true;
      charge = 0;
      owed = 0;
      setTouched(true);
    };

    const release = () => {
      if (!holding) return;
      holding = false;
      explode(pointer.x, pointer.y, charge, Math.round(150 * (1 - charge)));
      charge = 0;
    };

    const update = (dt: number) => {
      const floor = height - 3;
      const fade = Math.exp(-dt * 9);
      pointer.vx *= fade;
      pointer.vy *= fade;
      shake *= Math.exp(-dt * 8);
      if (shake < 0.1) shake = 0;

      if (thumbnail) {
        loopTimer -= dt;
        if (loopTimer <= 0) {
          loopStep = (loopStep + 1) % 6;
          if (loopStep === 0) sweep = 0;
          else explode(width * rand(0.3, 0.7), height * rand(0.35, 0.6), 0.1, 130);
          loopTimer = loopStep === 0 ? 1.8 : 1.4;
        }
      }

      if (holding) {
        charge = Math.min(1, charge + dt / CHARGE_TIME);
        swirl += dt * (2 + charge * 5);
        if (charge > 0.08 && charge < 1) {
          owed += dt * 420;
          for (; owed >= 1; owed--) {
            const piece = spawn(pointer.x, pointer.y);
            const angle = rand(0, Math.PI * 2);
            piece.vx = Math.cos(angle) * 300;
            piece.vy = Math.sin(angle) * 300;
          }
        }
      }
      if (sweep >= 0) {
        sweep += dt;
        if (sweep > SWEEP_TIME) sweep = -1;
      }

      const pull = holding && charge > 0.08 ? 90 + charge * 260 : 0;
      const wind = Math.hypot(pointer.vx, pointer.vy);
      const fanning = !holding && wind > 160;
      const front = sweep >= 0 ? -160 + (sweep / (SWEEP_TIME * 0.6)) * (width + 320) : -1e9;
      let alive = 0;
      let moving = shake > 0;

      for (const piece of pieces) {
        if (piece.state === DEAD) continue;
        alive++;
        const dx = piece.x - pointer.x;
        const dy = piece.y - pointer.y;
        const distance = pull || fanning ? Math.hypot(dx, dy) || 1 : 1e9;
        const swept = piece.x < front;

        if (piece.state === REST) {
          const surface = floor - pileAt(piece.x);
          const pulled = distance < pull && Math.random() < dt * 9 * (1 - distance / pull);
          const fanned =
            fanning && distance < FAN_RADIUS && Math.random() < dt * 0.03 * wind * (1 - distance / FAN_RADIUS);
          if (pulled || fanned || (swept && Math.random() < dt * 16)) {
            lift(piece);
            piece.vy = -rand(60, 260);
          } else {
            const top = Math.min(floor, surface + piece.sink);
            const ease = Math.min(1, dt * 10);
            if (piece.y < top - 0.5) {
              piece.vy += GRAVITY * 0.6 * dt;
              piece.y = Math.min(top, piece.y + piece.vy * dt);
              moving = true;
            } else {
              piece.vy = 0;
            }
            const shade = 1 - clamp((piece.y - surface - 4) / 60, 0, 1) * 0.28;
            if (Math.abs(piece.restTilt - piece.tilt) + Math.abs(shade - piece.shade) > 0.01) moving = true;
            piece.tilt += (piece.restTilt - piece.tilt) * ease;
            piece.turn += (piece.restTurn - piece.turn) * ease;
            piece.shade += (shade - piece.shade) * ease;
            continue;
          }
        }

        moving = true;
        piece.shade += (1 - piece.shade) * Math.min(1, dt * 8);

        if (distance < pull) {
          const orbit = Math.cbrt((piece.seed * 97) % 1) * (18 + charge * 92) * Math.min(1, unit * 1.1);
          const longitude = piece.seed * 6283 + swirl;
          const rise = ((piece.seed * 911) % 1) * 2 - 1;
          const ring = Math.sqrt(1 - rise * rise) * orbit;
          const grip = Math.min(1, dt * 12);
          const far = clamp((distance - orbit) / 120, 0, 1);
          const toX = pointer.x + Math.cos(longitude) * ring + rise * orbit * 0.3;
          const toY = pointer.y + rise * orbit * 0.95 - Math.cos(longitude) * ring * 0.3;
          const toZ = Math.sin(longitude) * ring;
          piece.vx += (clamp((toX - piece.x) * 9, -1100, 1100) - (dy / distance) * far * 520 - piece.vx) * grip;
          piece.vy += (clamp((toY - piece.y) * 9, -1100, 1100) + (dx / distance) * far * 520 - piece.vy) * grip;
          piece.vz += ((toZ - piece.z) * 9 - piece.vz) * grip;
        } else {
          let airX = 0;
          let airY = 0;
          if (fanning && distance < FAN_RADIUS) {
            const falloff = 1 - distance / FAN_RADIUS;
            airX = pointer.vx * falloff * 1.1;
            airY = pointer.vy * falloff * 1.1 - Math.abs(pointer.vx) * falloff * 0.3;
          }
          if (swept) {
            airX += 2600;
            airY -= 260 + piece.seed * 500;
          }
          const cosTilt = Math.cos(piece.tilt);
          const nx = cosTilt * Math.sin(piece.turn);
          const ny = -Math.sin(piece.tilt);
          const nz = cosTilt * Math.cos(piece.turn);
          const rx = piece.vx - airX;
          const ry = piece.vy - airY;
          const rz = piece.vz;
          const rush = 1 + Math.hypot(rx, ry, rz) / 1100;
          const along = rx * nx + ry * ny + rz * nz;
          const heavy = piece.kind === 2 ? 0.6 : 0.85 + piece.seed * 0.4;
          const edge = 1 / (1 + EDGE_DRAG * heavy * rush * dt);
          const face = 1 / (1 + FACE_DRAG * heavy * rush * dt) - edge;
          piece.vx = airX + rx * edge + nx * along * face;
          piece.vy = airY + ry * edge + ny * along * face + GRAVITY * dt;
          piece.vz = rz * edge + nz * along * face - piece.z * dt * 2;
        }

        piece.x += piece.vx * dt;
        piece.y += piece.vy * dt;
        piece.z = clamp(piece.z + piece.vz * dt, -220, 220);
        piece.tiltSpeed += (piece.baseTilt - piece.tiltSpeed) * Math.min(1, dt * 1.6);
        piece.tilt += piece.tiltSpeed * dt;
        piece.turn += piece.turnSpeed * dt;
        piece.roll += piece.rollSpeed * dt;

        if (piece.x < -80 || piece.x > width + 80) {
          piece.state = DEAD;
          continue;
        }
        const surface = Math.min(floor, floor - pileAt(piece.x) + piece.sink);
        if (piece.y >= surface && piece.vy >= 0 && piece.x >= 0 && piece.x <= width) {
          piece.y = surface;
          const slope = (pileAt(piece.x + COLUMN * 2) - pileAt(piece.x - COLUMN * 2)) / (COLUMN * 4);
          if (swept) {
            piece.vy = -rand(80, 240);
          } else if (Math.abs(slope) > REPOSE && piece.slides < 14) {
            piece.slides++;
            piece.vx = -Math.sign(slope) * rand(90, 220);
            piece.vy = -rand(20, 70);
          } else if (piece.vy > 420 && piece.slides < 2) {
            piece.slides++;
            piece.vy *= -0.18;
            piece.vx *= 0.5;
          } else {
            settle(piece);
          }
        } else if (piece.y > floor + 60) {
          piece.state = DEAD;
        }
      }

      dirty = dirty || moving;
      countTimer += dt;
      if (!thumbnail && countTimer > 0.2 && alive !== shown) {
        countTimer = 0;
        shown = alive;
        setCount(alive);
      }
    };

    const draw = () => {
      if (!dirty) return;
      dirty = false;
      let total = 0;
      for (const piece of pieces) {
        if (piece.state === DEAD) continue;
        const at = total++ * STRIDE;
        data[at] = piece.x;
        data[at + 1] = piece.y;
        data[at + 2] = piece.z;
        data[at + 3] = piece.shade;
        data[at + 4] = piece.tilt;
        data[at + 5] = piece.turn;
        data[at + 6] = piece.roll;
        data[at + 7] = piece.color;
        data[at + 8] = piece.length;
        data[at + 9] = piece.width;
        data[at + 10] = piece.curl;
        data[at + 11] = piece.kind;
      }
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (!total) return;
      gl.uniform2f(shakeUniform, rand(-shake, shake), rand(-shake, shake));
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, total * STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEGMENTS + 1) * 2, total);
    };

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const stretch = width ? rect.width / width : 1;
      const drop = height ? rect.height - height : 0;
      width = rect.width;
      height = rect.height;
      unit = clamp(Math.min(width, height) / 760, 0.45, 1.15);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(sizeUniform, width, height);
      heights = new Float32Array(Math.ceil(width / COLUMN) + 1);
      for (const piece of pieces) {
        piece.x *= stretch;
        piece.y += drop;
        if (piece.state !== REST) continue;
        piece.column = columnAt(piece.x);
        stack(piece, 1);
      }
      dirty = true;
      draw();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      update(dt);
      draw();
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

    const local = (event: PointerEvent) => {
      const rect = stage.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      try {
        button?.setPointerCapture(event.pointerId);
      } catch {}
      const point = local(event);
      press(point.x, point.y);
    };
    const onMove = (event: PointerEvent) => {
      const point = local(event);
      const elapsed = (event.timeStamp - pointer.time) / 1000;
      if (elapsed > 0 && elapsed < 0.1) {
        const blend = 0.5;
        pointer.vx += (clamp((point.x - pointer.x) / elapsed, -3200, 3200) - pointer.vx) * blend;
        pointer.vy += (clamp((point.y - pointer.y) / elapsed, -3200, 3200) - pointer.vy) * blend;
      }
      pointer.x = point.x;
      pointer.y = point.y;
      pointer.time = event.timeStamp;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      if (!event.repeat) press(width * rand(0.3, 0.7), height * rand(0.35, 0.6));
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === " " || event.key === "Enter") release();
    };
    const onMenu = (event: Event) => event.preventDefault();

    sweepRef.current = () => {
      if (sweep < 0) sweep = 0;
    };

    resize();
    if (!thumbnail && !reduce) explode(width / 2, height * 0.5, 0.35, 420);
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

    button?.addEventListener("pointerdown", onDown);
    button?.addEventListener("pointermove", onMove);
    button?.addEventListener("pointerup", release);
    button?.addEventListener("pointercancel", release);
    button?.addEventListener("lostpointercapture", release);
    button?.addEventListener("keydown", onKeyDown);
    button?.addEventListener("keyup", onKeyUp);
    button?.addEventListener("blur", release);
    button?.addEventListener("contextmenu", onMenu);
    start();

    return () => {
      stop();
      resizeObserver.disconnect();
      visibility.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      button?.removeEventListener("pointerdown", onDown);
      button?.removeEventListener("pointermove", onMove);
      button?.removeEventListener("pointerup", release);
      button?.removeEventListener("pointercancel", release);
      button?.removeEventListener("lostpointercapture", release);
      button?.removeEventListener("keydown", onKeyDown);
      button?.removeEventListener("keyup", onKeyUp);
      button?.removeEventListener("blur", release);
      button?.removeEventListener("contextmenu", onMenu);
      gl.deleteBuffer(cornerBuffer);
      gl.deleteBuffer(pieceBuffer);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
    };
  }, [thumbnail]);

  return (
    <div
      ref={stageRef}
      className={thumbnail ? "text-foreground" : "craft-fill not-prose text-foreground"}
      style={{
        position: "relative",
        width: "100%",
        overflow: "hidden",
        touchAction: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
        ...(thumbnail
          ? { maxWidth: "28rem", marginInline: "auto", aspectRatio: "16 / 9", pointerEvents: "none" }
          : { minHeight: "30rem" }),
      }}
    >
      {!thumbnail && (
        <button
          ref={buttonRef}
          type="button"
          aria-label="Confetti. Press to pop a burst, or press and hold to gather a bigger one."
          className="focus-visible:outline-2 focus-visible:-outline-offset-8 focus-visible:outline-ring"
          style={{ position: "absolute", inset: 0, background: "transparent", border: 0, cursor: "crosshair", touchAction: "none" }}
        />
      )}
      <canvas
        ref={canvasRef}
        aria-hidden
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
      />
      {!thumbnail && (
        <div
          style={{
            position: "absolute",
            top: "1.5rem",
            left: 0,
            right: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "0.5rem",
            pointerEvents: "none",
          }}
        >
          <span className="text-sm font-medium tabular-nums">
            {!touched
              ? "Click to pop. Hold to gather, then let go."
              : count > 0
                ? `${count.toLocaleString("en-US")} ${count === 1 ? "piece" : "pieces"} to clean up`
                : "All clean. Go on, make a mess."}
          </span>
          {touched && count > 0 && (
            <button
              type="button"
              onClick={() => sweepRef.current()}
              className="rounded-full border bg-background px-3 py-1 text-xs font-medium transition-transform active:scale-[0.97]"
              style={{ pointerEvents: "auto", cursor: "pointer" }}
            >
              Sweep up
            </button>
          )}
        </div>
      )}
    </div>
  );
}
