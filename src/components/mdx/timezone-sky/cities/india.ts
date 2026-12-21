import type { Ctx, Pen, Piece, City } from "../kit";
import { W, B, dark, light, P, R, dot, glow, at, building, haze, birds, lamps, lanes, headlights, taillight, wheels, taxi, car, road, tree, palm, front } from "../kit";

function rickshaw(p: Pen, x: number, y: number, dir: number) {
  at(p, x, y, () => {
    const { c } = p;
    c.fillStyle = "#f4c51b";
    c.beginPath();
    c.moveTo(1, -6.5);
    c.quadraticCurveTo(2, -10.5, 8, -10.5);
    c.lineTo(13.5, -10.5);
    c.lineTo(14.6, -4.5);
    c.lineTo(14, -1.2);
    c.lineTo(1, -1.2);
    c.closePath();
    c.fill();
    R(c, "#2a7a3e", 1, -5.2, 13.6, 4);
    P(c, "#34404c", [5.5, -9.6, 12.8, -9.6, 13.6, -5.6, 5.5, -5.6]);
    R(c, "#1f1f1f", 0.5, -10.8, 13.6, 0.7);
    wheels(c, [3.5, 12.8], 1.5);
    headlights(p, 14.6, -3.5);
    taillight(p, 0.8, -3.5);
  }, dir);
}

function kite(p: Pen, x: number, y: number, color: string, seed: number) {
  const { c, l } = p;
  const kx = x + Math.sin(l.t * 0.0016 + seed) * 3;
  const ky = y + Math.cos(l.t * 0.0013 + seed) * 2;
  c.strokeStyle = "rgba(60, 60, 60, 0.4)";
  c.lineWidth = 0.3;
  c.beginPath();
  c.moveTo(kx, ky + 4);
  c.quadraticCurveTo(kx - 10, ky + 40, kx - 18, B);
  c.stroke();
  c.save();
  c.translate(kx, ky);
  c.rotate(Math.sin(l.t * 0.002 + seed) * 0.15);
  P(c, color, [0, -4.5, 3.6, 0, 0, 4.5, -3.6, 0]);
  P(c, dark(color, 0.2), [0, -4.5, 3.6, 0, 0, 0]);
  c.restore();
}

function domePath(ctx: Ctx) {
  ctx.beginPath();
  ctx.moveTo(22, -70);
  ctx.bezierCurveTo(14, -86, 22, -106, 37, -112);
  ctx.bezierCurveTo(52, -106, 60, -86, 52, -70);
  ctx.closePath();
}

function arch(c: Ctx, color: string, x: number, bottom: number, w: number, top: number) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, bottom);
  c.lineTo(x, top + w * 0.6);
  c.quadraticCurveTo(x + w / 2, top - w * 0.3, x + w, top + w * 0.6);
  c.lineTo(x + w, bottom);
  c.closePath();
  c.fill();
}

const taj: Piece = {
  x: 150,
  h: 132,
  draw(p) {
    const { c, g, l } = p;
    const marble = "#f3efe6";
    const shade = "#d8d1c3";
    R(c, "#c9b79a", -14, -6, 102, 6);
    R(c, marble, 4, -52, 66, 46);
    R(c, shade, 60, -52, 10, 46);
    R(c, marble, 25, -62, 24, 56);
    arch(c, "#c4b9a5", 29, -6, 16, -50);
    arch(c, "#8f8270", 31.5, -6, 11, -46);
    for (const sx of [8, 54]) for (const sy of [-20, -40]) arch(c, "#c4b9a5", sx, sy + 13, 10, sy);
    R(c, marble, 22, -70, 30, 8);
    const dome = c.createLinearGradient(18, 0, 56, 0);
    dome.addColorStop(0, "#ffffff");
    dome.addColorStop(1, "#d6cebd");
    domePath(c);
    c.fillStyle = dome;
    c.fill();
    R(c, "#c9a24a", 36.4, -124, 1.2, 12);
    dot(c, "#c9a24a", 37, -116, 1.3);
    for (const sx of [12, 62]) {
      R(c, marble, sx - 4, -64, 8, 12);
      c.fillStyle = marble;
      c.beginPath();
      c.ellipse(sx, -64, 5, 6, 0, Math.PI, 0);
      c.fill();
      R(c, "#c9a24a", sx - 0.3, -74, 0.6, 4);
    }
    for (const mx of [-10, 84]) {
      R(c, marble, mx - 2.4, -84, 4.8, 78);
      R(c, shade, mx + 0.8, -84, 1.6, 78);
      for (const y of [-30, -54, -78]) R(c, "#d2cab9", mx - 3.4, y, 6.8, 1.4);
      c.fillStyle = marble;
      c.beginPath();
      c.ellipse(mx, -86, 3.6, 4, 0, Math.PI, 0);
      c.fill();
      R(c, "#c9a24a", mx - 0.3, -94, 0.6, 4);
    }
    if (l.night > 0.05) {
      glow(g, 37, -60, 80, "255, 220, 170", l.night * 0.28);
      domePath(g);
      g.fillStyle = `rgba(255, 236, 210, ${l.night * 0.35})`;
      g.fill();
    }
  },
};

const gateway: Piece = {
  x: 18,
  h: 76,
  draw(p) {
    const { c, g, l } = p;
    const basalt = "#d8b98c";
    const shade = "#b8976a";
    R(c, basalt, 0, -52, 62, 52);
    R(c, shade, 54, -52, 8, 52);
    arch(c, "#5a4636", 22, 0, 18, -40);
    for (const sx of [5, 47]) arch(c, "#6b5442", sx, -6, 10, -26);
    R(c, dark(basalt, 0.15), 0, -40, 62, 1);
    for (let i = 0; i < 12; i++) R(c, dark(basalt, 0.1), 2 + i * 5, -50, 2.4, 8);
    for (const tx of [0, 50]) {
      R(c, basalt, tx, -66, 12, 14);
      R(c, shade, tx + 9, -66, 3, 14);
      c.fillStyle = basalt;
      c.beginPath();
      c.ellipse(tx + 6, -66, 6, 7, 0, Math.PI, 0);
      c.fill();
      R(c, shade, tx + 5.6, -76, 0.8, 4);
    }
    for (let i = 0; i < 5; i++) {
      c.fillStyle = basalt;
      c.beginPath();
      c.ellipse(15 + i * 8, -52, 3, 3.6, 0, Math.PI, 0);
      c.fill();
    }
    if (l.night > 0.05) glow(g, 31, -36, 50, "255, 200, 130", l.night * 0.35);
  },
};

const indiaGate: Piece = {
  x: 296,
  h: 70,
  draw(p) {
    const { c, g, l } = p;
    const stone = "#c99a6b";
    R(c, stone, 0, -58, 34, 58);
    R(c, dark(stone, 0.15), 28, -58, 6, 58);
    arch(c, "#4e3b2e", 10, 0, 14, -40);
    R(c, light(stone, 0.1), -1, -48, 36, 2);
    R(c, light(stone, 0.1), 3, -64, 28, 6);
    c.fillStyle = stone;
    c.beginPath();
    c.ellipse(17, -64, 7, 5, 0, Math.PI, 0);
    c.fill();
    if (l.night > 0.05) glow(g, 17, -30, 36, "255, 190, 120", l.night * 0.4);
  },
};

export const india: City = {
  name: "India",
  short: "India",
  zone: "Asia/Kolkata",
  pieces: [
    haze(41, "#d6c9b5", 18, 50),
    gateway,
    building(84, 22, 48, "#e0c9a3", "#5a4d3f", 41, "ac"),
    building(104, 20, 64, "#d9b48a", "#5a4d3f", 42),
    taj,
    building(258, 22, 58, "#e3cfae", "#5a4d3f", 43, "water"),
    building(278, 18, 44, "#cf9f78", "#5a4d3f", 44),
    indiaGate,
    building(332, 28, 52, "#dcc3a0", "#5a4d3f", 45, "ac"),
    front((c) => [6, 96, 132, 248, 288, 352].forEach((x, i) => (i % 2 ? palm(c, x, 0.85, i * 5) : tree(c, x, 1, "#4f7f3a", i * 11)))),
  ],
  ground(p) {
    const { l } = p;
    R(p.c, "#c9b28c", 0, 0, W, 4);
    road(p, 4, 30, "#efe7d2");
    lamps(p, [60, 180, 300], 2, 14);
    rickshaw(p, W - lanes(l.t, 0.03, 0), 16, -1);
    rickshaw(p, W - lanes(l.t, 0.03, 160), 16, -1);
    car(p, W - lanes(l.t, 0.03, 80), 16, -1, "#e9e6df");
    rickshaw(p, lanes(l.t, 0.04, 60), 30, 1);
    taxi(p, lanes(l.t, 0.04, 200), 30, 1, "#2b2b2b");
    rickshaw(p, lanes(l.t, 0.04, 300), 30, 1);
  },
  air(p) {
    const { c, l } = p;
    if (l.day > 0.2) {
      const before = c.globalAlpha;
      c.globalAlpha = before * l.day;
      kite(p, 70, 52, "#e2483d", 1);
      kite(p, 236, 38, "#f5a623", 2);
      kite(p, 318, 62, "#7b3fb5", 3);
      c.globalAlpha = before;
    }
    birds(p, "#3b352f", 30, 6, 0.016, 5);
  },
};
