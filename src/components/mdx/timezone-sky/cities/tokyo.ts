import type { Ctx, Pen, Piece, City } from "../kit";
import { W, H, B, rand, P, R, dot, glow, at, beacon, building, glassTower, haze, lattice, birds, lamps, headlights, front } from "../kit";

function blossom(c: Ctx, x: number, s: number, seed: number) {
  c.strokeStyle = "#4b3631";
  c.lineCap = "round";
  c.lineWidth = 1.8 * s;
  c.beginPath();
  c.moveTo(x, 0);
  c.lineTo(x, -8 * s);
  c.moveTo(x, -6 * s);
  c.lineTo(x - 6 * s, -13 * s);
  c.moveTo(x, -7 * s);
  c.lineTo(x + 7 * s, -14 * s);
  c.stroke();
  const pinks = ["#e88fab", "#f2a8bf", "#f7c3d3", "#fbd9e4"];
  for (let i = 0; i < 18; i++) {
    const a = rand(seed + i) * Math.PI * 2;
    const d = rand(seed + i + 30) * 8 * s;
    dot(c, pinks[Math.min(3, Math.floor(i / 4.5))], x + Math.cos(a) * d * 1.3, -15 * s + Math.sin(a) * d * 0.6, (2.6 + rand(seed + i + 60) * 2.2) * s);
  }
}

function petals(p: Pen, count: number) {
  const { c, l } = p;
  for (let i = 0; i < count; i++) {
    const speed = 0.5 + rand(i + 4);
    const x = (rand(i) * W + l.t * 0.011 * speed + Math.sin(l.t * 0.0015 + i) * 6 + W) % W;
    const y = (rand(i + 8) * H + l.t * 0.016 * speed) % H;
    c.save();
    c.translate(x, y);
    c.rotate(l.t * 0.002 * speed + i);
    c.fillStyle = i % 3 ? "#f7bfd0" : "#fbd9e4";
    c.beginPath();
    c.ellipse(0, 0, 1.4, 0.8, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
}

function viaduct(p: Pen) {
  const { c } = p;
  R(c, "#4a4d52", 0, 3, W, H - B - 3);
  R(c, "#5e7a4d", 0, 20, W, H - B - 20);
  for (let x = 10; x < W; x += 40) R(c, "#a8abb0", x, 3, 4, 18);
  R(c, "#c9ccd0", 0, -2, W, 5);
  R(c, "#9a9da2", 0, 2.4, W, 0.8);
  for (let x = 0; x < W; x += 9) R(c, "#7c7f84", x, -4.5, 0.5, 2.5);
  R(c, "#7c7f84", 0, -4.5, W, 0.4);
}

function shinkansen(p: Pen, x: number) {
  at(p, x, -2, () => {
    const { c, g, l } = p;
    const body = () => {
      c.beginPath();
      c.moveTo(0, -10);
      c.lineTo(118, -10);
      c.bezierCurveTo(140, -10, 148, -4, 152, -1);
      c.lineTo(152, 0);
      c.lineTo(0, 0);
      c.closePath();
    };
    body();
    c.fillStyle = "#f4f6f8";
    c.fill();
    c.save();
    body();
    c.clip();
    R(c, "#1f4fa0", 0, -3.4, 152, 1.4);
    R(c, "#1f4fa0", 0, -1.6, 152, 0.5);
    R(c, "#d2d7dc", 0, -0.8, 152, 0.8);
    c.restore();
    R(c, "#2d3a48", 0, -7.8, 116, 2);
    for (let i = 0; i < 116; i += 38) R(c, "#c4cad0", i, -10, 0.5, 10);
    P(c, "#2d3a48", [122, -9.6, 133, -8.4, 129.5, -6.6, 121.5, -7.2]);
    if (l.night > 0.05) {
      R(g, `rgba(255, 236, 190, ${l.night * 0.9})`, 0, -7.8, 116, 2);
      headlights(p, 151, -2);
    }
  });
}

const fuji: Piece = {
  x: 120,
  h: 118,
  draw(p) {
    const { c } = p;
    const rock = c.createLinearGradient(0, -118, 0, 0);
    rock.addColorStop(0, "#6b82a8");
    rock.addColorStop(1, "#a9b8cf");
    P(c, rock, [-10, 0, 96, -102, 108, -114, 120, -116, 132, -112, 144, -102, 250, 0]);
    P(c, "rgba(40, 50, 80, 0.18)", [120, -116, 132, -112, 144, -102, 250, 0, 140, 0]);
    P(c, "#f4f6fa", [96, -102, 108, -114, 120, -116, 132, -112, 144, -102, 139, -95, 133, -99, 127, -90, 121, -98, 114, -90, 108, -98, 101, -93]);
    P(c, "#dde3ee", [120, -116, 132, -112, 144, -102, 139, -95, 133, -99, 127, -90, 121, -98]);
  },
};

const pagoda: Piece = {
  x: 30,
  h: 106,
  draw(p) {
    const { c, g, l } = p;
    R(c, "#cfc8bb", -2, -4, 38, 4);
    for (let i = 0; i < 5; i++) {
      const base = -4 - i * 17;
      const bw = 18 - i * 2;
      const rw = 34 - i * 4;
      R(c, "#b8352b", 17 - bw / 2, base - 11, bw, 11);
      R(c, "#8e2a22", 17 + bw / 2 - 2.5, base - 11, 2.5, 11);
      R(c, "#3b3a40", 17 - bw / 2 + 2, base - 8, bw - 4, 0.6);
      c.fillStyle = "#35333a";
      c.beginPath();
      c.moveTo(17 - rw / 2, base - 13);
      c.quadraticCurveTo(17 - bw / 2, base - 13, 17 - bw / 2 + 1, base - 17);
      c.lineTo(17 + bw / 2 - 1, base - 17);
      c.quadraticCurveTo(17 + bw / 2, base - 13, 17 + rw / 2, base - 13);
      c.lineTo(17 + rw / 2 - 1, base - 11);
      c.lineTo(17 - rw / 2 + 1, base - 11);
      c.closePath();
      c.fill();
      R(c, "#4a4850", 17 - rw / 2 + 1, base - 11.6, rw - 2, 0.6);
      if (l.night > 0.05) glow(g, 17, base - 6, 7, "255, 170, 90", l.night * 0.6);
    }
    R(c, "#c9a24a", 16.4, -106, 1.2, 17);
    for (let k = 0; k < 5; k++) R(c, "#c9a24a", 15.2, -100 + k * 2.4, 3.6, 0.7);
  },
};

const torii: Piece = {
  x: 92,
  h: 42,
  draw(p) {
    const { c } = p;
    const red = "#d9412b";
    R(c, red, 5, -34, 2.6, 34);
    R(c, red, 22.4, -34, 2.6, 34);
    R(c, "#2c2a2e", 4.6, -2.4, 3.4, 2.4);
    R(c, "#2c2a2e", 22, -2.4, 3.4, 2.4);
    R(c, red, 1, -28, 28, 2.2);
    R(c, red, 0, -36, 30, 2.6);
    c.fillStyle = "#2c2a2e";
    c.beginPath();
    c.moveTo(-3.5, -42);
    c.quadraticCurveTo(15, -37.5, 33.5, -42);
    c.lineTo(33, -38.6);
    c.quadraticCurveTo(15, -35, -3, -38.6);
    c.closePath();
    c.fill();
    R(c, "#2c2a2e", 13.4, -36, 3.2, 8);
  },
};

function tokyoTowerPath(ctx: Ctx) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(12, -30, 15, -48);
  ctx.lineTo(29, -48);
  ctx.quadraticCurveTo(32, -30, 44, 0);
  ctx.lineTo(36, 0);
  ctx.quadraticCurveTo(22, -32, 8, 0);
  ctx.closePath();
  ctx.moveTo(15.5, -54);
  ctx.lineTo(28.5, -54);
  ctx.lineTo(25, -86);
  ctx.lineTo(19, -86);
  ctx.closePath();
  ctx.moveTo(19.6, -92);
  ctx.lineTo(24.4, -92);
  ctx.lineTo(22.6, -116);
  ctx.lineTo(21.4, -116);
  ctx.closePath();
}

const tokyoTower: Piece = {
  x: 236,
  h: 130,
  draw(p) {
    const { c, g, l } = p;
    const red = "#e0532d";
    lattice(c, red, () => tokyoTowerPath(c), 2.2);
    c.save();
    tokyoTowerPath(c);
    c.clip();
    for (const [y, h] of [[-30, 6], [-70, 5], [-104, 5]]) R(c, "rgba(245, 245, 240, 0.85)", -10, y, 64, h);
    c.restore();
    R(c, "#f2f2ee", 10, -54, 24, 6);
    R(c, red, 10, -54, 24, 1);
    R(c, "#f2f2ee", 17, -92, 10, 6);
    R(c, "#9b9ea3", 21.6, -130, 0.8, 14);
    if (l.night > 0.05) {
      tokyoTowerPath(g);
      g.fillStyle = `rgba(255, 130, 50, ${l.night * 0.75})`;
      g.fill();
      glow(g, 22, -60, 60, "255, 130, 50", l.night * 0.2);
    }
    beacon(p, 22, -130);
  },
};

function skytreePath(ctx: Ctx) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(8, -120);
  ctx.lineTo(14, -120);
  ctx.lineTo(22, 0);
  ctx.closePath();
  ctx.moveTo(9.4, -127);
  ctx.lineTo(12.6, -127);
  ctx.lineTo(12.2, -152);
  ctx.lineTo(9.8, -152);
  ctx.closePath();
}

const skytree: Piece = {
  x: 300,
  h: 190,
  draw(p) {
    const { c, g, l } = p;
    const white = "#e4eaef";
    lattice(c, white, () => skytreePath(c), 2);
    R(c, "#3c4b5a", 6.4, -127, 9.2, 7);
    R(c, white, 6, -128, 10, 1);
    R(c, "#3c4b5a", 8.6, -157, 4.8, 5);
    P(c, white, [10.2, -157, 11, -190, 11.8, -157]);
    if (l.night > 0.05) {
      skytreePath(g);
      g.fillStyle = `rgba(130, 190, 255, ${l.night * 0.55})`;
      g.fill();
      R(g, `rgba(255, 230, 190, ${l.night})`, 6.4, -127, 9.2, 7);
      R(g, `rgba(255, 230, 190, ${l.night})`, 8.6, -157, 4.8, 5);
    }
    beacon(p, 11, -190);
  },
};

export const tokyo: City = {
  name: "Tokyo",
  short: "Tokyo",
  zone: "Asia/Tokyo",
  pieces: [
    fuji,
    haze(31, "#c3ccd8", 18, 58),
    pagoda,
    torii,
    building(130, 26, 70, "#d8dadd", "#4d5660", 31, "ac"),
    glassTower(154, 22, 112, "#8fa9c3", 32, "antenna"),
    building(178, 28, 84, "#e3e1dc", "#4d5660", 33),
    building(206, 26, 60, "#c9ccd1", "#4d5660", 34, "ac"),
    tokyoTower,
    building(278, 22, 88, "#dad6cf", "#4d5660", 35),
    skytree,
    glassTower(322, 22, 98, "#9eb4c9", 36),
    building(342, 22, 60, "#d4d0c8", "#4d5660", 37),
    front((c) => [12, 74, 124, 214, 292, 350].forEach((x, i) => blossom(c, x, 1 + rand(i + 2) * 0.3, i * 17))),
  ],
  ground(p) {
    viaduct(p);
    lamps(p, [40, 160, 280], 20, 10);
    const x = ((p.l.t * 0.09) % 1600) - 400;
    if (x > -160 && x < W + 10) shinkansen(p, x);
  },
  air(p) {
    petals(p, 26);
    birds(p, "#3b3f4a", 34, 4, 0.014, 6);
  },
};
