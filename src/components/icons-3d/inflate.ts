import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";

import type { Layer } from "./recipes";

const COARSE = 0.3;

type Outline = THREE.Vector2[];
type Grid = { x: number; y: number; step: number; n: number };
type Field = Grid & { g: Float32Array; z: Float32Array; top?: Float32Array };

export type Form = "puffy" | "tubes" | "blocks";

export function readOutlines(svg: string): Outline[][] {
  const { paths } = new SVGLoader().parse(svg);
  return paths.map((path) => path.subPaths.map((subPath) => subPath.getPoints(32)));
}

function distanceTo(outlines: Outline[], x: number, y: number) {
  let best = Infinity;
  for (const points of outlines) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = dx * dx + dy * dy;
      const t = length ? Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / length)) : 0;
      const ex = x - a.x - t * dx;
      const ey = y - a.y - t * dy;
      best = Math.min(best, ex * ex + ey * ey);
    }
  }
  return Math.sqrt(best);
}

function contains(points: Outline, x: number, y: number) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function gridAround(outlines: Outline[], padding: number): Grid {
  const box = new THREE.Box2().setFromPoints(outlines.flat()).expandByScalar(padding);
  const extent = box.getSize(new THREE.Vector2());
  const span = Math.max(extent.x, extent.y);
  const step = THREE.MathUtils.clamp(span / 60, 0.06, COARSE);
  const n = Math.ceil(span / step) + 7;
  const center = box.getCenter(new THREE.Vector2());
  const half = ((n - 1) * step) / 2;
  return { x: center.x - half, y: center.y - half, step, n };
}

function blur(source: Float32Array, N: number, passes: number) {
  let from = source.slice();
  let to = source.slice();
  for (let pass = 0; pass < passes; pass++) {
    for (let j = 1; j < N - 1; j++) {
      for (let i = 1; i < N - 1; i++) {
        const c = j * N + i;
        to[c] = (from[c] * 4 + (from[c - 1] + from[c + 1] + from[c - N] + from[c + N]) * 2 + from[c - N - 1] + from[c - N + 1] + from[c + N - 1] + from[c + N + 1]) / 16;
      }
    }
    [from, to] = [to, from];
  }
  return from;
}

function solidField({ x: left, y: top, step, n: N }: Grid, outlines: Outline[], depth: number, round: number, grow: number) {
  const closed = outlines.map((points) => [...points, points[0]]);
  const edge = new Float32Array(N * N);
  const g = new Float32Array(N * N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = left + i * step;
      const y = top + j * step;
      let signed = -Infinity;
      for (const points of closed) {
        const distance = distanceTo([points], x, y);
        signed = Math.max(signed, contains(points, x, y) ? distance : -distance);
      }
      const c = j * N + i;
      edge[c] = signed + grow;
      const e = Math.min(edge[c] / round, 1);
      g[c] = depth * depth * (e > 0 ? 1 - (1 - e) ** 2 : 2 * e);
    }
  }
  const soft = blur(g, N, Math.round(14 * Math.min((COARSE / step) ** 2, 6)));
  for (let c = 0; c < g.length; c++) {
    g[c] = THREE.MathUtils.lerp(g[c], soft[c], THREE.MathUtils.smoothstep(edge[c], 0.4, 2));
  }
  return g;
}

function strokeField({ x, y, step, n: N }: Grid, outlines: Outline[], radius: number) {
  const g = new Float32Array(N * N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      g[j * N + i] = radius * radius - distanceTo(outlines, x + i * step, y + j * step) ** 2;
    }
  }
  return g;
}

function sample(grid: Float32Array, N: number, u: number, v: number) {
  const i = Math.min(N - 2, Math.max(0, Math.floor(u)));
  const j = Math.min(N - 2, Math.max(0, Math.floor(v)));
  const s = u - i;
  const t = v - j;
  const c = j * N + i;
  return (grid[c] * (1 - s) + grid[c + 1] * s) * (1 - t) + (grid[c + N] * (1 - s) + grid[c + N + 1] * s) * t;
}

function mesh({ g, z, x: left, y: top, step: STEP, n: N }: Field) {
  let low = Infinity;
  let high = -Infinity;
  for (let c = 0; c < g.length; c++) {
    if (g[c] <= 0) continue;
    const half = Math.sqrt(g[c]);
    low = Math.min(low, z[c] - half);
    high = Math.max(high, z[c] + half);
  }
  low -= STEP * 2;
  const depth = Math.ceil((high - low) / STEP) + 3;
  const layer = N * N;
  const values = new Float32Array(layer * depth);
  for (let k = 0; k < depth; k++) {
    for (let c = 0; c < layer; c++) values[k * layer + c] = g[c] - (low + k * STEP - z[c]) ** 2;
  }

  const corner = [0, 1, N, N + 1, layer, layer + 1, layer + N, layer + N + 1];
  const edges = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
  const ids = new Int32Array(values.length).fill(-1);
  const positions: number[] = [];
  const normals: number[] = [];
  const normal = new THREE.Vector3();

  const evaluate = (u: number, v: number, w: number) => {
    const h = 0.75;
    const offset = low + w * STEP - sample(z, N, u, v);
    const gu = (sample(g, N, u + h, v) - sample(g, N, u - h, v)) / (2 * h);
    const gv = (sample(g, N, u, v + h) - sample(g, N, u, v - h)) / (2 * h);
    const zu = (sample(z, N, u + h, v) - sample(z, N, u - h, v)) / (2 * h);
    const zv = (sample(z, N, u, v + h) - sample(z, N, u, v - h)) / (2 * h);
    normal.set(gu + 2 * offset * zu, gv + 2 * offset * zv, -2 * offset * STEP);
    return sample(g, N, u, v) - offset * offset;
  };

  for (let k = 0; k < depth - 1; k++) {
    for (let j = 0; j < N - 1; j++) {
      for (let i = 0; i < N - 1; i++) {
        const c = k * layer + j * N + i;
        let inside = 0;
        for (let q = 0; q < 8; q++) if (values[c + corner[q]] > 0) inside++;
        if (inside === 0 || inside === 8) continue;
        let u = 0;
        let v = 0;
        let w = 0;
        let count = 0;
        for (let e = 0; e < 24; e += 2) {
          const a = edges[e];
          const b = edges[e + 1];
          const va = values[c + corner[a]];
          const vb = values[c + corner[b]];
          if (va > 0 === vb > 0) continue;
          const t = va / (va - vb);
          u += (a & 1) + ((b & 1) - (a & 1)) * t;
          v += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          w += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
          count++;
        }
        u = i + u / count;
        v = j + v / count;
        w = k + w / count;
        for (let pass = 0; pass < 3; pass++) {
          const value = evaluate(u, v, w);
          const move = THREE.MathUtils.clamp(value / Math.max(normal.lengthSq(), 1e-4), -2, 2);
          const reach = Math.min(1, 0.4 / Math.max(Math.abs(move) * normal.length(), 1e-6));
          u -= normal.x * move * reach;
          v -= normal.y * move * reach;
          w -= normal.z * move * reach;
        }
        evaluate(u, v, w);
        normal.normalize();
        ids[c] = positions.length / 3;
        positions.push(left + u * STEP - 12, 12 - top - v * STEP, low + w * STEP);
        normals.push(-normal.x, normal.y, -normal.z);
      }
    }
  }

  const index: number[] = [];
  const triangle = (a: number, b: number, c: number) => {
    const [ax, ay, az] = [positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2]];
    const ux = positions[b * 3] - ax;
    const uy = positions[b * 3 + 1] - ay;
    const uz = positions[b * 3 + 2] - az;
    const vx = positions[c * 3] - ax;
    const vy = positions[c * 3 + 1] - ay;
    const vz = positions[c * 3 + 2] - az;
    const facing =
      (uy * vz - uz * vy) * (normals[a * 3] + normals[b * 3] + normals[c * 3]) +
      (uz * vx - ux * vz) * (normals[a * 3 + 1] + normals[b * 3 + 1] + normals[c * 3 + 1]) +
      (ux * vy - uy * vx) * (normals[a * 3 + 2] + normals[b * 3 + 2] + normals[c * 3 + 2]);
    if (facing > 0) index.push(a, b, c);
    else index.push(a, c, b);
  };
  const strides = [1, N, layer];
  for (let k = 1; k < depth - 1; k++) {
    for (let j = 1; j < N - 1; j++) {
      for (let i = 1; i < N - 1; i++) {
        const c = k * layer + j * N + i;
        for (let axis = 0; axis < 3; axis++) {
          if (values[c] > 0 === values[c + strides[axis]] > 0) continue;
          const p = strides[(axis + 1) % 3];
          const q = strides[(axis + 2) % 3];
          const [a, b, d, e] = [ids[c], ids[c - p], ids[c - p - q], ids[c - q]];
          if (a < 0 || b < 0 || d < 0 || e < 0) continue;
          triangle(a, b, d);
          triangle(a, d, e);
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}

function surfaceAt(field: Field, x: number, y: number) {
  const { g, z, n, step } = field;
  field.top ??= blur(z.map((offset, c) => (g[c] > 0 ? offset + Math.sqrt(g[c]) : 0)), n, 5);
  const u = (x - field.x) / step;
  const v = (y - field.y) / step;
  return u < 0 || v < 0 || u > n - 1 || v > n - 1 ? 0 : sample(field.top, n, u, v);
}

function createFields(outlines: Outline[][], layers: Layer[], form: Form) {
  const fields: Field[] = [];
  for (const layer of layers) {
    const artwork = (form === "blocks" && layer.blocky) || layer.draw;
    const shape = artwork
      ? readOutlines(`<svg xmlns="http://www.w3.org/2000/svg">${artwork}</svg>`).flat()
      : [layer.from ?? []].flat().flatMap((element) => outlines[element]);
    const radius = form === "tubes" ? 1.25 : layer.stroke;
    const grow = layer.grow ?? 1;
    const grid = gridAround(shape, radius ?? Math.max(grow, 0));
    const g = radius ? strokeField(grid, shape, radius) : solidField(grid, shape, layer.depth ?? 3, layer.round ?? 5, grow);
    const z = new Float32Array(g.length);
    if (form === "puffy") {
      for (let c = 0; c < z.length; c++) {
        const x = grid.x + (c % grid.n) * grid.step;
        const y = grid.y + Math.floor(c / grid.n) * grid.step;
        for (const base of layer.on ?? []) z[c] = Math.max(z[c], surfaceAt(fields[base], x, y));
        z[c] += layer.z ?? 0;
      }
    }
    fields.push({ ...grid, g, z });
  }
  return fields;
}

export function inflate(outlines: Outline[][], layers: Layer[], form: Exclude<Form, "blocks">) {
  return createFields(outlines, layers, form).map(mesh);
}

function heightAt({ g, x: left, y: top, step, n }: Field, x: number, y: number, spread: number) {
  let height = -Infinity;
  for (const dx of [-spread, 0, spread]) {
    for (const dy of [-spread, 0, spread]) {
      const u = (x + dx - left) / step;
      const v = (y + dy - top) / step;
      if (u >= 0 && v >= 0 && u <= n - 1 && v <= n - 1) height = Math.max(height, sample(g, n, u, v));
    }
  }
  return height;
}

export function buildBlocks(outlines: Outline[][], layers: Layer[]) {
  const fields = createFields(outlines, layers, "blocks");
  const claimed = new Set<string>();
  const tops: Map<string, number>[] = [];
  return layers.map((layer, index) => {
    const blocks: THREE.Vector3[] = [];
    const top = new Map<string, number>();
    const filled = new Set<string>();
    const bases = layer.on ?? [];
    const below = layers.flatMap((other, at) => (at < index && (bases.includes(at) || other.on?.some((base) => bases.includes(base))) ? [at] : []));
    for (let y = -4; y <= 28; y++) {
      for (let x = -4; x <= 28; x++) {
        const height = heightAt(fields[index], x, y, layer.draw ? 0.3 : 0);
        if (height <= 0) continue;
        const column = `${x},${y}`;
        if (layer.on) {
          if (!bases.some((base) => tops[base].has(column))) continue;
          const z = Math.max(...below.map((at) => tops[at].get(column) ?? -Infinity)) + 0.5;
          blocks.push(new THREE.Vector3(x - 12, 12 - y, z));
          top.set(column, z);
          continue;
        }
        const reach = Math.round(Math.sqrt(height) * 0.9);
        const middle = Math.round(layer.z ?? 0);
        for (let z = middle - reach; z <= middle + reach; z++) {
          const cell = `${column},${z}`;
          if (claimed.has(cell)) continue;
          filled.add(cell);
          top.set(column, Math.max(top.get(column) ?? -Infinity, z));
        }
      }
    }
    for (const cell of filled) {
      claimed.add(cell);
      const [x, y, z] = cell.split(",").map(Number);
      const hidden = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].every(([dx, dy, dz]) => filled.has(`${x + dx},${y + dy},${z + dz}`));
      if (!hidden) blocks.push(new THREE.Vector3(x - 12, 12 - y, z));
    }
    tops.push(top);
    return blocks;
  });
}
