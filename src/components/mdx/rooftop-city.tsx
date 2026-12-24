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
const AIM = -2.7;
const AZIMUTH = 0.5;
const FOV = 36;

const BUILDING = 0;
const PLAIN = 1;
const LAMP = 2;
const TREE = 3;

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
  const add = (x: number, y: number, z: number, w: number, h: number, d: number, kind: number) =>
    boxes.push({ x, y, z, w, h, d, kind, seed: random() });

  const dress = (x: number, y: number, z: number, w: number, d: number, tall: boolean) => {
    add(x, y, z, w * 0.94, 0.035, d * 0.94, PLAIN);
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
      add(x, y, z, width, height * share, depth, BUILDING);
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
      if (!column && !row) continue;
      const x = column * 2;
      const z = row * 2;
      const ring = Math.max(Math.abs(column), Math.abs(row));
      const park = (column === -1 && row === 1) || (column === 2 && row === -1);
      if (park) {
        for (let i = 0; i < 26; i++) {
          const size = 0.13 + random() * 0.14;
          trees.push({
            x: x + (random() - 0.5) * 1.3,
            y: size * 0.75,
            z: z + (random() - 0.5) * 1.3,
            w: size,
            h: size * 1.25,
            d: size,
            kind: TREE,
            seed: random(),
          });
        }
        continue;
      }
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

  add(0, 0, 0, TOWER * 2, DROP * (1 - SCALE) - 0.012, TOWER * 2, BUILDING);
  for (const side of [-1, 1]) {
    add(side * (EDGE - 0.06), 0, 0, 0.12, 0.22, EDGE * 2, PLAIN);
    add(0, 0, side * (EDGE - 0.06), EDGE * 2 - 0.24, 0.22, 0.12, PLAIN);
    for (const other of [-1, 1]) add(side * (EDGE - 0.06), 0.22, other * (EDGE - 0.06), 0.12, 0.1, 0.12, LAMP);
  }
  return { boxes, trees };
}

const SKY = `
  uniform vec2 uResolution;
  vec3 sky() {
    float y = gl_FragCoord.y / uResolution.y;
    vec3 color = mix(vec3(0.120, 0.115, 0.290), vec3(0.520, 0.265, 0.430), smoothstep(0.1, 0.72, y));
    color = mix(color, vec3(0.960, 0.520, 0.400), smoothstep(0.62, 1.12, y));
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
  uniform float uTime;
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

    if (vKind > 2.5) {
      color = mix(vec3(0.050, 0.125, 0.180), vec3(0.150, 0.330, 0.310), n.y * 0.5 + 0.5) * (0.8 + vSeed * 0.4);
    } else if (vKind > 1.5) {
      color = vec3(1.0, 0.330, 0.260) * (0.75 + 0.35 * sin(uTime * 2.4 + vSeed * 40.0));
    } else if (n.y > 0.5) {
      color = tone * 1.3 + vec3(0.075, 0.060, 0.100);
      vec2 rim = vSize.xz * 0.5 - abs(vSpot.xz);
      float edge = min(rim.x, rim.y);
      color += vec3(0.300, 0.190, 0.220) * (1.0 - smoothstep(0.018, 0.03, edge));
    } else if (vKind < 0.5) {
      bool side = abs(n.x) > 0.5;
      float width = side ? vSize.z : vSize.x;
      float along = (side ? vSpot.z : vSpot.x) + width * 0.5;
      vec2 count = max(floor(vec2(width / 0.135, vSize.y / 0.165)), vec2(1.0));
      vec2 grid = vec2(along / width, vSpot.y / vSize.y) * count;
      vec2 cell = floor(grid);
      vec2 p = fract(grid) - 0.5;
      vec2 pixel = fwidth(grid);
      float blur = max(pixel.x, pixel.y);
      vec2 mask = 1.0 - smoothstep(vec2(0.27, 0.3) - pixel, vec2(0.27, 0.3) + pixel, abs(p));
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
      color = mix(color, glass, pane);
    }

    if (n.y < 0.5 && vKind < 1.5) {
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
  uniform float uTime;
  ${FOG}
  ${HASH}
  varying vec2 vPlace;

  float box(vec2 p, vec2 size) {
    vec2 q = abs(p) - size;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  }

  vec3 cars(float across, float along, float road) {
    vec3 light = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      float side = i == 0 ? 1.0 : -1.0;
      float lane = exp(-pow((across - side * 0.095) / 0.035, 2.0));
      float speed = 0.42 + hash(vec2(road, side + 3.0)) * 0.3;
      float path = along * side - uTime * speed;
      float slot = floor(path / 1.15);
      float exists = step(0.3, hash(vec2(slot, road * 13.0 + side)));
      float at = fract(path / 1.15) - 0.75;
      float trail = smoothstep(-0.42, 0.0, at) * (1.0 - smoothstep(0.0, 0.03, at));
      vec3 color = i == 0 ? vec3(1.0, 0.880, 0.640) : vec3(1.0, 0.210, 0.170);
      light += color * lane * trail * trail * exists;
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
    vec3 color = mix(road, walk, pave);
    if (outside) color = vec3(0.255, 0.225, 0.370);

    vec2 fromRoad = abs(p) - 1.0;
    vec2 roads = floor(vPlace * 0.5) * 2.0 + 1.0;
    vec2 off = vPlace - roads;
    if (!outside && pave < 0.99) {
      float dash = step(0.5, fract(vPlace.y * 4.0)) * (1.0 - smoothstep(0.008, 0.008 + pixel, abs(off.x))) * step(abs(p.y), 0.74);
      dash += step(0.5, fract(vPlace.x * 4.0)) * (1.0 - smoothstep(0.008, 0.008 + pixel, abs(off.y))) * step(abs(p.x), 0.74);
      color += vec3(0.420, 0.390, 0.500) * dash * (1.0 - pave) * 0.6;
      color += cars(off.x, vPlace.y, roads.x) * (1.0 - pave);
      color += cars(off.y, vPlace.x, roads.y + 40.0) * (1.0 - pave);
    }
    if (!outside) {
      vec2 lamp = vec2(abs(abs(p.x) - 0.42), abs(abs(p.y) - 0.42));
      vec2 toX = vec2(fromRoad.x + 0.2, lamp.y);
      vec2 toY = vec2(lamp.x, fromRoad.y + 0.2);
      float pool = exp(-dot(toX, toX) * 26.0) + exp(-dot(toY, toY) * 26.0);
      color += vec3(1.0, 0.560, 0.230) * pool * 0.62;
      color += vec3(0.560, 0.280, 0.140) * exp(-abs(curb) * 5.0) * 0.4;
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

  const { boxes, trees } = planCity();
  const matrix = new THREE.Matrix4();
  const parts = [
    { geometry: boxGeometry, items: boxes },
    { geometry: treeGeometry, items: trees },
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
    [skyGeometry, groundGeometry, boxGeometry, treeGeometry].forEach((geometry) => geometry.dispose());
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
