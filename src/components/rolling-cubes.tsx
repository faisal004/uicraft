"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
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
  NeutralToneMapping,
  Object3D,
  type PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  type ShaderMaterial,
  Vector3,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const LOOP_SECONDS = 11;
const STATIC_PHASE = 0.3;
const MAX_DELTA = 0.1;

const FLOOR = "#ee4422";
const FLOOR_EDGE = "#b3240f";
const FLOOR_LINE = "#ff7350";
const SHADOW = "#4a0703";
const PALETTE = ["#fff1dd", "#e8290c", "#17100f"];

const LEVEL_MIN = -7;
const LEVEL_MAX = 4;
const LEVELS = LEVEL_MAX - LEVEL_MIN + 1;
const INNER_RING = 3;
const SPACING = 4;
const REST = 0.16;
const CAMERA_RADIUS = 17;
const FOV = 36;
const SHADOW_EXTENT = 30;

export const ROLLING_CUBES_DEFAULTS = {
  cameraAzimuth: 24,
  cameraElevation: 40,
  cubeSpeed: 5,
} as const;

type Track = { radius: number; perSide: number; size: number; direction: 1 | -1 };
type Cube = { track: Track; slot: number; delay: number; color: string };

const TRACKS: Track[] = Array.from({ length: INNER_RING }, (_, i) => {
  const ring = INNER_RING + i;
  const perSide = 2 * ring + 2;
  return {
    radius: ring + 0.5,
    perSide,
    size: (2 * ring + 1) / perSide,
    direction: i % 2 ? -1 : 1,
  };
});

const CUBES: Cube[] = TRACKS.flatMap((track, ring) => {
  const count = track.perSide;
  return Array.from({ length: count }, (_, i) => ({
    track,
    slot: i * SPACING,
    delay: 0.14 * (1 + Math.sin((i / count) * Math.PI * 4)),
    color: PALETTE[ring],
  }));
});

const COUNT = CUBES.length * LEVELS;

type Pose = { x: number; y: number; z: number; angle: number; heading: number };

function poseCube({ track, slot, delay }: Cube, travel: number, pose: Pose) {
  const { radius, perSide, size, direction } = track;
  const total = perSide * 4;
  const progress = travel + ringOffset(track) - delay;
  const step = Math.floor(progress);
  const push = Math.max(0, (progress - step - REST) / (1 - REST));
  const angle = push ** 2.3 * Math.PI * 0.5;
  const at = (((slot * direction + step) % total) + total) % total;
  const side = Math.floor(at / perSide);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const along = -radius + size * ((at % perSide) + 0.5 - 0.5 * cos + 0.5 * sin);
  const turn = side * Math.PI * 0.5;
  const c = Math.round(Math.cos(turn));
  const s = Math.round(Math.sin(turn));

  pose.x = c * along + s * radius;
  pose.z = (s * along - c * radius) * direction;
  pose.y = size * 0.5 * (cos + sin);
  pose.angle = -angle;
  pose.heading = -turn * direction;
}

function ringOffset(track: Track) {
  return (track.radius * 0.37) % 1;
}

const FLOOR_VERTEX = `
  varying vec2 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FLOOR_FRAGMENT = `
  uniform vec3 uFloor;
  uniform vec3 uEdge;
  uniform vec3 uLine;
  uniform float uZoom;
  varying vec2 vWorld;

  void main() {
    vec2 a = abs(vWorld);
    float reach = max(max(a.x, a.y), 1e-6);
    float cell = exp2(floor(log2(reach / ${INNER_RING.toFixed(1)})));
    vec2 pixel = max(fwidth(vWorld), vec2(1e-7));
    vec2 edge = abs(fract(vWorld / cell - 0.5) - 0.5) * cell;
    vec2 width = max(pixel, vec2(cell * 0.012));
    vec2 line = (1.0 - smoothstep(width * 0.5, width * 0.5 + pixel, edge)) * min(vec2(1.0), pixel / width + 0.6);
    float visible = smoothstep(5.0, 22.0, cell / max(pixel.x, pixel.y));
    float away = length(vWorld) / uZoom;
    vec3 color = mix(uFloor, uEdge, smoothstep(4.0, 26.0, away));
    color = mix(color, uLine, max(line.x, line.y) * visible * 0.42);
    gl_FragColor = vec4(color, 1.0);
  }
`;

const CONTACT_VERTEX = `
  varying vec2 vUv;
  varying float vStrength;
  void main() {
    vUv = uv * 2.0 - 1.0;
    vStrength = length(instanceMatrix[0].xyz) / max(length(instanceMatrix[2].xyz), 1e-7);
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const CONTACT_FRAGMENT = `
  uniform vec3 uColor;
  varying vec2 vUv;
  varying float vStrength;
  void main() {
    vec2 q = abs(vUv) - 0.5;
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    float shade = 1.0 - smoothstep(-0.12, 0.46, d);
    gl_FragColor = vec4(uColor, shade * shade * 0.75 * vStrength);
  }
`;

function hexToVec3(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return new Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function StudioLight() {
  const get = useThree((state) => state.get);

  useEffect(() => {
    const { gl, scene, invalidate } = get();
    const generator = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const target = generator.fromScene(room, 0.04);
    scene.environment = target.texture;
    scene.environmentIntensity = 0.38;
    invalidate();
    return () => {
      scene.environment = null;
      target.dispose();
      room.dispose();
      generator.dispose();
    };
  }, [get]);

  return null;
}

type SceneProps = {
  animate: boolean;
  reducedMotion: boolean;
  cameraAzimuth: number;
  cameraElevation: number;
  cubeSpeed: number;
};

function CubeField({ animate, reducedMotion, cameraAzimuth, cameraElevation, cubeSpeed }: SceneProps) {
  const cubes = useRef<InstancedMesh>(null);
  const contacts = useRef<InstancedMesh>(null);
  const light = useRef<DirectionalLight>(null);
  const floor = useRef<ShaderMaterial>(null);
  const time = useRef(0);
  const lean = useRef({ x: 0, y: 0 });
  const invalidate = useThree((state) => state.invalidate);
  const geometry = useMemo(() => new RoundedBoxGeometry(1, 1, 1, 3, 0.055), []);
  const floorUniforms = useMemo(
    () => ({
      uFloor: { value: hexToVec3(FLOOR) },
      uEdge: { value: hexToVec3(FLOOR_EDGE) },
      uLine: { value: hexToVec3(FLOOR_LINE) },
      uZoom: { value: 1 },
    }),
    [],
  );
  const contactUniforms = useMemo(() => ({ uColor: { value: hexToVec3(SHADOW) } }), []);
  const scratch = useRef<{ object: Object3D; pose: Pose }>(null);

  const contactGeometry = useMemo(() => new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), []);

  useEffect(
    () => () => {
      geometry.dispose();
      contactGeometry.dispose();
    },
    [geometry, contactGeometry],
  );

  useEffect(() => {
    invalidate();
  }, [invalidate, reducedMotion, cameraAzimuth, cameraElevation, cubeSpeed]);

  useLayoutEffect(() => {
    const field = cubes.current;
    if (!field) return;
    const color = new Color();
    for (let i = 0; i < COUNT; i++) {
      field.setColorAt(i, color.set(CUBES[i % CUBES.length].color));
    }
    if (field.instanceColor) field.instanceColor.needsUpdate = true;
  }, []);

  useFrame(({ camera, pointer, scene }, delta) => {
    if (reducedMotion) {
      time.current = STATIC_PHASE * LOOP_SECONDS;
    } else if (animate) {
      time.current = (time.current + Math.min(delta, MAX_DELTA)) % LOOP_SECONDS;
      lean.current.x = MathUtils.damp(lean.current.x, pointer.x, 3, delta);
      lean.current.y = MathUtils.damp(lean.current.y, pointer.y, 3, delta);
    }
    const phase = time.current / LOOP_SECONDS;
    const zoom = 2 ** (-2 * phase);
    const spin = phase * Math.PI * 0.5;

    const cam = camera as PerspectiveCamera;
    const azimuth = MathUtils.degToRad(cameraAzimuth + lean.current.x * 7) + spin;
    const elevation = MathUtils.degToRad(cameraElevation - lean.current.y * 4);
    const ground = CAMERA_RADIUS * Math.cos(elevation) * zoom;
    cam.position.set(
      ground * Math.sin(azimuth),
      CAMERA_RADIUS * Math.sin(elevation) * zoom,
      ground * Math.cos(azimuth),
    );
    cam.near = zoom;
    cam.far = 200 * zoom;
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();

    scene.environmentRotation.y = spin;
    if (floor.current) floor.current.uniforms.uZoom.value = zoom;

    const sun = light.current;
    if (sun) {
      const sunAngle = spin - 1.05;
      sun.position.set(26 * Math.sin(sunAngle) * zoom, 24 * zoom, 26 * Math.cos(sunAngle) * zoom);
      sun.shadow.normalBias = 0.03 * zoom;
      const frustum = sun.shadow.camera;
      frustum.left = frustum.bottom = -SHADOW_EXTENT * zoom;
      frustum.right = frustum.top = SHADOW_EXTENT * zoom;
      frustum.near = 0.5 * zoom;
      frustum.far = 100 * zoom;
      frustum.updateProjectionMatrix();
    }

    const field = cubes.current;
    const blobs = contacts.current;
    if (!field || !blobs) return;
    scratch.current ??= {
      object: new Object3D(),
      pose: { x: 0, y: 0, z: 0, angle: 0, heading: 0 },
    };
    const { object, pose } = scratch.current;

    for (let i = 0; i < COUNT; i++) {
      const cube = CUBES[i % CUBES.length];
      const level = Math.floor(i / CUBES.length) + LEVEL_MIN;
      const u = 2 * phase + level;
      const scale = 2 ** level;
      const grow = Math.max(MathUtils.smoothstep(u, -6.5, -5), 1e-4);
      const quarter = -Math.floor(level / 2) * Math.PI * 0.5;
      const c = Math.round(Math.cos(quarter));
      const s = Math.round(Math.sin(quarter));
      poseCube(cube, cubeSpeed * u, pose);

      const x = (c * pose.x + s * pose.z) * scale;
      const z = (c * pose.z - s * pose.x) * scale;
      const size = cube.track.size * scale * grow;

      object.position.set(x, pose.y * scale * grow, z);
      object.rotation.set(0, pose.heading + quarter, pose.angle, "YXZ");
      object.scale.setScalar(size);
      object.updateMatrix();
      field.setMatrixAt(i, object.matrix);

      const lift = Math.sin(-pose.angle * 2);
      object.position.y = 0;
      object.rotation.z = 0;
      object.scale.set(size * 2 * (1 - lift * 0.55), 1, size * 2);
      object.updateMatrix();
      blobs.setMatrixAt(i, object.matrix);
    }

    field.instanceMatrix.needsUpdate = true;
    blobs.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <directionalLight
        ref={light}
        color="#fff1e0"
        intensity={3.1}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0003}
        shadow-radius={3}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={-3}>
        <planeGeometry args={[600, 600]} />
        <shaderMaterial
          ref={floor}
          uniforms={floorUniforms}
          vertexShader={FLOOR_VERTEX}
          fragmentShader={FLOOR_FRAGMENT}
          depthTest={false}
          depthWrite={false}
        />
      </mesh>
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} renderOrder={-2}>
        <planeGeometry args={[600, 600]} />
        <shadowMaterial transparent color={SHADOW} opacity={0.62} depthWrite={false} />
      </mesh>
      <instancedMesh
        ref={contacts}
        args={[contactGeometry, undefined, COUNT]}
        frustumCulled={false}
        renderOrder={-1}
      >
        <shaderMaterial
          uniforms={contactUniforms}
          vertexShader={CONTACT_VERTEX}
          fragmentShader={CONTACT_FRAGMENT}
          transparent
          depthWrite={false}
        />
      </instancedMesh>
      <instancedMesh
        ref={cubes}
        args={[geometry, undefined, COUNT]}
        castShadow
        receiveShadow
        frustumCulled={false}
      >
        <meshPhysicalMaterial roughness={0.42} clearcoat={0.55} clearcoatRoughness={0.28} />
      </instancedMesh>
    </>
  );
}

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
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

type InfiniteRollingCubesProps = {
  className?: string;
  style?: CSSProperties;
  cameraAzimuth?: number;
  cameraElevation?: number;
  cubeSpeed?: number;
};

export default function InfiniteRollingCubes({
  className,
  style,
  cameraAzimuth = ROLLING_CUBES_DEFAULTS.cameraAzimuth,
  cameraElevation = ROLLING_CUBES_DEFAULTS.cameraElevation,
  cubeSpeed = ROLLING_CUBES_DEFAULTS.cubeSpeed,
}: InfiniteRollingCubesProps) {
  const wrapper = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const el = wrapper.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={wrapper}
      className={className}
      aria-hidden="true"
      style={{ width: "100%", height: "100%", minHeight: 500, background: FLOOR, ...style }}
    >
      <SceneBoundary>
        <Canvas
          shadows="percentage"
          dpr={[1, 1.75]}
          frameloop={reducedMotion ? "demand" : visible ? "always" : "never"}
          camera={{ fov: FOV, position: [0, 11, 13] }}
          gl={{ antialias: true, powerPreference: "high-performance", toneMapping: NeutralToneMapping }}
        >
          <color attach="background" args={[FLOOR]} />
          <StudioLight />
          <CubeField
            animate={visible && !reducedMotion}
            reducedMotion={reducedMotion}
            cameraAzimuth={cameraAzimuth}
            cameraElevation={cameraElevation}
            cubeSpeed={cubeSpeed}
          />
        </Canvas>
      </SceneBoundary>
    </div>
  );
}
