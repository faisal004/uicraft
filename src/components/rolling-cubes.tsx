"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import {
  Component,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  Color,
  type DirectionalLight,
  type InstancedMesh,
  MathUtils,
  Object3D,
  type PerspectiveCamera,
  Quaternion,
  Vector3,
} from "three";

/* -------------------------------------------------------------------------- */
/*  Config                                                                    */
/* -------------------------------------------------------------------------- */

const LOOP_SECONDS = 8.5;
const ROLL_PHASE_SPAN = 0.25;
const STATIC_PHASE = 0.3; // frame shown when reduced motion is on
const MAX_DELTA = 0.1; // clamp so tab/scroll resumes don't jump the animation

const BACKGROUND = "#eeeeee";
const GRID_LINE = "#bdbdbd";
const RED = "#a81008";
const LIGHT = "#bdbdbd";
const DARK = "#555555";

const LEVEL_MIN = -7;
const LEVEL_MAX = 2;
const LANES = 9;
const CUBES_PER_LEVEL = LANES * 2;

// Camera sits on the small end of the field and looks toward the big end.
const CAMERA_POSITION: [number, number, number] = [6, 11, 9];
// Off-axis lens shift: puts the zoom centre (tiny cubes) at the lower right.
const LENS_SHIFT_X = -0.35;
const LENS_SHIFT_Y = 0.3;

const SHADOW_EXTENT = 35; // half-width of the shadow frustum at zoom = 1

/* -------------------------------------------------------------------------- */
/*  Cube data (deterministic -> identical on server and client)               */
/* -------------------------------------------------------------------------- */
/*
 * The field is self-similar: every "level" is the same arrangement at 2x the
 * size, stretching away from the camera. The camera zooms by exactly 2x per
 * loop and every animated value depends on u = phase + level, so the frame at
 * phase 1 equals the frame at phase 0 and the loop is seamless.
 */

function random(seed: number) {
  const value = Math.sin(seed * 127.1 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

const AXIS_Z = new Vector3(0, 0, 1);
const ROLL_DIRECTION = new Vector3(1, 0, 0.4).normalize();
const ROLL_ORIENTATION = new Quaternion().setFromAxisAngle(
  new Vector3(0, 1, 0),
  -Math.atan2(ROLL_DIRECTION.z, ROLL_DIRECTION.x),
);

type Cube = {
  level: number;
  x: number;
  z: number;
  size: number;
  start: number;
  turns: number;
  color: string;
};

const CUBES: Cube[] = Array.from(
  { length: LEVEL_MAX - LEVEL_MIN + 1 },
  (_, i) => i + LEVEL_MIN,
).flatMap((level) => {
  const scale = 2 ** level;
  return Array.from({ length: CUBES_PER_LEVEL }, (_, index): Cube => {
    const r = (n: number) => random(index * 13 + n);
    const row = Math.floor(index / LANES);
    const lane = index % LANES;
    const along = (-16 + row * 5 + (r(1) - 0.5) * 0.2) * scale;
    const across = (-6.4 + lane * 1.6 + (r(2) - 0.5) * 0.16) * scale;
    const colorRoll = random(index * 17 + 11);

    return {
      level,
      x: ROLL_DIRECTION.x * along - ROLL_DIRECTION.z * across,
      z: ROLL_DIRECTION.z * along + ROLL_DIRECTION.x * across,
      size: scale * (0.4 + 0.85 * r(4)),
      start: r(3) * (1 - ROLL_PHASE_SPAN),
      turns: 1 + Math.floor(r(5) * 2),
      color: colorRoll < 0.43 ? RED : colorRoll < 0.9 ? LIGHT : DARK,
    };
  });
});

/* -------------------------------------------------------------------------- */
/*  Infinite grid floor                                                       */
/* -------------------------------------------------------------------------- */
/*
 * Procedural, anti-aliased grid in world space. Cell sizes are powers of two
 * chosen from on-screen size, so the grid looks identical after each 2x zoom
 * and fades out cleanly toward the horizon.
 */

const GRID_VERTEX = /* glsl */ `
  varying vec2 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const GRID_FRAGMENT = /* glsl */ `
  uniform vec3 uBackground;
  uniform vec3 uLine;
  varying vec2 vWorld;

  float gridLevel(vec2 p, float cell, float pixelsPerCell) {
    vec2 q = p / cell;
    vec2 w = max(fwidth(q), vec2(1e-6));
    vec2 g = abs(fract(q - 0.5) - 0.5) / w;
    float line = 1.0 - clamp(min(g.x, g.y), 0.0, 1.0);
    return line * smoothstep(6.0, 20.0, pixelsPerCell);
  }

  void main() {
    float wp = max(max(fwidth(vWorld.x), fwidth(vWorld.y)), 1e-7);
    float cell = exp2(ceil(log2(wp * 6.0)));
    float a = 0.0;
    for (int i = 0; i < 4; i++) {
      a = max(a, gridLevel(vWorld, cell, cell / wp));
      cell *= 2.0;
    }
    gl_FragColor = vec4(mix(uBackground, uLine, a), 1.0);
  }
`;

function hexToVec3(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return new Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function GridFloor() {
  const uniforms = useMemo(
    () => ({
      uBackground: { value: hexToVec3(BACKGROUND) },
      uLine: { value: hexToVec3(GRID_LINE) },
    }),
    [],
  );

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={-1}>
      <planeGeometry args={[4000, 4000]} />
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={GRID_VERTEX}
        fragmentShader={GRID_FRAGMENT}
        depthTest={false}
        depthWrite={false}
      />
    </mesh>
  );
}

/* -------------------------------------------------------------------------- */
/*  Scene                                                                     */
/* -------------------------------------------------------------------------- */

function CubeField({ animate }: { animate: boolean }) {
  const mesh = useRef<InstancedMesh>(null);
  const light = useRef<DirectionalLight>(null);
  const time = useRef(animate ? 0 : STATIC_PHASE * LOOP_SECONDS);
  const scratch = useMemo(
    () => ({ object: new Object3D(), roll: new Quaternion() }),
    [],
  );

  useLayoutEffect(() => {
    const field = mesh.current;
    if (!field) return;
    const color = new Color();
    for (let i = 0; i < CUBES.length; i++) {
      field.setColorAt(i, color.set(CUBES[i].color));
    }
    if (field.instanceColor) field.instanceColor.needsUpdate = true;
  }, []);

  useFrame(({ camera }, delta) => {
    if (animate) {
      time.current = (time.current + Math.min(delta, MAX_DELTA)) % LOOP_SECONDS;
    }
    const phase = time.current / LOOP_SECONDS;
    const zoom = 2 ** -phase;

    // Camera dolly toward the origin, plus off-axis lens shift.
    const cam = camera as PerspectiveCamera;
    cam.position.set(
      CAMERA_POSITION[0] * zoom,
      CAMERA_POSITION[1] * zoom,
      CAMERA_POSITION[2] * zoom,
    );
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] = LENS_SHIFT_X;
    cam.projectionMatrix.elements[9] = LENS_SHIFT_Y;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

    // Shadow frustum follows the zoom so shadows stay sharp at every scale.
    const sun = light.current;
    if (sun) {
      sun.position.set(-8 * zoom, 16 * zoom, 8 * zoom);
      const sc = sun.shadow.camera;
      sc.left = -SHADOW_EXTENT * zoom;
      sc.right = SHADOW_EXTENT * zoom;
      sc.top = SHADOW_EXTENT * zoom;
      sc.bottom = -SHADOW_EXTENT * zoom;
      sc.near = 0.5 * zoom;
      sc.far = 150 * zoom;
      sc.updateProjectionMatrix();
    }

    const field = mesh.current;
    if (!field) return;
    const { object, roll } = scratch;

    for (let i = 0; i < CUBES.length; i++) {
      const cube = CUBES[i];
      const u = phase + cube.level;

      // Grow in from nothing at the small end, shrink away at the big end.
      const window =
        MathUtils.smoothstep(u, LEVEL_MIN, LEVEL_MIN + 1.5) *
        (1 - MathUtils.smoothstep(u, 1, 3));
      const full = cube.size;
      const size = Math.max(full * window, 1e-5);

      // Each quarter-turn pivots around the cube's bottom edge.
      const progress = MathUtils.clamp((u - cube.start) / ROLL_PHASE_SPAN, 0, 1);
      const eased = progress * progress * (3 - 2 * progress);
      const travel = cube.turns * eased;
      const step = Math.min(Math.floor(travel), cube.turns - 1);
      const angle = (travel - step) * Math.PI * 0.5;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const startOffset = (cube.turns - step) * full;
      const centerAlong =
        -startOffset + full * (0.5 - 0.5 * cos + 0.5 * sin);
      const contactHeight = size * 0.5 * (cos + sin);

      object.position.set(
        cube.x + ROLL_DIRECTION.x * centerAlong,
        contactHeight,
        cube.z + ROLL_DIRECTION.z * centerAlong,
      );
      roll.setFromAxisAngle(AXIS_Z, -angle);
      object.quaternion.copy(ROLL_ORIENTATION).multiply(roll);
      object.scale.setScalar(size);
      object.updateMatrix();
      field.setMatrixAt(i, object.matrix);
    }

    field.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <directionalLight
        ref={light}
        position={[-8, 16, 8]}
        intensity={2.3}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
      />
      <GridFloor />
      {/* Catches shadows on top of the grid without hiding it. */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[800, 800]} />
        <shadowMaterial transparent opacity={0.2} />
      </mesh>
      {/* frustumCulled off: instance matrices change every frame, so the
          bounding sphere from the initial identity matrices is wrong. */}
      <instancedMesh
        ref={mesh}
        args={[undefined, undefined, CUBES.length]}
        castShadow
        frustumCulled={false}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={1} metalness={0} />
      </instancedMesh>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(REDUCED_QUERY);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );
}

/** Falls back to the flat background if WebGL is unavailable or the scene throws. */
class SceneBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("[InfiniteRollingCubes] render failed", error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/* -------------------------------------------------------------------------- */
/*  Component                                                                 */
/* -------------------------------------------------------------------------- */

type InfiniteRollingCubesProps = {
  className?: string;
  style?: CSSProperties;
};

export default function InfiniteRollingCubes({
  className,
  style,
}: InfiniteRollingCubesProps) {
  const wrapper = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const reducedMotion = usePrefersReducedMotion();

  // Stop rendering entirely while offscreen.
  useEffect(() => {
    const el = wrapper.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(entry.isIntersecting),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const animate = visible && !reducedMotion;

  return (
    <div
      ref={wrapper}
      className={className}
      aria-hidden="true"
      style={{
        width: "100%",
        height: "100%",
        minHeight: 500,
        background: BACKGROUND,
        ...style,
      }}
    >
      <SceneBoundary>
        <Canvas
          shadows
          dpr={[1, 1.75]}
          frameloop={reducedMotion ? "demand" : visible ? "always" : "never"}
          camera={{ fov: 50, near: 0.1, far: 1500, position: CAMERA_POSITION }}
          gl={{ antialias: true, powerPreference: "high-performance" }}
        >
          <color attach="background" args={[BACKGROUND]} />
          <ambientLight intensity={2.1} />
          <CubeField animate={animate} />
        </Canvas>
      </SceneBoundary>
    </div>
  );
}
