"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const STEP = 0.1;

export type DigitZoomSettings = {
  playing: boolean;
  progress: number;
  loopSeconds: number;
  loopLevels: number;
  spiralTurns: number;
  spinQuarterTurns: number;
  digits: number;
  digitOffset: number;
  twist: number;
  arms: number;
  spiralMode: "linear" | "log";
  flicker: number;
  flickerSteps: number;
  side: number;
  tileGap: number;
  segmentThickness: number;
  glyphWidth: number;
  skew: number;
  background: string;
  lit: string;
  lit2: string;
  gradient: number;
  brightness: number;
  dim: string;
  dimStrength: number;
  centerFade: number;
  fov: number;
  distance: number;
  tiltX: number;
  tiltY: number;
  roll: number;
  sway: number;
  dofEnabled: boolean;
  focusOffset: number;
  focalLength: number;
  bokeh: number;
  bloomEnabled: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
};

export const DIGIT_ZOOM_DEFAULTS: DigitZoomSettings = {
  playing: true,
  progress: 0,
  loopSeconds: 6,
  loopLevels: 2,
  spiralTurns: 1,
  spinQuarterTurns: 0,
  digits: 4,
  digitOffset: 0,
  twist: 5,
  arms: 1,
  spiralMode: "linear",
  flicker: 0,
  flickerSteps: 24,
  side: 7,
  tileGap: 0.08,
  segmentThickness: 12,
  glyphWidth: 54,
  skew: 0,
  background: "#000000",
  lit: "#ff2a12",
  lit2: "#ffb020",
  gradient: 0,
  brightness: 1,
  dim: "#3a1010",
  dimStrength: 1,
  centerFade: 0,
  fov: 40,
  distance: 3,
  tiltX: 0.07,
  tiltY: -0.04,
  roll: 0,
  sway: 0,
  dofEnabled: true,
  focusOffset: 0,
  focalLength: 0.9,
  bokeh: 1.6,
  bloomEnabled: false,
  bloomStrength: 0.6,
  bloomRadius: 0.4,
  bloomThreshold: 0.1,
};

export const DIGIT_ZOOM_PRESETS: Record<string, Partial<DigitZoomSettings>> = {
  Stream: {},
  "Glowing LED": {
    bloomEnabled: true,
    bloomStrength: 1.1,
    bloomRadius: 0.5,
    bloomThreshold: 0,
    dimStrength: 0.6,
    lit: "#ff3018",
  },
  "Log spiral": { spiralMode: "log", twist: 2.2, arms: 2, digits: 6, loopLevels: 3, spiralTurns: 1 },
  "Matrix": {
    lit: "#38ff7a",
    lit2: "#d8ffe4",
    gradient: 0.6,
    dim: "#0b2a14",
    digits: 10,
    twist: 9,
    flicker: 0.08,
    bloomEnabled: true,
    bloomStrength: 0.8,
  },
  "Amber clock": {
    lit: "#ffae1a",
    lit2: "#ff5a00",
    gradient: 1,
    dim: "#2a1a05",
    skew: 0.18,
    segmentThickness: 10,
    side: 9,
    arms: 3,
    twist: 3,
  },
  "Ice tunnel": {
    background: "#02040a",
    lit: "#9fd8ff",
    lit2: "#4a5bff",
    gradient: 1,
    dim: "#0d1730",
    spinQuarterTurns: 1,
    tiltX: 0,
    tiltY: 0,
    sway: 0.08,
    centerFade: 0.05,
    bloomEnabled: true,
    bloomStrength: 0.7,
  },
};

const SEGMENTS_FOR_DIGIT = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];
const CELL = 128;

function drawDigitAtlas(canvas: HTMLCanvasElement, thickness: number, glyphWidth: number, skew: number) {
  canvas.width = CELL * 10;
  canvas.height = CELL;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const w = glyphWidth;
  const h = 96;
  const t = thickness;
  const gap = Math.max(1.5, t * 0.2);

  const bar = (x0: number, y0: number, x1: number, y1: number) => {
    const half = t / 2;
    ctx.beginPath();
    if (y0 === y1) {
      const a = x0 + gap;
      const b = x1 - gap;
      ctx.moveTo(a, y0);
      ctx.lineTo(a + half, y0 - half);
      ctx.lineTo(b - half, y0 - half);
      ctx.lineTo(b, y0);
      ctx.lineTo(b - half, y0 + half);
      ctx.lineTo(a + half, y0 + half);
    } else {
      const a = y0 + gap;
      const b = y1 - gap;
      ctx.moveTo(x0, a);
      ctx.lineTo(x0 + half, a + half);
      ctx.lineTo(x0 + half, b - half);
      ctx.lineTo(x0, b);
      ctx.lineTo(x0 - half, b - half);
      ctx.lineTo(x0 - half, a + half);
    }
    ctx.closePath();
    ctx.fill();
  };

  for (let digit = 0; digit < 10; digit++) {
    ctx.setTransform(1, 0, -skew, 1, digit * CELL + CELL / 2, CELL / 2);
    const left = -w / 2;
    const top = -h / 2;
    const right = w / 2;
    const middle = 0;
    const bottom = h / 2;
    const segments: Record<string, [number, number, number, number]> = {
      a: [left, top, right, top],
      b: [right, top, right, middle],
      c: [right, middle, right, bottom],
      d: [left, bottom, right, bottom],
      e: [left, middle, left, bottom],
      f: [left, top, left, middle],
      g: [left, middle, right, middle],
    };
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = "#00ff00";
    for (const s of "abcdefg") bar(...segments[s]);
    ctx.fillStyle = "#ff0000";
    for (const s of SEGMENTS_FOR_DIGIT[digit]) bar(...segments[s]);
  }
}

function ringPositions(side: number) {
  const positions: [number, number][] = [];
  const half = ((side - 1) / 2) * STEP;
  for (let i = 0; i < side; i++) {
    const p = -half + i * STEP;
    positions.push([p, -half]);
    positions.push([p, half]);
    if (i > 0 && i < side - 1) {
      positions.push([-half, p]);
      positions.push([half, p]);
    }
  }
  return positions;
}

const ringRatio = (side: number) => side / (side - 2);

export function DigitZoom({
  className,
  settings = DIGIT_ZOOM_DEFAULTS,
}: {
  className?: string;
  settings?: DigitZoomSettings;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const THREE = await import("three/webgpu");
      const tsl = await import("three/tsl");
      const { Fn, attribute, uniform, uv, vec2, vec3, vec4, float, floor, min, max, length, atan, cos, sin, pow, log } =
        tsl;
      const { texture, pass, mix, step, fract, dot, mod, smoothstep } = tsl;
      const { dof } = await import("three/addons/tsl/display/DepthOfFieldNode.js");
      const { bloom } = await import("three/addons/tsl/display/BloomNode.js");
      if (disposed) return;

      const renderer = new THREE.WebGPURenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      await renderer.init();
      if (disposed) {
        renderer.dispose();
        return;
      }
      renderer.domElement.style.display = "block";
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color();
      const camera = new THREE.PerspectiveCamera(40, 1, 0.005, 80);

      const atlasCanvas = document.createElement("canvas");
      const atlas = new THREE.CanvasTexture(atlasCanvas);
      atlas.colorSpace = THREE.NoColorSpace;
      atlas.anisotropy = 8;
      let atlasKey = "";

      const buildGeometry = (side: number, tileGap: number) => {
        const ratio = ringRatio(side);
        const inner = Math.ceil(Math.log(250) / Math.log(ratio));
        const outer = Math.ceil(Math.log(40) / Math.log(ratio));
        const tileSize = STEP * (1 - tileGap);
        const ring = ringPositions(side);
        const tileCount = ring.length * (inner + outer + 1);
        const position = new Float32Array(tileCount * 12);
        const uvs = new Float32Array(tileCount * 8);
        const coord = new Float32Array(tileCount * 12);
        const index = new Uint32Array(tileCount * 6);
        const corners = [
          [-0.5, -0.5, 0, 0],
          [0.5, -0.5, 1, 0],
          [0.5, 0.5, 1, 1],
          [-0.5, 0.5, 0, 1],
        ];
        let tile = 0;
        for (let level = -inner; level <= outer; level++) {
          const scale = ratio ** level;
          for (const [x, y] of ring) {
            for (let c = 0; c < 4; c++) {
              const v = tile * 4 + c;
              const [cx, cy, u, w] = corners[c];
              position.set([(x + cx * tileSize) * scale, (y + cy * tileSize) * scale, 0], v * 3);
              uvs.set([u, w], v * 2);
              coord.set([x, y, level], v * 3);
            }
            const b = tile * 4;
            index.set([b, b + 1, b + 2, b, b + 2, b + 3], tile * 6);
            tile++;
          }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
        geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
        geometry.setAttribute("aCoord", new THREE.BufferAttribute(coord, 3));
        geometry.setIndex(new THREE.BufferAttribute(index, 1));
        return geometry;
      };
      let geometryKey = "";

      const u = {
        progress: uniform(0),
        ratio: uniform(1.4),
        loopLevels: uniform(2),
        spiralTurns: uniform(1),
        rotation: uniform(0),
        digits: uniform(4),
        digitOffset: uniform(0),
        twist: uniform(5),
        arms: uniform(1),
        logMode: uniform(0),
        flicker: uniform(0),
        flickerSteps: uniform(24),
        lit: uniform(new THREE.Color()),
        lit2: uniform(new THREE.Color()),
        gradient: uniform(0),
        brightness: uniform(1),
        dim: uniform(new THREE.Color()),
        dimStrength: uniform(1),
        centerFade: uniform(0),
      };

      const material = new THREE.MeshBasicNodeMaterial();
      material.colorNode = Fn(() => {
        const c = attribute("aCoord", "vec3");
        const zoomLevel = c.z.add(u.progress.mul(u.loopLevels));
        const dist = length(c.xy).mul(pow(u.ratio, zoomLevel));
        const angle = atan(c.y, c.x).add(u.rotation).mul(u.arms);
        const radial = mix(dist, log(max(dist, 1e-4)), u.logMode);
        const wave = cos(angle.add(radial.mul(u.twist)).sub(u.progress.mul(u.spiralTurns).mul(Math.PI * 2)))
          .mul(0.5)
          .add(0.5);
        const spiralDigit = min(floor(wave.mul(u.digits)), u.digits.sub(1));

        const frame = floor(u.progress.mul(u.flickerSteps));
        const rnd = fract(sin(dot(vec3(c.x.mul(13.1).add(c.z.mul(7.7)), c.y.mul(17.3), frame), vec3(12.9898, 78.233, 37.719))).mul(43758.5453));
        const randomDigit = floor(fract(rnd.mul(91.7)).mul(10));
        const flickering = step(rnd, u.flicker);
        const digit = mod(mix(spiralDigit.add(u.digitOffset), randomDigit, flickering), 10);

        const atlasUv = vec2(uv().x.add(digit).mul(0.1), uv().y);
        const mask = texture(atlas, atlasUv);
        const blend = spiralDigit.div(max(u.digits.sub(1), 1)).mul(u.gradient);
        const litColor = mix(u.lit, u.lit2, blend).mul(u.brightness);
        const rgb = litColor.mul(mask.r).add(u.dim.mul(u.dimStrength).mul(max(mask.g.sub(mask.r), 0)));
        const fade = smoothstep(float(0), max(u.centerFade, 1e-4), dist);
        return vec4(rgb.mul(mix(float(1), fade, step(1e-4, u.centerFade))), 1);
      })();

      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
      mesh.frustumCulled = false;
      const group = new THREE.Group();
      group.add(mesh);
      scene.add(group);

      const pipeline = new THREE.RenderPipeline(renderer);
      const scenePass = pass(scene, camera);
      const sceneColor = scenePass.getTextureNode();
      const viewZ = scenePass.getViewZNode();
      const post = {
        focus: uniform(3),
        focalLength: uniform(0.9),
        bokeh: uniform(1.6),
        bloomStrength: uniform(0.6),
        bloomRadius: uniform(0.4),
        bloomThreshold: uniform(0.1),
      };
      let effects: { dispose: () => void }[] = [];
      let postKey = "";
      const buildOutput = (useDof: boolean, useBloom: boolean) => {
        for (const effect of effects) effect.dispose();
        effects = [];
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let out: any = sceneColor;
        if (useDof) {
          out = dof(sceneColor, viewZ, post.focus, post.focalLength, post.bokeh);
          effects.push(out);
        }
        if (useBloom) {
          const glow = bloom(out, post.bloomStrength, post.bloomRadius, post.bloomThreshold);
          effects.push(glow);
          out = out.add(glow);
        }
        pipeline.outputNode = out;
        pipeline.needsUpdate = true;
      };

      const resize = () => {
        const { width, height } = host.getBoundingClientRect();
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      };
      resize();
      const observer = new ResizeObserver(resize);
      observer.observe(host);

      let visible = true;
      const visibility = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
      });
      visibility.observe(host);

      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
      let last = performance.now();
      renderer.setAnimationLoop(() => {
        const s = settingsRef.current;
        const now = performance.now();
        if (s.playing && !reduceMotion.matches) s.progress = (s.progress + (now - last) / 1000 / s.loopSeconds) % 1;
        last = now;
        if (!visible) return;
        const t = s.progress;

        const side = Math.round(s.side);
        const nextGeometryKey = `${side}|${s.tileGap}`;
        if (nextGeometryKey !== geometryKey) {
          geometryKey = nextGeometryKey;
          mesh.geometry.dispose();
          mesh.geometry = buildGeometry(side, s.tileGap);
        }
        const nextAtlasKey = `${s.segmentThickness}|${s.glyphWidth}|${s.skew}`;
        if (nextAtlasKey !== atlasKey) {
          atlasKey = nextAtlasKey;
          drawDigitAtlas(atlasCanvas, s.segmentThickness, s.glyphWidth, s.skew);
          atlas.needsUpdate = true;
        }
        const nextPostKey = `${s.dofEnabled}|${s.bloomEnabled}`;
        if (nextPostKey !== postKey) {
          postKey = nextPostKey;
          buildOutput(s.dofEnabled, s.bloomEnabled);
        }

        const ratio = ringRatio(side);
        const loopLevels = Math.round(s.loopLevels);
        const rotation = (Math.round(s.spinQuarterTurns) * t * Math.PI) / 2;
        group.scale.setScalar(ratio ** (loopLevels * t));
        group.rotation.z = rotation;

        const swayAngle = t * Math.PI * 2;
        camera.fov = s.fov;
        camera.updateProjectionMatrix();
        camera.position.set(
          (s.tiltX + Math.cos(swayAngle) * s.sway) * s.distance,
          (s.tiltY + Math.sin(swayAngle) * s.sway) * s.distance,
          s.distance,
        );
        camera.up.set(Math.sin((s.roll * Math.PI) / 180), Math.cos((s.roll * Math.PI) / 180), 0);
        camera.lookAt(0, 0, 0);

        (scene.background as InstanceType<typeof THREE.Color>).set(s.background);
        u.progress.value = t;
        u.ratio.value = ratio;
        u.loopLevels.value = loopLevels;
        u.spiralTurns.value = Math.round(s.spiralTurns);
        u.rotation.value = rotation;
        u.digits.value = Math.round(s.digits);
        u.digitOffset.value = Math.round(s.digitOffset);
        u.twist.value = s.twist;
        u.arms.value = Math.round(s.arms);
        u.logMode.value = s.spiralMode === "log" ? 1 : 0;
        u.flicker.value = s.flicker;
        u.flickerSteps.value = Math.round(s.flickerSteps);
        u.lit.value.set(s.lit);
        u.lit2.value.set(s.lit2);
        u.gradient.value = s.gradient;
        u.brightness.value = s.brightness;
        u.dim.value.set(s.dim);
        u.dimStrength.value = s.dimStrength;
        u.centerFade.value = s.centerFade;

        post.focus.value = camera.position.length() + s.focusOffset;
        post.focalLength.value = s.focalLength;
        post.bokeh.value = s.bokeh;
        post.bloomStrength.value = s.bloomStrength;
        post.bloomRadius.value = s.bloomRadius;
        post.bloomThreshold.value = s.bloomThreshold;

        pipeline.render();
      });

      cleanup = () => {
        renderer.setAnimationLoop(null);
        observer.disconnect();
        visibility.disconnect();
        for (const effect of effects) effect.dispose();
        pipeline.dispose();
        mesh.geometry.dispose();
        material.dispose();
        atlas.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })().catch((error) => console.error("DigitZoom failed to start", error));

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className={className}
      role="img"
      aria-label="Rings of digital numbers zooming forever while a spiral turns through them"
    />
  );
}

export function DigitZoomDemo() {
  const [settings] = useState<DigitZoomSettings>(() => ({ ...DIGIT_ZOOM_DEFAULTS }));

  return (
    <div className="craft-fill not-prose relative min-h-[30rem] w-full overflow-hidden bg-black">
      <DigitZoom className="absolute inset-0" settings={settings} />
      <Link
        data-og-hide
        href="/demo/digit-zoom"
        className="absolute right-4 bottom-4 rounded-full border border-white/20 bg-black/70 px-3.5 py-2 text-[13px] font-medium text-white transition-colors hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        Open playground
      </Link>
    </div>
  );
}
