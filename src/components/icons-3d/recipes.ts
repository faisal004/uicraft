import {
  Bell,
  Camera,
  Cloud,
  Gift,
  Heart,
  House,
  Key,
  Lock,
  type LucideIcon,
  Mail,
  MessageCircle,
  Music,
  Rocket,
  Star,
  Sun,
  Umbrella,
  Zap,
} from "lucide-react";

export type Pose = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number };

export type Layer = {
  from?: number | number[];
  draw?: string;
  blocky?: string;
  color: string;
  stroke?: number;
  depth?: number;
  round?: number;
  grow?: number;
  on?: number[];
  z?: number;
  gloss?: boolean;
  pivot?: [number, number];
  move?: (t: number) => Pose;
};

export type Recipe = { name: string; Icon: LucideIcon; layers: Layer[]; move?: (t: number) => Pose; pivot?: [number, number] };

export const REACTION_SECONDS = 1.6;

export const chalk = "#f6f3ee";
export const ink = "#2a2d42";

const color = {
  tomato: "#f4452b",
  butter: "#ffb800",
  sky: "#2f95f5",
  mint: "#0fb57c",
  pink: "#ff6fa8",
  grape: "#7657f0",
  chalk,
  ink,
};

const wobble = (t: number, speed: number, decay = 3) => Math.sin(t * speed) * Math.exp(-t * decay);
const lift = (t: number, start: number, end: number) => (t <= start || t >= end ? 0 : Math.sin(((t - start) / (end - start)) * Math.PI) ** 2);
const hop = (t: number, height = 2.4): Pose => {
  const squash = lift(t, 0, 0.22) * 0.12 + lift(t, 0.62, 0.9) * 0.1;
  return { y: lift(t, 0.14, 0.7) * height, sx: 1 + squash, sy: 1 - squash };
};

const dot = (x: number, y: number, radius: number) => `<circle cx="${x}" cy="${y}" r="${radius}"/>`;
const line = (d: string) => `<path d="${d}"/>`;

const face = (x: number, y: number, on: number[], spread = 1): Layer[] => [
  ...[-2 * spread, 2 * spread].map((side): Layer => ({
    draw: dot(x + side, y, 0.5),
    blocky: dot(Math.round(x) + Math.sign(side) * 2, Math.round(y) - 1, 0.1),
    color: color.ink,
    depth: 0.45,
    round: 0.8,
    grow: 0.15,
    on,
    gloss: true,
    pivot: [x + side, y],
    move: (t) => ({ sy: 1 - (lift(t, 0.15, 0.4) + lift(t, 0.5, 0.75)) * 0.9 }),
  })),
  { draw: line(`M${x - 0.9} ${y + 1.1}q0.9 1.1 1.8 0`), blocky: line(`M${Math.round(x) - 1} ${Math.round(y) + 1}h2`), color: color.ink, stroke: 0.27, on },
  ...[-3.5 * spread, 3.5 * spread].map((side): Layer => ({ draw: dot(x + side, y + 1.3, 0.55), blocky: dot(Math.round(x) + Math.sign(side) * 3, Math.round(y) + 1, 0.1), color: color.pink, depth: 0.2, round: 0.7, grow: 0.1, on })),
];

export const recipes: Recipe[] = [
  {
    name: "Bell",
    Icon: Bell,
    pivot: [12, 2],
    move: (t) => ({ rz: wobble(t, 13, 2.4) * 0.38 }),
    layers: [
      { from: 0, color: color.tomato, depth: 1.9, round: 1.9, grow: 1.35, pivot: [12, 4], move: (t) => ({ rz: wobble(Math.max(0, t - 0.09), 13, 2) * -0.3 }) },
      { from: 1, color: color.butter, depth: 4.6, round: 6.5 },
      { draw: line("M5.4 13.6Q12 14.8 18.6 13.6"), color: color.tomato, stroke: 0.6, on: [1], z: -0.15 },
      { draw: dot(12, 0.4, 1.2), color: color.butter, stroke: 0.65 },
    ],
  },
  {
    name: "Lock",
    Icon: Lock,
    pivot: [12, 22],
    move: (t) => hop(t, 1.2),
    layers: [
      { from: 1, color: color.chalk, stroke: 1.5, gloss: true, pivot: [17, 11], move: (t) => ({ y: lift(t, 0.1, 1.4) * 2.6, ry: lift(t, 0.25, 1.35) * 0.7 }) },
      { from: 0, color: color.grape, depth: 3.8, round: 4.5 },
      { draw: dot(12, 15.4, 1.25), blocky: line("M11 14h2v2h-2z"), color: color.ink, depth: 0.35, round: 0.8, grow: 0.2, on: [1] },
      { draw: line("M12 15.6L11.3 18.6L12.7 18.6Z"), blocky: line("M12 17v2"), color: color.ink, depth: 0.35, round: 0.8, grow: 0.3, on: [1] },
    ],
  },
  {
    name: "Mail",
    Icon: Mail,
    pivot: [12, 20],
    move: (t) => hop(t, 1.6),
    layers: [
      { from: 1, color: color.sky, depth: 2.8, round: 3.6 },
      { from: 0, color: color.chalk, depth: 0.75, round: 1.4, grow: 0.7, on: [0], z: 0.05, pivot: [12, 7], move: (t) => ({ rx: lift(t, 0.2, 1.4) * -1.1 }) },
      { draw: line("M12 14.3L10.3 12.6A1.1 1.1 0 0 1 12 11.2A1.1 1.1 0 0 1 13.7 12.6Z"), color: color.tomato, depth: 0.7, round: 1.4, grow: 0.45, on: [0], z: 0.7, gloss: true, pivot: [12, 7], move: (t) => ({ rx: lift(t, 0.2, 1.4) * -1.1 }) },
    ],
  },
  {
    name: "Heart",
    Icon: Heart,
    pivot: [12, 14],
    move: (t) => {
      const beat = lift(t, 0, 0.28) * 0.14 + lift(t, 0.26, 0.56) * 0.2 + lift(t, 0.85, 1.1) * 0.08;
      return { sx: 1 + beat, sy: 1 + beat * 0.7 };
    },
    layers: [
      { from: 0, color: color.tomato, depth: 4.8, round: 7.5, gloss: true },
      { draw: line("M12.6 14.2L17.4 9.4"), color: color.butter, depth: 0.45, round: 0.7, grow: 1.35, on: [0] },
      { draw: line("M14.3 12.5L15.7 11.1"), color: color.chalk, depth: 0.4, round: 0.6, grow: 0.85, on: [0], z: 0.25 },
    ],
  },
  {
    name: "Cloud",
    Icon: Cloud,
    pivot: [12, 19],
    move: (t) => ({ sx: 1 + wobble(t, 15) * 0.14, sy: 1 - wobble(t, 15) * 0.14, x: wobble(t, 7, 2) * 0.8 }),
    layers: [
      { from: 0, color: color.chalk, depth: 4.6, round: 6 },
      ...face(11.2, 12.4, [0]),
      ...[7, 12, 17].map((x, index): Layer => ({
        draw: line(`M${x} ${21.6 + (index % 2) * 0.9}q-1 1.5 0 1.9q1 -0.4 0 -1.9z`),
        color: color.sky,
        depth: 0.8,
        round: 1,
        grow: 0.35,
        gloss: true,
        pivot: [x, 22.5],
        move: (t) => {
          const fall = lift(t, 0.1 + index * 0.12, 1.1 + index * 0.12);
          return { y: fall * -2.2, sy: 1 + fall * 0.5 };
        },
      })),
    ],
  },
  {
    name: "Star",
    Icon: Star,
    pivot: [12, 12.5],
    move: (t) => ({ ry: (1 - (1 - Math.min(t / 1.3, 1)) ** 4) * Math.PI * 2, y: lift(t, 0, 0.7) * 1.6 }),
    layers: [{ from: 0, color: color.butter, depth: 4, round: 6 }, ...face(12, 11.6, [0])],
  },
  {
    name: "Camera",
    Icon: Camera,
    pivot: [12, 20],
    move: (t) => ({ rx: lift(t, 0, 0.4) * 0.12, sy: 1 - lift(t, 0, 0.3) * 0.08 }),
    layers: [
      { from: 0, color: color.mint, depth: 3, round: 4 },
      { from: 1, color: color.chalk, depth: 1.6, round: 1.4, grow: 1.5, on: [0], pivot: [12, 13], move: (t) => ({ z: lift(t, 0.1, 1) * 1.4 }) },
      { from: 1, color: color.ink, depth: 1.5, round: 2.6, grow: -0.1, on: [0], z: 1, gloss: true, pivot: [12, 13], move: (t) => ({ z: lift(t, 0.1, 1) * 1.4, sx: 1 - lift(t, 0.1, 0.5) * 0.35, sy: 1 - lift(t, 0.1, 0.5) * 0.35 }) },
      { draw: dot(11.1, 12, 0.35), color: color.chalk, depth: 0.25, round: 0.6, grow: 0.15, on: [2], pivot: [12, 13], move: (t) => ({ z: lift(t, 0.1, 1) * 1.4 }) },
      { draw: dot(18.8, 10.1, 0.6), color: color.butter, depth: 0.6, round: 0.9, grow: 0.3, on: [0], gloss: true, pivot: [18.8, 10.1], move: (t) => ({ sx: 1 + lift(t, 0.1, 0.5) * 0.7, sy: 1 + lift(t, 0.1, 0.5) * 0.7 }) },
      { draw: line("M4.8 5.6h2"), color: color.tomato, stroke: 1.05, pivot: [5.5, 6], move: (t) => ({ y: lift(t, 0, 0.35) * -0.7 }) },
    ],
  },
  {
    name: "Gift",
    Icon: Gift,
    pivot: [12, 21],
    move: (t) => ({ rz: wobble(t, 24, 4) * 0.08 }),
    layers: [
      { from: 1, color: color.pink, depth: 4.2, round: 3.4 },
      { from: 3, color: color.pink, depth: 5, round: 2, grow: 1.1, pivot: [21, 11], move: (t) => ({ y: lift(t, 0.25, 1.3) * 2.6, rz: lift(t, 0.25, 1.3) * -0.22 }) },
      { from: 0, color: color.tomato, stroke: 1.2, on: [0], z: -0.3 },
      { draw: line("M12 7v4"), color: color.tomato, stroke: 1.2, on: [1], z: -0.3, pivot: [21, 11], move: (t) => ({ y: lift(t, 0.25, 1.3) * 2.6, rz: lift(t, 0.25, 1.3) * -0.22 }) },
      ...[[7, 14.4], [8.6, 18.6], [16.2, 14.9], [17.6, 18.9]].map(([x, y]): Layer => ({ draw: dot(x, y, 0.55), blocky: dot(Math.round(x), Math.round(y), 0.1), color: color.chalk, depth: 0.25, round: 0.6, grow: 0.15, on: [0] })),
      { from: 2, color: color.tomato, stroke: 1.35, pivot: [21, 11], move: (t) => ({ y: lift(t, 0.25, 1.3) * 2.6, rz: lift(t, 0.25, 1.3) * -0.22 }) },
    ],
  },
  {
    name: "Key",
    Icon: Key,
    pivot: [12, 12],
    move: (t) => ({ rx: lift(t, 0.05, 1.3) * 1.1, rz: wobble(t, 9, 3) * 0.2 }),
    layers: [
      { from: [0, 1, 2], color: color.butter, stroke: 1.65, gloss: true },
      { draw: line("M10.7 12.3L11.3 11.7"), color: color.tomato, stroke: 2.15 },
      { draw: line("M15.5 10.4L12.9 7.8A1.7 1.7 0 0 1 15.5 5.6A1.7 1.7 0 0 1 18.1 7.8Z"), color: color.pink, depth: 1.5, round: 2.2, grow: 0.5, gloss: true, pivot: [15.5, 7.5], move: (t) => ({ ry: (1 - (1 - Math.min(t / 1.3, 1)) ** 3) * Math.PI * 2 }) },
    ],
  },
  {
    name: "Rocket",
    Icon: Rocket,
    pivot: [12, 12],
    move: (t) => ({ x: lift(t, 0.2, 1.5) * 3 + Math.sin(t * 60) * 0.12 * lift(t, 0, 0.6), y: lift(t, 0.2, 1.5) * 3 }),
    layers: [
      { from: 1, color: color.butter, depth: 2, round: 2.6, pivot: [8, 16], move: (t) => ({ sx: 1 + lift(t, 0.1, 1.5) * (0.4 + Math.sin(t * 40) * 0.12), sy: 1 + lift(t, 0.1, 1.5) * (0.4 + Math.sin(t * 40) * 0.12) }) },
      { from: 0, color: color.tomato, depth: 1.5, round: 2, grow: 0.8 },
      { from: 3, color: color.tomato, depth: 1.5, round: 2, grow: 0.8 },
      { from: 2, color: color.chalk, depth: 3.6, round: 4.6 },
      { draw: dot(15.4, 8.6, 1.5), color: color.butter, depth: 0.7, round: 0.8, grow: 0.6, on: [3] },
      { draw: dot(15.4, 8.6, 1.1), color: color.sky, depth: 0.7, round: 1.4, grow: 0.2, on: [3], z: 0.35, gloss: true },
    ],
  },
  {
    name: "Message",
    Icon: MessageCircle,
    pivot: [4, 21],
    move: (t) => ({ rz: wobble(t, 12) * 0.2, sx: 1 + wobble(t, 17, 4) * 0.12, sy: 1 + wobble(t, 17, 4) * 0.12 }),
    layers: [
      { from: 0, color: color.mint, depth: 4.4, round: 7 },
      ...[7.8, 12, 16.2].map((x, index): Layer => ({
        draw: dot(x, 12, 0.9),
        blocky: line(`M${7 + index * 4} 11h1v1h-1z`),
        color: color.chalk,
        depth: 0.9,
        round: 1.3,
        grow: 0.4,
        on: [0],
        pivot: [x, 12],
        move: (t) => ({ y: (lift(t, 0.1 + index * 0.13, 0.5 + index * 0.13) + lift(t, 0.75 + index * 0.13, 1.15 + index * 0.13)) * 1.9 }),
      })),
    ],
  },
  {
    name: "Zap",
    Icon: Zap,
    pivot: [12, 12],
    move: (t) => ({ x: Math.sin(t * 70) * Math.exp(-t * 4) * 0.7, rz: Math.sin(t * 55) * Math.exp(-t * 4) * 0.1, sy: 1 + lift(t, 0, 0.35) * 0.18 }),
    layers: [
      { from: 0, color: color.grape, depth: 3.4, round: 4 },
      ...["M3.2 5.6L5 7.2", "M2 10.2L3.6 10.4", "M20.8 18.4L19 16.8", "M22 13.8L20.4 13.6"].map((d, index): Layer => ({
        draw: line(d),
        color: color.butter,
        stroke: 0.6,
        pivot: [12, 12],
        move: (t) => {
          const burst = lift(t, 0.05 + index * 0.05, 0.7 + index * 0.05) * 0.35;
          return { sx: 1 + burst, sy: 1 + burst };
        },
      })),
    ],
  },
  {
    name: "House",
    Icon: House,
    pivot: [12, 21],
    move: (t) => hop(t),
    layers: [
      { from: 1, color: color.pink, depth: 4, round: 4.5 },
      { from: 0, color: color.ink, depth: 0.8, round: 1.2, grow: 0.1, on: [0] },
      { draw: dot(13.2, 17, 0.25), color: color.butter, depth: 0.45, round: 0.5, grow: 0.2, on: [1], gloss: true },
      { draw: dot(12, 8.4, 1), color: color.butter, depth: 0.5, round: 0.8, grow: 0.4, on: [0], gloss: true },
      { draw: line("M17.4 4.2v3.4"), color: color.tomato, stroke: 1.35, z: -1 },
      ...[0, 1].map((index): Layer => ({
        draw: dot(18 + index * 1.4, 1.2 - index * 2, 0.6 + index * 0.25),
        color: color.chalk,
        depth: 0.9 + index * 0.3,
        round: 1.1 + index * 0.3,
        grow: 0.3,
        z: -1,
        pivot: [18 + index * 1.4, 1.2 - index * 2],
        move: (t) => ({ y: lift(t, 0.1 + index * 0.15, 1.3 + index * 0.15) * 1.2, sx: 1 + lift(t, 0.1, 1.4) * 0.35, sy: 1 + lift(t, 0.1, 1.4) * 0.35 }),
      })),
    ],
  },
  {
    name: "Sun",
    Icon: Sun,
    pivot: [12, 12],
    layers: [
      { from: 0, color: color.butter, depth: 4.4, round: 5.4, grow: 1.4, pivot: [12, 12], move: (t) => ({ sx: 1 + wobble(t, 14) * 0.12, sy: 1 + wobble(t, 14) * 0.12 }) },
      { from: [1, 2, 3, 4, 5, 6, 7, 8], color: color.tomato, stroke: 1.35, pivot: [12, 12], move: (t) => ({ rz: -(1 - (1 - Math.min(t / 1.4, 1)) ** 3) * Math.PI * 0.5 }) },
      ...face(12.3, 11.4, [0], 0.78),
    ],
  },
  {
    name: "Music",
    Icon: Music,
    pivot: [12, 20],
    move: (t) => ({ rz: wobble(t, 10, 2) * 0.22, y: Math.abs(wobble(t, 10, 2)) * 2 }),
    layers: [
      { from: 0, color: color.sky, stroke: 1.3 },
      { from: [1, 2], color: color.sky, depth: 3, round: 4, grow: 1.5 },
      ...[[6, 18], [18, 16]].flatMap(([x, y]) =>
        [-1.1, 1.1].map((side): Layer => ({ draw: dot(x + side, y - 0.2, 0.35), blocky: dot(x + Math.sign(side), y, 0.1), color: color.ink, depth: 0.4, round: 0.6, grow: 0.15, on: [1], gloss: true, pivot: [x + side, y - 0.2], move: (t) => ({ sy: 1 - lift(t, 0.2, 0.45) * 0.9 }) })),
      ),
      ...[[6, 18], [18, 16]].map(([x, y]): Layer => ({ draw: line(`M${x - 0.5} ${y + 0.8}q0.5 0.6 1 0`), blocky: dot(x, y + 1, 0.1), color: color.ink, stroke: 0.22, on: [1] })),
    ],
  },
  {
    name: "Umbrella",
    Icon: Umbrella,
    pivot: [12, 20],
    move: (t) => ({ y: lift(t, 0.1, 1.5) * 2.4, rz: Math.sin(t * 5) * lift(t, 0, 1.6) * 0.16 }),
    layers: [
      { from: 0, color: color.ink, stroke: 1.2 },
      { from: 1, color: color.ink, stroke: 1.2 },
      { from: 2, color: color.tomato, depth: 5, round: 7, pivot: [12, 13], move: (t) => ({ sx: 1 + wobble(t, 14) * 0.1, sy: 1 - wobble(t, 14) * 0.14 }) },
      ...["M11 4.2Q8.2 7.5 7.6 12.8", "M13 4.2Q15.8 7.5 16.4 12.8"].map((d): Layer => ({ draw: line(d), color: color.chalk, stroke: 0.5, on: [2], z: -0.15, pivot: [12, 13], move: (t) => ({ sx: 1 + wobble(t, 14) * 0.1, sy: 1 - wobble(t, 14) * 0.14 }) })),
    ],
  },
];
