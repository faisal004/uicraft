"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import * as THREE from "three";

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
const START = { yaw: 1.15, pitch: 0.42 };

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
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

function studio(renderer: THREE.WebGLRenderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color("#4b4a49");
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(15, 15.4, 16) });
  const warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.8, 5.5) });
  const panel = new THREE.PlaneGeometry(1, 1);
  const place = (material: THREE.Material, x: number, y: number, z: number, w: number, h: number) => {
    const mesh = new THREE.Mesh(panel, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, 1);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  place(glow, 0, 9, -2, 10, 4);
  place(glow, -9, 1, -3, 3, 9);
  place(warm, 8, -3, -6, 2, 8);
  place(glow, 7, 5, 6, 1, 7);
  place(glow, -5, 4, 8, 5, 1);
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(room, 0.03);
  generator.dispose();
  [glow, warm, panel].forEach((thing) => thing.dispose());
  return target;
}

function splinter() {
  const roll = Math.random();
  const cut = rand(-0.28, 0.28);
  const other = rand(-0.28, 0.28);
  if (roll < 0.3) return [[[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5]], [[-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]];
  if (roll < 0.55) return [[[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5]], [[0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]];
  if (roll < 0.75) return [[[-0.5, -0.5], [cut, -0.5], [other, 0.5], [-0.5, 0.5]], [[cut, -0.5], [0.5, -0.5], [0.5, 0.5], [other, 0.5]]];
  return [
    [[-0.5, -0.5], [0.5, -0.5], [cut, other]],
    [[0.5, -0.5], [0.5, 0.5], [cut, other]],
    [[0.5, 0.5], [-0.5, 0.5], [cut, other]],
    [[-0.5, 0.5], [-0.5, -0.5], [cut, other]],
  ];
}

function shards({ size, dark }: Code) {
  const spots: number[] = [];
  const depths: number[] = [];
  const seeds: number[] = [];
  const cores: number[] = [];
  const rims: number[] = [];
  const grain = 1.006;
  const add = (outline: number[][], cx: number, cy: number, scale: number, thick: number) => {
    const depth = 1 + (Math.random() < 0.5 ? -1 : 1) * Math.pow(Math.random(), 0.8) * 0.4;
    const seed = Math.random();
    const front = outline.map(([x, y]) => ({ x: cx + x * scale, y: cy + y * scale, d: depth + rand(-0.004, 0.004) }));
    const middle = front.reduce((sum, { x, y }) => ({ x: sum.x + x / front.length, y: sum.y + y / front.length }), { x: 0, y: 0 });
    const lean = rand(0, 0.45);
    const tip = { x: lerp(middle.x, front[0].x, lean), y: lerp(middle.y, front[0].y, lean), d: depth + thick, rim: 1 };
    const put = (...corners: { x: number; y: number; d: number; rim: number }[]) =>
      corners.forEach(({ x, y, d, rim }) => {
        spots.push(x, y, 0);
        depths.push(d);
        seeds.push(seed);
        cores.push(middle.x, middle.y, depth);
        rims.push(rim);
      });
    const flat = front.map((corner) => ({ ...corner, rim: 1 }));
    for (let i = 1; i < flat.length - 1; i++) put(flat[0], flat[i], flat[i + 1]);
    const edge = front.flatMap((corner, i) => {
      const after = front[(i + 1) % front.length];
      return [{ ...corner, rim: 0 }, { x: (corner.x + after.x) / 2, y: (corner.y + after.y) / 2, d: (corner.d + after.d) / 2, rim: 0 }];
    });
    const belt = edge.map((corner) => {
      const inward = rand(0.25, 0.55);
      return { x: lerp(corner.x, tip.x, inward), y: lerp(corner.y, tip.y, inward), d: depth + thick * clamp(inward + rand(0, 0.4), 0, 0.95), rim: 0.6 };
    });
    edge.forEach((corner, i) => {
      const after = (i + 1) % edge.length;
      put(corner, belt[i], edge[after]);
      put(edge[after], belt[i], belt[after]);
      put(belt[i], tip, belt[after]);
    });
  };
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (!dark[row * size + col]) continue;
      const x = col - (size - 1) / 2;
      const y = (size - 1) / 2 - row;
      splinter().forEach((outline) => add(outline, x, y, grain, rand(0.008, 0.03)));
      if (Math.random() < 0.7) add([[-0.5, -0.4], [0.5, -0.2], [0, 0.5]], x + rand(-0.3, 0.3), y + rand(-0.3, 0.3), rand(0.08, 0.26), rand(0.004, 0.012));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3));
  geometry.setAttribute("aDepth", new THREE.Float32BufferAttribute(depths, 1));
  geometry.setAttribute("aCore", new THREE.Float32BufferAttribute(cores, 3));
  geometry.setAttribute("aRim", new THREE.Float32BufferAttribute(rims, 1));
  geometry.setAttribute("aSeed", new THREE.Float32BufferAttribute(seeds, 1));
  return geometry;
}

function painted(width: number, height: number, stops: [number, string][], cy: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  const fade = context.createRadialGradient(width / 2, height * cy, 0, width / 2, height * cy, width * 0.5);
  stops.forEach(([at, color]) => fade.addColorStop(at, color));
  context.fillStyle = fade;
  context.fillRect(0, 0, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const DRIFT = `
attribute float aDepth; attribute float aSeed; uniform float uTime; uniform float uSpread; uniform float uEye;
vec3 hang(vec3 p) {
  float reach = 1.0 + (aDepth - 1.0) * uSpread + sin(uTime * (0.25 + aSeed * 0.3) + aSeed * 40.0) * 0.006 * uSpread;
  vec3 origin = vec3(0.0, 0.0, uEye);
  return origin + (p - origin) * reach;
}`;

function createWorld({ renderer, still, thumbnail, report }: Setup): World {
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const backdrop = painted(512, 512, [[0, "#f6f5f2"], [0.55, "#ecebe7"], [1, "#d2d0cb"]], 0.46);
  scene.background = backdrop;
  const camera = new THREE.PerspectiveCamera(20, 1, 1, 900);
  const environment = studio(renderer);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.55;
  const key = new THREE.DirectionalLight("#ffffff", 3.4);
  key.position.set(-6, 9, -4);
  const rim = new THREE.DirectionalLight("#fff0e4", 0.7);
  rim.position.set(8, -3, -7);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  key.castShadow = true;
  key.shadow.mapSize.setScalar(2048);
  key.shadow.bias = -0.002;
  key.shadow.normalBias = 0.08;
  scene.add(key, key.target, rim);
  const pool = painted(256, 256, [[0, "rgb(30 28 34 / 0.4)"], [0.45, "rgb(30 28 34 / 0.17)"], [1, "rgb(30 28 34 / 0)"]], 0.5);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false }));
  scene.add(shade);

  const uniforms = { uTime: { value: 0 }, uSpread: { value: 0 }, uEye: { value: 90 }, uClear: { value: 1 } };
  const material = new THREE.MeshPhysicalMaterial({ color: "#070708", roughness: 0.13, metalness: 0, ior: 1.6, flatShading: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${DRIFT}\nattribute vec3 aCore; attribute float aRim; varying vec3 vCut; varying float vRim; varying float vSeed;`)
      .replace("#include <begin_vertex>", "vec3 transformed = hang(position); vCut = vec3(position.xy - aCore.xy, (aDepth - aCore.z) * uEye); vRim = aRim; vSeed = aSeed;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vCut; varying float vRim; varying float vSeed; uniform float uClear;
        float speck(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float cloud(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + vec2(1, 1)), f.x), f.y);
        }`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `vec3 strike = (vec3(fract(vSeed * 17.0), fract(vSeed * 31.0), fract(vSeed * 47.0)) - 0.5) * vec3(1.3, 1.3, 2.4);
        float blow = length((vCut - strike) * vec3(1.0, 1.0, 0.45));
        float wander = cloud(vCut.xy * 4.0 + vCut.z * 1.3 + vSeed * 50.0);
        float relief = (sin(blow * 21.0 + wander * 3.0) * 0.011 * smoothstep(1.4, 0.2, blow) + wander * 0.05) * uClear;
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1);
        normal = normalize(abs(det) * normal - sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2));`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `float thin = pow(1.0 - vRim, 2.2) * uClear;
        float smoke = 0.55 + 0.9 * cloud(vCut.xy * 3.0 + vCut.z + vSeed * 9.0);
        totalEmissiveRadiance += mix(vec3(0.05, 0.03, 0.02), vec3(0.035, 0.036, 0.042), step(0.45, vSeed)) * thin * smoke;
        totalEmissiveRadiance += vec3(0.5, 0.5, 0.52) * smoothstep(0.045, 0.0, vRim) * uClear * 0.4;`,
      );
  };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${DRIFT}`).replace("#include <begin_vertex>", "vec3 transformed = hang(position);");
  };
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.customDepthMaterial = depth;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);

  const target = new THREE.Vector3();
  let size = 29;
  let next: Code | null = null;
  let spread = 0;
  let time = 0;
  let yaw = START.yaw;
  let pitch = START.pitch;
  let spin = 0;
  let flight: { yaw: number; pitch: number } | null = null;
  let held = false;
  let touched = false;
  let rest = 0;
  let shownOn = false;
  let shownFormed = false;

  const load = (code: Code) => {
    size = code.size;
    uniforms.uEye.value = size * 2.7;
    mesh.geometry.dispose();
    mesh.geometry = shards(code);
    const reach = size * 1.35;
    key.position.set(-size * 0.9, size * 1.5, size * 0.1);
    Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: size * 5 });
    key.shadow.camera.updateProjectionMatrix();
    shade.scale.set(size * 2, 1, size * 3.4);
    shade.position.set(0, -size * 0.86, 0);
  };
  const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

  return {
    scene,
    camera,
    setCode: (code) => {
      if (spread === 0 || still) load(code);
      else next = code;
      shownFormed = false;
    },
    act: (on) => {
      touched = true;
      spin = 0;
      flight = on ? { yaw: 0, pitch: 0 } : { yaw: (Math.random() < 0.5 ? -1 : 1) * rand(0.9, 2), pitch: rand(0.25, 0.6) };
    },
    press: () => {
      held = true;
      touched = true;
      flight = null;
      spin = 0;
    },
    drag: (dx, dy) => {
      const calm = lerp(0.35, 1, smooth(0.03, 0.3, Math.hypot(yaw, pitch)));
      yaw = wrap(yaw - dx * 0.006 * calm);
      pitch = clamp(pitch + dy * 0.005 * calm, -1.25, 1.25);
      spin = lerp(spin, -dx * 0.2, 0.4);
    },
    release: () => {
      held = false;
    },
    update: (dt, view) => {
      time += dt;
      if (next) {
        spread = damp(spread, 1.9, 7, dt);
        if (spread > 1.75) {
          load(next);
          next = null;
        }
      } else spread = still ? 1 : damp(spread, 1, 2.6, dt);
      mesh.scale.setScalar(1);
      uniforms.uSpread.value = spread;
      uniforms.uTime.value = still ? 0 : time;

      if (thumbnail) {
        rest += dt;
        if (rest > 6) {
          rest = 0;
          flight = flight?.yaw === 0 ? { ...START } : { yaw: 0, pitch: 0 };
        }
      }
      if (flight) {
        yaw = still ? flight.yaw : damp(yaw, flight.yaw, 1.9, dt);
        pitch = still ? flight.pitch : damp(pitch, flight.pitch, 1.9, dt);
      } else if (!held) {
        yaw = wrap(yaw + spin * dt);
        spin = damp(spin, 0, 2.4, dt);
        const off = Math.hypot(yaw, pitch);
        if (off < 0.13) {
          yaw = damp(yaw, 0, 5, dt);
          pitch = damp(pitch, 0, 5, dt);
        } else if (!touched && !still) yaw = START.yaw + Math.sin(time * 0.22) * 0.35;
      }
      const off = Math.hypot(yaw, pitch);
      if (off < 0.0015) yaw = pitch = 0;

      const { full } = framing(size + 1, view);
      const aspect = view.width / view.height;
      const distance = uniforms.uEye.value;
      const back = 1 + 0.5 * smooth(0.1, 0.9, off);
      const fov = (Math.atan((full * back) / 2 / distance) * 360) / Math.PI;
      aim(camera, target, pitch, yaw, 2 * distance * Math.tan((fov * Math.PI) / 360), fov, aspect);
      camera.setViewOffset(view.width, view.height, 0, (view.bottom - view.top) / 2, view.width, view.height);

      scene.environmentIntensity = lerp(0.1, 1, smooth(0.02, 0.5, off));
      uniforms.uClear.value = smooth(0.01, 0.35, off);
      key.intensity = lerp(0.8, 3.4, uniforms.uClear.value);
      shade.material.opacity = smooth(0.06, 0.45, pitch);

      const formed = off < 0.012 && Math.abs(spread - 1) < 0.05 && !next;
      const on = formed || (flight?.yaw === 0 && flight.pitch === 0);
      if (formed !== shownFormed || on !== shownOn) {
        shownFormed = formed;
        shownOn = on;
        report(on, formed);
      }
    },
    dispose: () => {
      mesh.geometry.dispose();
      material.dispose();
      environment.dispose();
      depth.dispose();
      key.shadow.dispose();
      shade.geometry.dispose();
      shade.material.dispose();
      [backdrop, pool].forEach((texture) => texture.dispose());
    },
  };
}

export function ShatteredQr({ thumbnail = false }: { thumbnail?: boolean }) {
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
        background: "#e9e8e6",
        ...(thumbnail
          ? { maxWidth: "28rem", marginInline: "auto", aspectRatio: "16 / 9", pointerEvents: "none", borderRadius: 12 }
          : { minHeight: "34rem" }),
      }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={on ? "Shards of black glass lined up into a QR code" : "Shards of black glass hanging in space like a frozen explosion"}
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
                  "Drag to orbit. They line up from one angle"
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
              {on ? "Break it up" : "Line it up"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
