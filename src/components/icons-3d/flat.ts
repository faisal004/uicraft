import { readOutlines } from "./inflate";
import { chalk, ink, type Layer, type Pose, type Recipe } from "./recipes";
import type { FlatStyle } from "./styles";

const VIEW = 36;
const PIXELS = 36;

type Texture = "thread" | "hatch" | "grain" | "dots" | "blotch" | "shards" | "wear";
type Outlines = ReturnType<typeof readOutlines>;
type Item = { layer: Layer; path: Path2D; blocky: Path2D; rough: Path2D[] };
type Frame = { size: number; root: Pose; pivot: [number, number]; turn: number; lean: number; elapsed: number; dark: boolean };

export type FlatArt = Item[];

function isFine({ on, stroke, grow = 1 }: Layer) {
  const reach = stroke ?? grow;
  return !!on && reach > 0.12 && reach < 0.42;
}

function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function shade(hex: string, amount: number) {
  const target = amount > 0 ? 255 : 0;
  const channels = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return `rgb(${channels.map((value) => Math.round(value + (target - value) * Math.abs(amount))).join(" ")})`;
}

function toPath(outlines: Outlines[number], closed: boolean, wobble?: number) {
  const path = new Path2D();
  for (const points of outlines) {
    const loop = closed ? [...points, points[0]] : points;
    loop.forEach((point, index) => {
      const from = loop[Math.max(index - 1, 0)];
      const steps = wobble === undefined ? 1 : Math.max(1, Math.ceil(from.distanceTo(point) / 0.7));
      for (let step = 1; step <= steps; step++) {
        let x = from.x + ((point.x - from.x) * step) / steps;
        let y = from.y + ((point.y - from.y) * step) / steps;
        if (wobble !== undefined) {
          const [ox, oy] = [x, y];
          x += Math.sin(oy * 0.9 + wobble * 2.1) * 0.2 + Math.sin(ox * 1.7 + oy + wobble) * 0.1;
          y += Math.cos(ox * 0.8 + wobble * 1.7) * 0.2 + Math.sin(oy * 1.9 - ox + wobble) * 0.1;
        }
        if (index === 0 && step === 1) path.moveTo(x, y);
        else path.lineTo(x, y);
      }
    });
    if (closed) path.closePath();
  }
  return path;
}

export function createFlatArt(outlines: Outlines, recipe: Recipe): FlatArt {
  const parse = (markup: string) => readOutlines(`<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`).flat();
  const items = recipe.layers.map((layer) => {
    const shape = layer.draw ? parse(layer.draw) : [layer.from ?? []].flat().flatMap((element) => outlines[element]);
    const closed = !layer.stroke;
    const path = toPath(shape, closed);
    return { layer, path, blocky: layer.blocky ? toPath(parse(layer.blocky), closed) : path, rough: [0, 1, 2].map((seed) => toPath(shape, closed, seed)) };
  });
  const behind = ({ layer }: Item) => !layer.on && (layer.z ?? 0) < 0;
  return [...items.filter(behind), ...items.filter((item) => !behind(item))];
}

function trace(context: CanvasRenderingContext2D, { layer }: Item, path: Path2D, color: string, extra = 0) {
  context.fillStyle = context.strokeStyle = color;
  context.lineJoin = context.lineCap = "round";
  const reach = (layer.stroke ?? layer.grow ?? 1) + extra;
  if (!layer.stroke) context.fill(path);
  if (reach <= 0) return;
  context.lineWidth = reach * 2;
  context.stroke(path);
}

function applyPose(context: CanvasRenderingContext2D, [px, py]: [number, number], pose: Pose = {}) {
  const pop = 1 + (pose.z ?? 0) * 0.06;
  context.translate(px + (pose.x ?? 0), py - (pose.y ?? 0));
  context.rotate(-(pose.rz ?? 0));
  context.scale((pose.sx ?? 1) * Math.cos(pose.ry ?? 0) * pop, (pose.sy ?? 1) * Math.cos(pose.rx ?? 0) * pop);
  context.translate(-px, -py);
}

function createCanvas(size: number, willReadFrequently = false) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  return canvas.getContext("2d", { willReadFrequently })!;
}

function createShards() {
  const size = 432;
  const context = createCanvas(size);
  const next = random(4242);
  const across = 9;
  const seeds = Array.from({ length: across * across }, (_, index) => ({
    x: ((index % across) + 0.12 + next() * 0.76) * (size / across),
    y: (Math.floor(index / across) + 0.12 + next() * 0.76) * (size / across),
    tint: next(),
  }));
  const image = context.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let near = Infinity;
      let second = Infinity;
      let tint = 0;
      for (const seed of seeds) {
        const distance = Math.hypot(seed.x - x, seed.y - y);
        if (distance < near) {
          second = near;
          near = distance;
          tint = seed.tint;
        } else if (distance < second) second = distance;
      }
      const lead = Math.min(1, Math.max(0, 3.4 - (second - near)));
      const light = tint > 0.45;
      const alpha = light ? (tint - 0.45) * 0.85 : (0.45 - tint) * 0.6;
      const at = (y * size + x) * 4;
      image.data[at] = lead ? 34 : light ? 255 : 20;
      image.data[at + 1] = lead ? 35 : light ? 255 : 10;
      image.data[at + 2] = lead ? 48 : light ? 255 : 70;
      image.data[at + 3] = 255 * Math.max(lead, alpha);
    }
  }
  context.putImageData(image, 0, 0);
  return context.canvas;
}

function createTexture(kind: Texture) {
  if (kind === "shards") return createShards();
  const scale = 20;
  const context = createCanvas(VIEW * scale);
  const next = random(kind.length * 977);
  context.scale(scale, scale);
  context.lineCap = "round";
  if (kind === "grain") {
    for (let index = 0; index < 9000; index++) {
      context.fillStyle = next() > 0.5 ? "rgb(255 255 255 / 0.16)" : "rgb(30 20 60 / 0.09)";
      context.fillRect(next() * VIEW, next() * VIEW, 0.06 + next() * 0.35, 0.06 + next() * 0.06);
    }
    return context.canvas;
  }
  if (kind === "blotch") {
    for (let index = 0; index < 150; index++) {
      const [x, y, radius] = [next() * VIEW, next() * VIEW, 1 + next() * 4.5];
      const pale = next() > 0.4;
      const tone = pale ? "255 255 255" : "90 30 60";
      const strength = pale ? 1.25 : 0.4;
      const wash = context.createRadialGradient(x, y, 0, x, y, radius);
      wash.addColorStop(0, `rgb(${tone} / ${(0.12 + next() * 0.16) * strength})`);
      wash.addColorStop(0.8, `rgb(${tone} / ${0.08 * strength})`);
      wash.addColorStop(1, `rgb(${tone} / 0)`);
      context.fillStyle = wash;
      context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    return context.canvas;
  }
  if (kind === "wear") {
    for (let index = 0; index < 2600; index++) {
      const patchy = Math.sin(index * 0.37) + Math.sin(index * 0.011) > 0.2;
      context.fillStyle = `rgb(0 0 0 / ${0.35 + next() * 0.65})`;
      context.beginPath();
      context.arc(next() * VIEW, next() * VIEW, (patchy ? 0.05 : 0.03) + next() ** 7 * 0.24, 0, Math.PI * 2);
      context.fill();
    }
    return context.canvas;
  }
  if (kind === "dots") {
    context.fillStyle = "#000";
    for (let row = 0; row * 0.62 < VIEW; row++) {
      for (let column = 0; column * 1.24 < VIEW; column++) {
        const x = column * 1.24 + (row % 2) * 0.62;
        const y = row * 0.62;
        const radius = 0.5 * Math.min(1, Math.max(0, (x + y * 1.5 - 39) / 26));
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
      }
    }
    return context.canvas;
  }
  context.translate(VIEW / 2, VIEW / 2);
  context.rotate(kind === "thread" ? -0.6 : -0.85);
  const gap = kind === "thread" ? 0.4 : 0.72;
  for (let row = -30; row < 30; row += gap) {
    if (kind === "hatch") {
      context.lineWidth = 0.4 + next() * 0.28;
      context.strokeStyle = `rgb(0 0 0 / ${0.72 + next() * 0.28})`;
      context.beginPath();
      context.moveTo(-30, row + next() * 0.4);
      for (let x = -26; x <= 30; x += 4) context.lineTo(x, row + next() * 0.32);
      context.stroke();
      continue;
    }
    for (let x = -30 - next() * 2.4; x < 30; x += 2.4) {
      const light = next();
      context.lineWidth = 0.4;
      context.strokeStyle = `rgb(20 10 50 / ${0.05 + light * 0.13})`;
      context.beginPath();
      context.moveTo(x, row + 0.08);
      context.lineTo(x + 2.05, row + 0.08);
      context.stroke();
      context.lineWidth = 0.17;
      context.strokeStyle = `rgb(255 255 255 / ${0.22 + light * 0.3})`;
      context.beginPath();
      context.moveTo(x + 0.2, row - 0.03);
      context.lineTo(x + 1.8, row - 0.03);
      context.stroke();
    }
  }
  return context.canvas;
}

export function createFlatPainter() {
  const textures = new Map<string, HTMLCanvasElement>();
  const texture = (kind: Texture) => {
    const found = textures.get(kind) ?? createTexture(kind);
    textures.set(kind, found);
    return found;
  };
  const scratch = createCanvas(1);
  const backing = createCanvas(1);
  const cells = createCanvas(PIXELS, true);
  const output = createCanvas(PIXELS);

  const place = (context: CanvasRenderingContext2D, frame: Frame, size: number, layer?: Layer) => {
    const unit = size / VIEW;
    context.setTransform(unit * frame.turn, unit * frame.lean, 0, unit, size / 2, size / 2);
    context.translate(-12, -12);
    applyPose(context, frame.pivot, frame.root);
    if (layer?.move && frame.elapsed >= 0) applyPose(context, layer.pivot ?? [12, 12], layer.move(frame.elapsed));
  };

  const wipe = (context: CanvasRenderingContext2D, size: number) => {
    if (context.canvas.width !== size) context.canvas.width = context.canvas.height = size;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalCompositeOperation = "source-over";
    context.clearRect(0, 0, size, size);
  };

  const stamp = (context: CanvasRenderingContext2D, source: CanvasRenderingContext2D, shadow?: { color: string; blur: number; y: number }) => {
    const { size } = { size: context.canvas.width };
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    if (shadow) {
      context.shadowColor = shadow.color;
      context.shadowBlur = (shadow.blur * size) / VIEW;
      context.shadowOffsetY = (shadow.y * size) / VIEW;
    }
    context.drawImage(source.canvas, 0, 0);
    context.restore();
  };

  const silhouette = (art: FlatArt, frame: Frame, color: string, extra: number) => {
    wipe(backing, frame.size);
    for (const item of art) {
      place(backing, frame, frame.size, item.layer);
      trace(backing, item, item.path, color, extra);
    }
  };

  const cover = (context: CanvasRenderingContext2D, kind: Texture, mode: GlobalCompositeOperation) => {
    context.globalCompositeOperation = mode;
    context.drawImage(texture(kind), 12 - VIEW / 2, 12 - VIEW / 2, VIEW, VIEW);
    context.globalCompositeOperation = "source-over";
  };

  const sticker = (context: CanvasRenderingContext2D, art: FlatArt, frame: Frame) => {
    silhouette(art, frame, "#ffffff", 1.5);
    stamp(context, backing, { color: "rgb(20 20 50 / 0.34)", blur: 1.3, y: 0.55 });
    wipe(scratch, frame.size);
    for (const item of art) {
      const { layer } = item;
      place(scratch, frame, frame.size, layer);
      if (!layer.on) trace(scratch, item, item.path, shade(layer.color, layer.color === ink ? 0.2 : -0.28));
      trace(scratch, item, item.path, layer.color, layer.on ? 0 : -0.38);
    }
    place(scratch, frame, frame.size);
    scratch.globalCompositeOperation = "source-atop";
    scratch.fillStyle = "rgb(255 255 255 / 0.2)";
    scratch.beginPath();
    scratch.moveTo(-6, 13);
    scratch.lineTo(15, -8);
    scratch.lineTo(20, -8);
    scratch.lineTo(-6, 18);
    scratch.moveTo(-6, 20.5);
    scratch.lineTo(22.5, -8);
    scratch.lineTo(24, -8);
    scratch.lineTo(-6, 22);
    scratch.fill();
    stamp(context, scratch);
  };

  const paper = (context: CanvasRenderingContext2D, art: FlatArt, frame: Frame) => {
    for (const item of art) {
      wipe(scratch, frame.size);
      place(scratch, frame, frame.size, item.layer);
      trace(scratch, item, item.path, item.layer.color);
      cover(scratch, "grain", "source-atop");
      stamp(context, scratch, { color: "rgb(25 15 50 / 0.42)", blur: item.layer.on ? 0.5 : 1, y: item.layer.on ? 0.22 : 0.5 });
    }
  };

  const sketch = (context: CanvasRenderingContext2D, art: FlatArt, frame: Frame) => {
    const pencil = frame.dark ? "#f1ede4" : "#26283a";
    const variant = Math.floor(Math.max(frame.elapsed, 0) * 9) % 3;
    for (const item of art) {
      const { layer } = item;
      const path = item.rough[variant];
      place(context, frame, frame.size, layer);
      context.globalCompositeOperation = "destination-out";
      trace(context, item, path, "#000");
      context.globalCompositeOperation = "source-over";
      wipe(scratch, frame.size);
      place(scratch, frame, frame.size, layer);
      const small = !!layer.on && (layer.stroke ?? layer.grow ?? 1) < 0.5;
      const color = layer.color === ink ? (layer.on ? "#14151f" : pencil) : layer.color === chalk && !frame.dark ? "#e2ded4" : layer.color;
      trace(scratch, item, path, color, -0.15);
      if (!small) cover(scratch, "hatch", "destination-in");
      stamp(context, scratch);
      if (small) continue;
      for (const [width, offset] of [[0.26, 0], [0.13, 0.22]]) {
        wipe(scratch, frame.size);
        place(scratch, frame, frame.size, layer);
        scratch.translate(offset, -offset);
        const edge = item.rough[(variant + (offset ? 1 : 0)) % 3];
        trace(scratch, item, edge, pencil, width);
        scratch.globalCompositeOperation = "destination-out";
        trace(scratch, item, edge, "#000", -width);
        stamp(context, scratch);
      }
    }
  };

  const print = (context: CanvasRenderingContext2D, art: FlatArt, frame: Frame) => {
    const line = frame.dark ? "#f1ede4" : "#1d2350";
    for (const item of art) {
      const { layer } = item;
      const color = layer.color === ink ? "#1d2350" : layer.color;
      wipe(scratch, frame.size);
      place(scratch, frame, frame.size, layer);
      if (!layer.on) scratch.translate(0.55, 0.5);
      trace(scratch, item, item.path, color);
      wipe(backing, frame.size);
      place(backing, frame, frame.size, layer);
      if (!layer.on) backing.translate(0.55, 0.5);
      trace(backing, item, item.path, layer.color === chalk ? "#8fb4ee" : shade(color, -0.3));
      cover(backing, "dots", "destination-in");
      stamp(scratch, backing);
      stamp(context, scratch);
      if (layer.on) continue;
      wipe(backing, frame.size);
      place(backing, frame, frame.size, layer);
      trace(backing, item, item.path, line, 0.22);
      backing.globalCompositeOperation = "destination-out";
      trace(backing, item, item.path, "#000", -0.22);
      stamp(context, backing);
    }
  };

  const patch = (context: CanvasRenderingContext2D, art: FlatArt, frame: Frame) => {
    silhouette(art, frame, "#313a72", 1.35);
    place(backing, frame, frame.size);
    cover(backing, "grain", "source-atop");
    stamp(context, backing, { color: "rgb(10 10 40 / 0.4)", blur: 0.9, y: 0.4 });
    art.forEach((item, index) => {
      wipe(scratch, frame.size);
      place(scratch, frame, frame.size, item.layer);
      trace(scratch, item, item.path, item.layer.color);
      if (index % 2) {
        scratch.translate(24, 0);
        scratch.scale(-1, 1);
      }
      cover(scratch, "thread", "source-atop");
      stamp(context, scratch, { color: "rgb(10 10 40 / 0.5)", blur: 0.35, y: 0.18 });
    });
  };

  const rasterize = (art: FlatArt, frame: Frame) => {
    const owner = new Int16Array(PIXELS * PIXELS).fill(-1);
    art.forEach((item, index) => {
      wipe(cells, PIXELS);
      place(cells, { ...frame, lean: 0 }, PIXELS, item.layer);
      const base = cells.getTransform();
      cells.setTransform(base.a, base.b, base.c, base.d, base.e + 0.5, base.f + 0.5);
      trace(cells, item, item.blocky, "#000", item.layer.blocky ? 0.3 : 0);
      const { data } = cells.getImageData(0, 0, PIXELS, PIXELS);
      const threshold = item.layer.draw ? 95 : 128;
      for (let at = 0; at < owner.length; at++) if (data[at * 4 + 3] > threshold) owner[at] = index;
    });
    return owner;
  };

  const pixel = (context: CanvasRenderingContext2D, art: FlatArt, frame: Frame) => {
    const owner = rasterize(art, frame);
    wipe(output, PIXELS);
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= PIXELS || y >= PIXELS ? -1 : owner[y * PIXELS + x]);
    for (let y = 0; y < PIXELS; y++) {
      for (let x = 0; x < PIXELS; x++) {
        const index = at(x, y);
        if (index < 0) {
          if (at(x - 1, y) < 0 && at(x + 1, y) < 0 && at(x, y - 1) < 0 && at(x, y + 1) < 0) continue;
          output.fillStyle = frame.dark ? "#f1ede4" : "#1b1c30";
        } else {
          const { layer } = art[index];
          const body = (other: number) => other === index || (other >= 0 && !!art[other].layer.on);
          const low = !body(at(x, y + 1)) || !body(at(x + 1, y));
          const high = !body(at(x, y - 1)) || !body(at(x - 1, y));
          output.fillStyle = layer.on || layer.draw || layer.color === ink ? layer.color : low ? shade(layer.color, -0.22) : high ? shade(layer.color, 0.38) : layer.color;
        }
        output.fillRect(x, y, 1, 1);
      }
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.imageSmoothingEnabled = false;
    context.drawImage(output.canvas, 0, 0, frame.size, frame.size);
    context.imageSmoothingEnabled = true;
  };

  const board = (context: CanvasRenderingContext2D, { size }: Frame, color: string) => {
    context.setTransform(size / VIEW, 0, 0, size / VIEW, 0, 0);
    context.fillStyle = color;
    context.beginPath();
    context.roundRect(0.6, 0.6, VIEW - 1.2, VIEW - 1.2, 4);
    context.fill();
  };

  const ring = (target: CanvasRenderingContext2D, item: Item, path: Path2D, frame: Frame, color: string, width: number) => {
    wipe(target, frame.size);
    place(target, frame, frame.size, item.layer);
    trace(target, item, path, color, width);
    target.globalCompositeOperation = "destination-out";
    trace(target, item, path, "#000", -width);
    target.globalCompositeOperation = "source-over";
  };

  const neon = (context: CanvasRenderingContext2D, art: FlatArt, frame: Frame) => {
    board(context, frame, "#13122b");
    wipe(scratch, frame.size);
    const { elapsed } = frame;
    const off = elapsed >= 0 && elapsed < 0.55 && Math.sin(elapsed * 90) + Math.sin(elapsed * 37) > 0.35;
    for (const item of art) {
      const { layer } = item;
      place(scratch, frame, frame.size, layer);
      const tiny = isFine(layer);
      if (!layer.stroke) {
        scratch.globalCompositeOperation = "destination-out";
        scratch.fill(item.path);
        scratch.globalCompositeOperation = "source-over";
      }
      const color = layer.color === ink ? "#6fe7ff" : layer.color === chalk ? "#dfe9ff" : layer.color;
      scratch.lineCap = scratch.lineJoin = "round";
      scratch.shadowColor = color;
      const passes = off ? [[0.55, -0.62]] : [[0.75, 0], [0.75, 0], [0.32, 0.72]];
      passes.forEach(([width, tone], pass) => {
        scratch.shadowBlur = off ? 0 : ([2.6, 0.9, 0][pass] * frame.size) / VIEW;
        scratch.strokeStyle = scratch.fillStyle = tone && color.startsWith("#") ? shade(color, tone) : color;
        scratch.lineWidth = tiny ? width * 0.6 : width;
        if (tiny && !layer.stroke) scratch.fill(item.path);
        scratch.stroke(item.path);
      });
      scratch.shadowBlur = 0;
      scratch.shadowColor = "transparent";
    }
    stamp(context, scratch);
  };

  const blueprint = (context: CanvasRenderingContext2D, art: FlatArt, frame: Frame) => {
    const paperBlue = "#1d4fc4";
    board(context, frame, paperBlue);
    context.save();
    context.clip();
    for (let at = 0; at <= VIEW; at += 1.5) {
      context.strokeStyle = `rgb(255 255 255 / ${at % 6 === 0 ? 0.2 : 0.09})`;
      context.lineWidth = 0.07;
      context.beginPath();
      context.moveTo(at, 0);
      context.lineTo(at, VIEW);
      context.moveTo(0, at);
      context.lineTo(VIEW, at);
      context.stroke();
    }
    context.restore();
    context.strokeStyle = "rgb(255 255 255 / 0.6)";
    context.lineWidth = 0.1;
    context.setLineDash([1.4, 0.5, 0.3, 0.5]);
    context.beginPath();
    context.moveTo(18, 2.4);
    context.lineTo(18, 32);
    context.moveTo(3.8, 18);
    context.lineTo(33.6, 18);
    context.stroke();
    context.setLineDash([]);
    context.beginPath();
    context.moveTo(7, 33.2);
    context.lineTo(29, 33.2);
    for (const x of [7, 29]) {
      context.moveTo(x, 32.4);
      context.lineTo(x, 34);
      context.moveTo(x - 0.5, 33.7);
      context.lineTo(x + 0.5, 32.7);
    }
    context.stroke();
    context.fillStyle = paperBlue;
    context.fillRect(16.2, 32.4, 3.6, 1.6);
    context.fillStyle = "rgb(255 255 255 / 0.85)";
    context.font = "1.5px ui-monospace, monospace";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("24", 18, 33.25);
    for (const item of art) {
      place(context, frame, frame.size, item.layer);
      const tiny = isFine(item.layer);
      if (tiny) {
        trace(context, item, item.path, "#ffffff", -0.1);
        continue;
      }
      trace(context, item, item.path, "rgb(29 79 196 / 0.86)");
      ring(scratch, item, item.path, frame, "#ffffff", item.layer.on ? 0.1 : 0.17);
      stamp(context, scratch);
      if (item.layer.on || item.layer.stroke) continue;
      place(context, frame, frame.size, item.layer);
      context.strokeStyle = "rgb(255 255 255 / 0.4)";
      context.lineWidth = 0.1;
      context.setLineDash([0.6, 0.45]);
      context.stroke(item.path);
      context.setLineDash([]);
    }
  };

  const paint = (context: CanvasRenderingContext2D, art: FlatArt, frame: Frame) => {
    if (frame.dark) {
      wipe(backing, frame.size);
      for (const item of art) {
        place(backing, frame, frame.size, item.layer);
        trace(backing, item, item.rough[1], "#f4f0e6", 1.5);
      }
      stamp(context, backing);
    }
    for (const item of art) {
      const { layer } = item;
      const color = layer.color === chalk ? (layer.on ? "#fffdf8" : "#bfd3ec") : layer.color;
      const fine = !!layer.on && (layer.stroke ?? layer.grow ?? 1) < 0.5;
      place(context, frame, frame.size, layer);
      context.globalCompositeOperation = "destination-out";
      trace(context, item, item.rough[0], "#000", fine ? 0 : 0.12);
      context.globalCompositeOperation = "source-over";
      if (frame.dark) trace(context, item, item.rough[0], "#f4f0e6", 0.2);
      if (fine) {
        trace(context, item, item.path, color);
        continue;
      }
      context.globalAlpha = 0.42;
      item.rough.forEach((path, index) => trace(context, item, path, color, [-0.1, -0.35, 0.12][index]));
      context.globalAlpha = 1;
      wipe(scratch, frame.size);
      place(scratch, frame, frame.size, layer);
      trace(scratch, item, item.rough[0], "#000", 0.05);
      cover(scratch, "blotch", "source-in");
      stamp(context, scratch);
      ring(scratch, item, item.rough[0], frame, shade(color, -0.22), 0.13);
      context.globalAlpha = 0.5;
      stamp(context, scratch);
      context.globalAlpha = 1;
    }
    place(context, { ...frame, elapsed: -1 }, frame.size);
    const next = random(art.length * 131 + 7);
    const splash = art.find(({ layer }) => !layer.on && layer.color !== chalk && layer.color !== ink)?.layer.color ?? "#2f95f5";
    context.fillStyle = splash;
    context.globalAlpha = 0.45;
    for (let index = 0; index < 9; index++) {
      const angle = next() * Math.PI * 2;
      const reach = 13.2 + next() * 2;
      context.beginPath();
      context.arc(12 + Math.cos(angle) * reach, 12 + Math.sin(angle) * reach, 0.12 + next() ** 2 * 0.5, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  };

  const stained = (context: CanvasRenderingContext2D, art: FlatArt, frame: Frame) => {
    const lead = "#222330";
    silhouette(art, frame, lead, 0.45);
    stamp(context, backing, { color: "rgb(20 20 50 / 0.4)", blur: 1, y: 0.5 });
    for (const item of art) {
      const { layer } = item;
      const fine = !!layer.on && (layer.stroke ?? layer.grow ?? 1) < 0.5;
      wipe(scratch, frame.size);
      place(scratch, frame, frame.size, layer);
      trace(scratch, item, item.path, layer.color === ink && !layer.on ? "#4a5a8c" : layer.color);
      if (!layer.on) cover(scratch, "shards", "source-atop");
      stamp(context, scratch);
      if (fine) continue;
      ring(scratch, item, item.path, frame, lead, layer.on ? 0.2 : 0.4);
      stamp(context, scratch);
      if (layer.on) continue;
      ring(scratch, item, item.path, frame, "rgb(255 255 255 / 0.3)", 0.07);
      stamp(context, scratch);
    }
  };

  const lights = (context: CanvasRenderingContext2D, art: FlatArt, frame: Frame) => {
    const owner = rasterize(art, frame);
    board(context, frame, "#101119");
    const dots = (radius: number, alpha: number, lit: boolean) => {
      context.globalAlpha = alpha;
      for (let at = 0; at < owner.length; at++) {
        const [x, y] = [at % PIXELS, Math.floor(at / PIXELS)];
        if (owner[at] >= 0 !== lit || x < 2 || y < 2 || x > PIXELS - 3 || y > PIXELS - 3) continue;
        const color = lit ? art[owner[at]].layer.color : "#ffffff";
        if (lit && color === ink && art[owner[at]].layer.on) continue;
        context.fillStyle = color === ink ? "#7d8cff" : color;
        context.beginPath();
        context.arc(x + 0.5, y + 0.5, radius, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
    };
    dots(0.3, 0.07, false);
    dots(0.72, 0.2, true);
    dots(0.4, 1, true);
    context.globalCompositeOperation = "soft-light";
    dots(0.2, 0.7, true);
    context.globalCompositeOperation = "source-over";
  };

  const rubber = (context: CanvasRenderingContext2D, art: FlatArt, frame: Frame) => {
    const color = frame.dark ? "#ff6a57" : "#cf2f22";
    wipe(scratch, frame.size);
    for (const item of art) {
      const { layer } = item;
      place(scratch, frame, frame.size, layer);
      const light = layer.on && ([chalk, "#ff6fa8"].includes(layer.color) || (layer.color === ink && isFine(layer)));
      scratch.globalCompositeOperation = "destination-out";
      trace(scratch, item, item.path, "#000", light ? 0.1 : layer.on ? 0.36 : 0.5);
      scratch.globalCompositeOperation = "source-over";
      if (!light) trace(scratch, item, item.path, color);
    }
    place(scratch, { ...frame, elapsed: -1 }, frame.size);
    cover(scratch, "wear", "destination-out");
    context.globalAlpha = 0.92;
    stamp(context, scratch);
    context.globalAlpha = 1;
  };

  const painters: Record<FlatStyle, typeof sticker> = { neon, blueprint, paint, stained, lights, stamp: rubber, sticker, paper, sketch, print, patch, pixel };

  return (context: CanvasRenderingContext2D, art: FlatArt, style: FlatStyle, frame: Frame) => {
    context.save();
    painters[style](context, art, frame);
    context.restore();
  };
}
