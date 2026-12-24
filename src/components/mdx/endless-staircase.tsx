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
  ${SKY}
  void main() {
    gl_FragColor = vec4(sky(gl_FragCoord.xy), 1.0);
  }
`;

const STEP_VERTEX = `
  attribute vec3 aBall;
  attribute vec2 aDir;
  attribute float aGlow;
  attribute float aWindow;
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

  float arch(vec2 p, float w, float h) {
    float body = max(abs(p.x) - w, abs(p.y + h * 0.5) - h * 0.5);
    return min(body, length(p) - w);
  }

  void main() {
    vec3 color;
    float depth = -vLocal.y;
    if (vFace.y > 0.5) {
      color = mix(vec3(1.0, 0.900, 0.790), vec3(1.0, 0.835, 0.715), vLocal.x * 0.5 + vLocal.z * 0.5 + 0.5);
      float back = dot(vLocal.xz, vDir);
      color = mix(color, vec3(0.870, 0.560, 0.540), smoothstep(0.12, 0.5, back) * 0.5);
      float lip = smoothstep(0.455, 0.47, -back);
      color = mix(color, vec3(1.0, 0.970, 0.900), lip);
      color = mix(color, vec3(1.0, 0.720, 0.270), vGlow * 0.78);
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
      vec2 p = vec2(u, 1.12 - depth);
      float pixel = fwidth(p.y) + 1e-5;
      float hole = 1.0 - smoothstep(-pixel, pixel, arch(p, 0.15, 0.42));
      float frame = 1.0 - smoothstep(-pixel, pixel, arch(p, 0.2, 0.46));
      vec3 inside = mix(vec3(0.300, 0.110, 0.290), vec3(1.0, 0.790, 0.420), smoothstep(0.02, 0.3, vGlow));
      color = mix(color, color * 1.14 + 0.03, frame * vWindow);
      color = mix(color, inside, hole * vWindow);
      color = mix(color, vec3(1.0, 0.640, 0.330), vGlow * 0.3 * exp(-depth * 3.0));
      color = mix(color, sky(gl_FragCoord.xy), smoothstep(1.3, 4.6, depth));
    }
    gl_FragColor = vec4(color, 1.0);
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
  const skyMaterial = new THREE.ShaderMaterial({
    uniforms: { uResolution },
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
    balls.needsUpdate = true;
    glows.needsUpdate = true;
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
    if (!still) hops += delta / HOP_SECONDS;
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
    [skyGeometry, stepGeometry, ballGeometry].forEach((geometry) => geometry.dispose());
    [skyMaterial, stepMaterial, ballMaterial].forEach((material) => material.dispose());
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
