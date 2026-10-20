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

const LOOP_SECONDS = 6.5;
const STATIC_PHASE = 0.3; // frame shown when reduced motion is on
const MAX_DELTA = 0.1; // clamp so tab/scroll resumes don't jump the animation

const BACKGROUND = "#eeeeee";
const GRID_LINE = "#bdbdbd";
const RED = "#a81008";
const LIGHT = "#bdbdbd";
const DARK = "#555555";

const LEVEL_MIN = -9;
const LEVEL_MAX = 2;
// Scattered paths, checked against one another across the visible zoom levels.
// Each tuple is [distance along motion, distance across, size, roll offset].
const CUBE_LAYOUT: ReadonlyArray<readonly [number, number, number, number]> = [
  [-26.418, 0.930, 1.041, -0.114],
  [-12.118, -8.283, 0.721, -0.067],
  [-12.042, 6.884, 0.894, 0.249],
  [-26.852, -7.135, 1.019, 0.130],
  [-24.808, 8.978, 0.931, 0.108],
  [-15.388, -0.833, 0.568, 0.042],
  [-19.531, -5.739, 0.704, 0.014],
  [-19.299, 5.279, 0.535, -0.156],
  [-23.787, -2.850, 0.562, -0.065],
  [-20.878, 0.735, 0.815, 0.139],
  [-17.475, 8.685, 0.966, 0.030],
  [-25.062, 5.137, 0.684, 0.205],
  [-14.929, 3.727, 0.702, -0.006],
  [-16.925, -8.935, 0.497, -0.005],
  [-18.844, -2.733, 0.535, -0.085],
  [-21.959, -8.231, 0.859, 0.169],
  [-21.940, 3.284, 1.016, -0.023],
  [-26.912, -4.169, 0.530, -0.153],
  [-24.006, -5.231, 0.958, 0.151],
  [-16.123, 5.996, 1.118, 0.030],
  [-17.611, 1.118, 0.490, -0.019],
  [-20.739, 8.550, 0.737, -0.234],
  [-16.709, -6.514, 0.510, -0.028],
  [-13.739, 8.957, 0.500, 0.105],
  [-21.417, -4.090, 0.924, -0.054],
  [-23.113, -0.770, 0.637, -0.150],
  [-24.673, 3.223, 0.434, -0.041],
  [-12.220, -6.376, 0.537, 0.235],
  [-17.619, 3.772, 0.408, 0.105],
  [-24.191, -7.539, 1.137, 0.194],
  [-13.906, 7.317, 0.649, -0.152],
  [-14.489, -7.294, 0.998, 0.097],
  [-13.753, 5.534, 0.748, -0.152],
  [-12.431, 1.158, 0.382, 0.155],
];

// Camera sits on the small end of the field and looks toward the big end.
const CAMERA_POSITION: [number, number, number] = [6, 11, 9];
// Off-axis lens shift: puts the zoom centre (tiny cubes) at the lower right.
const LENS_SHIFT_X = -0.35;
const LENS_SHIFT_Y = 0.3;

const SHADOW_EXTENT = 35; // half-width of the shadow frustum at zoom = 1
const CAMERA_RADIUS = Math.hypot(...CAMERA_POSITION);
const SQUARE_FOV = 40;

export const ROLLING_CUBES_DEFAULTS = {
  cameraAzimuth: 26,
  cameraElevation: 20,
  cubeSpeed: 2.5,
  smallCubeBoost: 3,
} as const;

/* -------------------------------------------------------------------------- */
/*  Cube data (deterministic -> identical on server and client)               */
/* -------------------------------------------------------------------------- */
/*
 * The field is self-similar: every "level" is the same arrangement at 2x the
 * size, stretching away from the camera. The camera zooms by exactly 4x per
 * loop and every animated value depends on u = 2 * phase + level, so the frame
 * at phase 1 equals the frame at phase 0 and the loop is seamless.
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
  relativeSize: number;
  phaseOffset: number;
  color: string;
};

const CUBES: Cube[] = Array.from(
  { length: LEVEL_MAX - LEVEL_MIN + 1 },
  (_, i) => i + LEVEL_MIN,
).flatMap((level) => {
  const scale = 2 ** level;
  return CUBE_LAYOUT.map(
    ([along, across, relativeSize, phaseOffset], index): Cube => {
      const distanceAlong = along * scale;
      const distanceAcross = across * scale;
      const colorRoll = random(index * 17 + 11);

      return {
        level,
        x: ROLL_DIRECTION.x * distanceAlong - ROLL_DIRECTION.z * distanceAcross,
        z: ROLL_DIRECTION.z * distanceAlong + ROLL_DIRECTION.x * distanceAcross,
        size: scale * relativeSize,
        relativeSize,
        phaseOffset,
        color: colorRoll < 0.43 ? RED : colorRoll < 0.9 ? LIGHT : DARK,
      };
    },
  );
});

function octaveRate(level: number, smallCubeBoost: number) {
  return 1 + ((smallCubeBoost - 1) * Math.min(Math.max(-level, 0), 3)) / 3;
}

// Continuous across octave boundaries, so the zoom reset never resets a roll.
function rollDistance(u: number, smallCubeBoost: number) {
  const level = Math.floor(u);
  let distance = 0;
  if (level < 0) {
    for (let i = level; i < 0; i++) distance -= octaveRate(i, smallCubeBoost);
  } else {
    for (let i = 0; i < level; i++) distance += octaveRate(i, smallCubeBoost);
  }
  return distance + (u - level) * octaveRate(level, smallCubeBoost);
}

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

function CubeField({
  animate,
  reducedMotion,
  cameraAzimuth,
  cameraElevation,
  cubeSpeed,
  smallCubeBoost,
}: {
  animate: boolean;
  reducedMotion: boolean;
  cameraAzimuth: number;
  cameraElevation: number;
  cubeSpeed: number;
  smallCubeBoost: number;
}) {
  const mesh = useRef<InstancedMesh>(null);
  const light = useRef<DirectionalLight>(null);
  const time = useRef(0);
  const scratch = useMemo(
    () => ({
      object: new Object3D(),
      roll: new Quaternion(),
    }),
    [],
  );
  const levelData = useRef({
    distances: new Float32Array(LEVEL_MAX - LEVEL_MIN + 1),
    windows: new Float32Array(LEVEL_MAX - LEVEL_MIN + 1),
  });

  useLayoutEffect(() => {
    const field = mesh.current;
    if (!field) return;
    const color = new Color();
    for (let i = 0; i < CUBES.length; i++) {
      field.setColorAt(i, color.set(CUBES[i].color));
    }
    if (field.instanceColor) field.instanceColor.needsUpdate = true;
  }, []);

  useFrame(({ camera, size }, delta) => {
    if (reducedMotion) {
      time.current = STATIC_PHASE * LOOP_SECONDS;
    } else if (animate) {
      time.current = (time.current + Math.min(delta, MAX_DELTA)) % LOOP_SECONDS;
    }
    const phase = time.current / LOOP_SECONDS;
    const zoom = 2 ** (-2 * phase);

    // Camera dolly toward the origin, plus off-axis lens shift.
    const cam = camera as PerspectiveCamera;
    // Keep the square reference's horizontal view range on wide and tall screens.
    const aspect = size.width / Math.max(size.height, 1);
    cam.fov = MathUtils.radToDeg(
      2 * Math.atan(Math.tan(MathUtils.degToRad(SQUARE_FOV) / 2) / aspect),
    );
    const azimuth = MathUtils.degToRad(cameraAzimuth);
    const elevation = MathUtils.degToRad(cameraElevation);
    const horizontal = CAMERA_RADIUS * Math.cos(elevation) * zoom;
    cam.position.set(
      horizontal * Math.sin(azimuth),
      CAMERA_RADIUS * Math.sin(elevation) * zoom,
      horizontal * Math.cos(azimuth),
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
    const { distances, windows } = levelData.current;

    for (let level = LEVEL_MIN; level <= LEVEL_MAX; level++) {
      const index = level - LEVEL_MIN;
      const u = 2 * phase + level;
      distances[index] = cubeSpeed * rollDistance(u, smallCubeBoost);
      windows[index] =
        MathUtils.smoothstep(u, LEVEL_MIN + 2, LEVEL_MIN + 3.5) *
        (1 - MathUtils.smoothstep(u, 1, 3));
    }

    for (let i = 0; i < CUBES.length; i++) {
      const cube = CUBES[i];
      const levelIndex = cube.level - LEVEL_MIN;
      const full = cube.size;
      const size = Math.max(full * windows[levelIndex], 1e-5);

      // Equal ground speed per octave makes small cubes turn faster.
      const travel =
        (distances[levelIndex] + cube.phaseOffset) / cube.relativeSize;
      const step = Math.floor(travel);
      const turn = travel - step;
      const angle = turn * Math.PI * 0.5;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const centerAlong =
        full * (step + 0.5 - 0.5 * cos + 0.5 * sin);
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

function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia(REDUCED_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function getReducedMotion() {
  return window.matchMedia(REDUCED_QUERY).matches;
}

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotion,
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
  cameraAzimuth?: number;
  cameraElevation?: number;
  cubeSpeed?: number;
  smallCubeBoost?: number;
};

export default function InfiniteRollingCubes({
  className,
  style,
  cameraAzimuth = ROLLING_CUBES_DEFAULTS.cameraAzimuth,
  cameraElevation = ROLLING_CUBES_DEFAULTS.cameraElevation,
  cubeSpeed = ROLLING_CUBES_DEFAULTS.cubeSpeed,
  smallCubeBoost = ROLLING_CUBES_DEFAULTS.smallCubeBoost,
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
          camera={{ fov: SQUARE_FOV, near: 0.1, far: 1500, position: CAMERA_POSITION }}
          gl={{ antialias: true, powerPreference: "high-performance" }}
        >
          <color attach="background" args={[BACKGROUND]} />
          <ambientLight intensity={2.1} />
          <CubeField
            animate={animate}
            reducedMotion={reducedMotion}
            cameraAzimuth={cameraAzimuth}
            cameraElevation={cameraElevation}
            cubeSpeed={cubeSpeed}
            smallCubeBoost={smallCubeBoost}
          />
        </Canvas>
      </SceneBoundary>
    </div>
  );
}
