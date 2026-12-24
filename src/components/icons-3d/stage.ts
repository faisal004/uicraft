import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { createFlatArt, createFlatPainter, type FlatArt } from "./flat";
import { buildBlocks, type Form, inflate, readOutlines } from "./inflate";
import { type Layer, type Pose, REACTION_SECONDS, type Recipe, recipes, chalk, ink } from "./recipes";
import { type IconStyle, isFlat, solidStyles } from "./styles";

const REST = { x: 0.2, y: -0.5 };
const EXPORT_SIZE = 1080;
const FUR = { shells: 18, exportShells: 72, length: 1.1 };

type Part = { group: THREE.Group; pivot: [number, number]; move?: (t: number) => Pose };
type Shape = { geometry: THREE.BufferGeometry; blocks?: THREE.Vector3[] };
type Model = { root: THREE.Group; parts: Part[] };
type Card = {
  element: HTMLElement;
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  recipe: Recipe;
  outlines: ReturnType<typeof readOutlines>;
  models: Partial<Record<IconStyle, Model>>;
  shapes: Partial<Record<Form, Shape[]>>;
  flat?: FlatArt;
  target: { x: number; y: number };
  angle: { x: number; y: number };
  speed: { x: number; y: number };
  reactedAt: number;
  visible: boolean;
  dirty: boolean;
  drag: { id: number; x: number; y: number } | null;
};

function applyPose(group: THREE.Group, [px, py]: [number, number], pose: Pose = {}) {
  group.position.set(px - 12 + (pose.x ?? 0), 12 - py + (pose.y ?? 0), pose.z ?? 0);
  group.rotation.set(pose.rx ?? 0, pose.ry ?? 0, pose.rz ?? 0);
  group.scale.set(pose.sx ?? 1, pose.sy ?? 1, 1);
}

function pivotGroup(pivot: [number, number], ...children: THREE.Object3D[]) {
  const group = new THREE.Group();
  const content = new THREE.Group();
  content.position.set(12 - pivot[0], pivot[1] - 12, 0);
  content.add(...children);
  group.add(content);
  applyPose(group, pivot);
  return group;
}

export function mountStage(container: HTMLElement, initialStyle: IconStyle) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.setClearColor(0, 0);

  const scene = new THREE.Scene();
  const generator = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = generator.fromScene(room, 0.05);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.42;
  room.dispose();
  generator.dispose();

  const key = new THREE.DirectionalLight("#fff6e8", 2.2);
  key.position.set(-16, 26, 30);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 5;
  key.shadow.normalBias = 0.25;
  Object.assign(key.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 90 });
  const rim = new THREE.DirectionalLight("#cfe0ff", 1.1);
  rim.position.set(22, 6, -14);
  scene.add(key, rim);

  const camera = new THREE.PerspectiveCamera(22, 1, 10, 200);
  camera.position.set(0, 0, 94);

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const materials = new Map<string, THREE.Material>();
  const furLayers = new Set<THREE.InstancedMesh>();
  const lastShell = { value: FUR.shells - 1 };
  const geometries = new Set<THREE.BufferGeometry>();
  const block = new RoundedBoxGeometry(0.97, 0.97, 0.97, 2, 0.14);
  geometries.add(block);
  const ramp = new THREE.DataTexture(new Uint8Array([120, 195, 255]), 3, 1, THREE.RedFormat);
  ramp.needsUpdate = true;
  const listeners = new AbortController();
  const paintFlat = createFlatPainter();
  let style = initialStyle;
  let frame = 0;
  let previous = 0;
  let size = 0;
  let buildTimer = 0;
  let disposed = false;

  const createMaterial = ({ color, gloss, draw, on }: Layer): THREE.Material => {
    if (style === "chrome") {
      return new THREE.MeshPhysicalMaterial({ color: new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.12), metalness: 1, roughness: 0.14, envMap: environment.texture, envMapIntensity: 1.5 });
    }
    if (style === "glass" && !draw) {
      const glass = new THREE.MeshPhysicalMaterial({ color: color === chalk ? "#b5d2f2" : color, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, envMap: environment.texture, envMapIntensity: 0.8, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      glass.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `float edge = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 1.8);
          float shine = dot(totalSpecular + clearcoatSpecularDirect + clearcoatSpecularIndirect * 0.3, vec3(0.34));
          diffuseColor.a = clamp(mix(0.3, 0.92, edge) + shine, 0.0, 1.0);
          #include <opaque_fragment>`,
        );
      };
      return glass;
    }
    if (style === "pearl") {
      const pearl = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(color).lerp(new THREE.Color("#ffffff"), color === ink ? 0.05 : 0.22), metalness: 0.35, roughness: 0.26, clearcoat: 0.8, clearcoatRoughness: 0.14, envMap: environment.texture, envMapIntensity: 0.75 });
      pearl.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
          vec3 sheen = 0.5 + 0.5 * cos(6.2832 * (facing * 1.25 + normal.y * 0.3 + vec3(0.02, 0.36, 0.68)));
          outgoingLight = outgoingLight * 0.66 + sheen * (0.16 + 0.26 * (1.0 - facing));
          #include <opaque_fragment>`,
        );
      };
      return pearl;
    }
    if (style === "fuzzy" && !on && !(draw && gloss)) {
      const fur = new THREE.MeshStandardMaterial({ color, roughness: 1 });
      fur.onBeforeCompile = (shader) => {
        shader.uniforms.lastShell = lastShell;
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nuniform float lastShell;\nvarying vec3 vRoot;\nvarying float vShell;")
          .replace(
            "#include <begin_vertex>",
            `vShell = float(gl_InstanceID) / lastShell;
            vRoot = position;
            vec3 transformed = position + normal * vShell * ${FUR.length.toFixed(2)};
            transformed.y -= vShell * vShell * 0.3;
            transformed.x += sin(position.y * 0.9 + position.z) * vShell * vShell * 0.22;`,
          );
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>
            varying vec3 vRoot;
            varying float vShell;
            float strand(vec3 cell) { return fract(sin(dot(cell, vec3(127.1, 311.7, 74.7))) * 43758.5453); }`)
          .replace("#include <color_fragment>", `#include <color_fragment>
            vec3 furPoint = vRoot * 3.6;
            vec3 furCell = floor(furPoint);
            float furHeight = 0.35 + 0.65 * strand(furCell);
            float furWidth = length(fract(furPoint) - 0.5);
            if (vShell > 0.0 && (vShell > furHeight || furWidth > 0.72 * (1.0 - vShell / furHeight) + 0.12)) discard;
            diffuseColor.rgb *= mix(0.5, 1.16, vShell) * (0.9 + 0.2 * strand(furCell + 7.0));`);
      };
      return fur;
    }
    if (style === "toon") return new THREE.MeshToonMaterial({ color, gradientMap: ramp, emissive: color, emissiveIntensity: 0.18 });
    return new THREE.MeshPhysicalMaterial({ color, roughness: gloss ? 0.32 : 0.5, clearcoat: gloss ? 0.7 : 0.15, clearcoatRoughness: gloss ? 0.24 : 0.45 });
  };

  const cached = (id: string, create: () => THREE.Material) => {
    const found = materials.get(id) ?? create();
    materials.set(id, found);
    return found;
  };

  const material = (layer: Layer) => cached(`${style}${layer.color}${layer.gloss}${!!layer.draw}${!!layer.on}`, () => createMaterial(layer));

  const inkOutline = (width: number) =>
    cached(`ink${width}`, () => {
      const outline = new THREE.MeshBasicMaterial({ color: "#17182a", side: THREE.BackSide });
      outline.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `vec3 transformed = position + normal * ${width.toFixed(2)};`);
      };
      outline.customProgramCacheKey = () => `ink${width}`;
      return outline;
    });

  const createMesh = ({ geometry, blocks }: Shape, layer: Layer) => {
    if (style === "fuzzy" && !layer.on && !(layer.draw && layer.gloss)) {
      const fur = new THREE.InstancedMesh(geometry, material(layer), FUR.exportShells);
      const still = new THREE.Matrix4();
      for (let index = 0; index < FUR.exportShells; index++) fur.setMatrixAt(index, still);
      fur.count = FUR.shells;
      furLayers.add(fur);
      return fur;
    }
    if (!blocks) {
      const mesh = new THREE.Mesh(geometry, material(layer));
      if (style === "fuzzy" && layer.on) mesh.position.z = FUR.length * 0.7;
      return mesh;
    }
    const mesh = new THREE.InstancedMesh(geometry, material(layer), blocks.length);
    const matrix = new THREE.Matrix4();
    const scale = layer.draw && !layer.on ? 1.08 : 1;
    blocks.forEach((position, index) => mesh.setMatrixAt(index, matrix.makeScale(scale, scale, scale).setPosition(position)));
    mesh.frustumCulled = false;
    return mesh;
  };

  const cards = [...container.querySelectorAll<HTMLElement>("[data-icon]")].map((element): Card => {
    const canvas = element.querySelector("canvas")!;
    return {
      element,
      canvas,
      context: canvas.getContext("2d")!,
      recipe: recipes[Number(element.dataset.icon)],
      outlines: readOutlines(element.querySelector("svg")!.outerHTML),
      models: {},
      shapes: {},
      target: { ...REST },
      angle: reduced.matches ? { ...REST } : { x: REST.x, y: REST.y - 1.4 },
      speed: { x: 0, y: 0 },
      reactedAt: -Infinity,
      visible: false,
      dirty: true,
      drag: null,
    };
  });

  const build = (card: Card) => {
    const { recipe } = card;
    const seen = new Set<string>();
    const layers = style !== "tubes" ? recipe.layers : recipe.layers.filter(({ from }) => from !== undefined && !seen.has(String(from)) && seen.add(String(from)));
    const { form } = solidStyles.find(({ value }) => value === style)!;
    const shapes = (card.shapes[form] ??=
      form === "blocks"
        ? buildBlocks(card.outlines, layers).map((blocks) => ({ geometry: block, blocks }))
        : inflate(card.outlines, layers, form).map((geometry) => ({ geometry })));
    const parts = shapes.map((shape, index): Part => {
      const layer = layers[index];
      const pivot = layer.pivot ?? [12, 12];
      const mesh = createMesh(shape, layer);
      mesh.castShadow = mesh.receiveShadow = style !== "glass";
      geometries.add(shape.geometry);
      const children: THREE.Object3D[] = [mesh];
      if (style === "toon") children.push(new THREE.Mesh(shape.geometry, inkOutline(layer.draw ? 0.12 : 0.34)));
      return { group: pivotGroup(pivot, ...children), pivot, move: layer.move };
    });
    const pivot = recipe.pivot ?? [12, 12];
    const body = pivotGroup(pivot, ...parts.map(({ group }) => group));
    const root = new THREE.Group();
    root.add(body);
    root.visible = false;
    scene.add(root);
    card.models[style] = { root, parts: [...parts, { group: body, pivot, move: recipe.move }] };
  };

  const renderModel = (model: Model, angle: { x: number; y: number }, elapsed: number) => {
    for (const part of model.parts) applyPose(part.group, part.pivot, elapsed >= 0 ? part.move?.(elapsed) : undefined);
    model.root.rotation.set(angle.x, angle.y, 0);
    model.root.visible = true;
    renderer.render(scene, camera);
    model.root.visible = false;
  };

  const setShells = (count: number) => {
    lastShell.value = count - 1;
    for (const fur of furLayers) fur.count = count;
  };

  const isDark = () => document.documentElement.classList.contains("dark");

  const draw = (card: Card, now: number) => {
    const elapsed = (now - card.reactedAt) / 1000;
    const reacting = elapsed < REACTION_SECONDS;
    if (isFlat(style)) {
      const { context, recipe } = card;
      card.flat ??= createFlatArt(card.outlines, recipe);
      if (card.canvas.width !== size) card.canvas.width = card.canvas.height = size;
      context.clearRect(0, 0, size, size);
      const turn = card.angle.y - REST.y;
      paintFlat(context, card.flat, style, {
        size,
        root: (reacting && recipe.move?.(elapsed)) || {},
        pivot: recipe.pivot ?? [12, 12],
        turn: Math.cos(turn),
        lean: Math.sin(turn) * 0.14,
        elapsed: reacting ? elapsed : -1,
        dark: isDark(),
      });
      card.element.dataset.ready = "true";
      return;
    }
    const model = card.models[style];
    if (!model) return;
    renderModel(model, card.angle, reacting ? elapsed : -1);

    const { context } = card;
    if (card.canvas.width !== size) card.canvas.width = card.canvas.height = size;
    context.clearRect(0, 0, size, size);
    context.save();
    context.translate(size / 2, size * 0.9);
    context.scale(1, 0.16);
    const shadow = context.createRadialGradient(0, 0, 0, 0, 0, size * 0.3);
    shadow.addColorStop(0, "rgb(20 20 40 / 0.26)");
    shadow.addColorStop(1, "rgb(20 20 40 / 0)");
    context.fillStyle = shadow;
    context.fillRect(-size / 2, -size / 2, size, size);
    context.restore();
    context.drawImage(renderer.domElement, 0, 0, size, size);
    card.element.dataset.ready = "true";
  };

  const tick = (now: number) => {
    frame = 0;
    const delta = Math.min((now - previous) / 1000, 1 / 30);
    previous = now;
    let active = false;
    for (const card of cards) {
      if (!card.visible || !(isFlat(style) || card.models[style])) continue;
      let moving = now - card.reactedAt < REACTION_SECONDS * 1000 + 50;
      for (const axis of ["x", "y"] as const) {
        const gap = card.target[axis] - card.angle[axis];
        if (reduced.matches && !card.drag) {
          moving ||= gap !== 0;
          card.angle[axis] = card.target[axis];
          card.speed[axis] = 0;
          continue;
        }
        card.speed[axis] += (gap * 120 - card.speed[axis] * 13) * delta;
        card.angle[axis] += card.speed[axis] * delta;
        if (Math.abs(gap) > 0.001 || Math.abs(card.speed[axis]) > 0.005) moving = true;
      }
      if (moving || card.dirty) draw(card, now);
      card.dirty = false;
      active ||= moving;
    }
    if (active) frame = requestAnimationFrame(tick);
  };

  const wake = () => {
    if (frame || disposed) return;
    previous = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const buildNext = () => {
    window.clearTimeout(buildTimer);
    if (isFlat(style)) return;
    const card = cards.find((item) => item.visible && !item.models[style]);
    if (!card || disposed) return;
    buildTimer = window.setTimeout(() => {
      build(card);
      card.dirty = true;
      wake();
      buildNext();
    }, 0);
  };

  const react = (card: Card) => {
    if (reduced.matches || performance.now() - card.reactedAt < REACTION_SECONDS * 1000) return;
    card.reactedAt = performance.now();
    wake();
  };

  const resize = () => {
    if (!cards.length) return;
    const next = Math.round(cards[0].canvas.clientWidth * Math.min(window.devicePixelRatio, 2));
    if (!next || next === size) return;
    size = next;
    renderer.setSize(size, size, false);
    for (const card of cards) card.dirty = true;
    wake();
  };

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const card = cards.find(({ element }) => element === entry.target);
        if (!card) continue;
        card.visible = entry.isIntersecting;
        if (card.visible) card.dirty = true;
      }
      buildNext();
      wake();
    },
    { rootMargin: "120px" },
  );
  const resizer = new ResizeObserver(resize);
  const themes = new MutationObserver(() => {
    for (const card of cards) card.dirty = true;
    wake();
  });
  themes.observe(document.documentElement, { attributeFilter: ["class"] });

  for (const card of cards) {
    const { element } = card;
    const options = { signal: listeners.signal };
    const rest = () => {
      card.drag = null;
      card.target = { ...REST };
      card.angle.y = THREE.MathUtils.euclideanModulo(card.angle.y - REST.y + Math.PI, Math.PI * 2) - Math.PI + REST.y;
      wake();
    };
    element.addEventListener("pointerenter", (event) => { if (event.pointerType === "mouse") react(card); }, options);
    element.addEventListener("focus", () => { if (element.matches(":focus-visible")) react(card); }, options);
    element.addEventListener("click", () => react(card), options);
    element.addEventListener("pointerdown", (event) => {
      card.drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      element.setPointerCapture(event.pointerId);
    }, options);
    element.addEventListener("pointermove", (event) => {
      if (card.drag?.id === event.pointerId) {
        card.target.y += (event.clientX - card.drag.x) * 0.016;
        card.target.x = THREE.MathUtils.clamp(card.target.x + (event.clientY - card.drag.y) * 0.01, -0.9, 0.9);
        Object.assign(card.drag, { x: event.clientX, y: event.clientY });
      } else if (event.pointerType === "mouse" && !reduced.matches) {
        const box = element.getBoundingClientRect();
        card.target.y = REST.y + ((event.clientX - box.left) / box.width - 0.5) * 0.9;
        card.target.x = REST.x + ((event.clientY - box.top) / box.height - 0.5) * 0.5;
      }
      wake();
    }, options);
    element.addEventListener("pointerup", rest, options);
    element.addEventListener("pointercancel", rest, options);
    element.addEventListener("pointerleave", rest, options);
    observer.observe(element);
  }
  if (cards.length) resizer.observe(cards[0].canvas);
  resize();

  return {
    exportIcon(index: number) {
      const card = cards[index];
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = EXPORT_SIZE;
      const context = canvas.getContext("2d")!;
      if (isFlat(style)) {
        card.flat ??= createFlatArt(card.outlines, card.recipe);
        paintFlat(context, card.flat, style, { size: EXPORT_SIZE, root: {}, pivot: card.recipe.pivot ?? [12, 12], turn: 1, lean: 0, elapsed: -1, dark: isDark() });
      } else {
        if (!card.models[style]) build(card);
        setShells(FUR.exportShells);
        renderer.setSize(EXPORT_SIZE * 2, EXPORT_SIZE * 2, false);
        renderModel(card.models[style]!, REST, -1);
        context.imageSmoothingQuality = "high";
        context.drawImage(renderer.domElement, 0, 0, EXPORT_SIZE, EXPORT_SIZE);
        setShells(FUR.shells);
        renderer.setSize(size, size, false);
      }
      return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    },
    setStyle(next: IconStyle) {
      if (style === next) return;
      style = next;
      for (const card of cards) {
        card.dirty = true;
        if (!reduced.matches) card.speed.y += 9;
      }
      buildNext();
      wake();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(buildTimer);
      listeners.abort();
      observer.disconnect();
      resizer.disconnect();
      themes.disconnect();
      for (const geometry of geometries) geometry.dispose();
      for (const item of materials.values()) item.dispose();
      ramp.dispose();
      environment.dispose();
      key.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
