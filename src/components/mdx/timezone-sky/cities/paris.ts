import type { Ctx, Piece, City } from "../kit";
import { W, rand, dark, light, P, R, dot, glow, windows, beacon, haze, lattice, birds, lanes, car, boat, water, road, tree, front } from "../kit";

function haus(x: number, w: number, h: number, seed: number): Piece {
  return {
    x,
    h,
    draw(p) {
      const { c } = p;
      const facade = rand(seed) > 0.5 ? "#e8dcc3" : "#dfd0b3";
      R(c, facade, 0, -(h - 9), w, h - 9);
      R(c, dark(facade, 0.14), w - 2.2, -(h - 9), 2.2, h - 9);
      R(c, "#8a7c68", 0, -8, w, 8);
      R(c, "#2f363e", 1.5, -6.5, w - 3, 5);
      const awning = ["#8b2f2f", "#2f5640", "#243a5c", "#7a5a24"][Math.floor(rand(seed + 1) * 4)];
      for (let i = 0; i < w - 6; i += 6) P(c, awning, [1.5 + i, -8, 6.5 + i, -8, 7 + i, -5.6, 1 + i, -5.6]);
      windows(p, 1.4, -(h - 11), w - 4.4, h - 21, { cw: 2.2, ch: 4.4, gx: 2.3, gy: 2.8, glass: "#5a6570", seed, density: 0.5 });
      R(c, "#33312e", 0, -16, w, 0.7);
      R(c, "#33312e", 0, -(h - 14), w, 0.7);
      R(c, dark(facade, 0.3), -0.4, -(h - 9), w + 0.8, 1);
      P(c, "#7b8898", [0, -(h - 9), 3, -h, w - 3, -h, w, -(h - 9)]);
      for (let i = 4; i < w - 4; i += 6) {
        R(c, "#e4d8bf", i, -(h - 4.5), 2.4, 3.4);
        P(c, "#6c7887", [i - 0.4, -(h - 4.5), i + 1.2, -(h - 2.5), i + 2.8, -(h - 4.5)]);
      }
      R(c, "#b46a4d", 4, -h - 3, 2.6, 3);
      R(c, "#b46a4d", w - 8, -h - 3.5, 2.6, 3.5);
    },
  };
}

function eiffelPath(ctx: Ctx) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(15, -42, 20, -62);
  ctx.lineTo(40, -62);
  ctx.quadraticCurveTo(45, -42, 60, 0);
  ctx.lineTo(50, 0);
  ctx.quadraticCurveTo(30, -48, 10, 0);
  ctx.closePath();
  ctx.moveTo(20.5, -66);
  ctx.lineTo(39.5, -66);
  ctx.lineTo(35.5, -112);
  ctx.lineTo(24.5, -112);
  ctx.closePath();
  ctx.moveTo(25.5, -116);
  ctx.lineTo(34.5, -116);
  ctx.lineTo(31, -164);
  ctx.lineTo(29, -164);
  ctx.closePath();
}

const eiffel: Piece = {
  x: 118,
  h: 180,
  draw(p) {
    const { c, g, l } = p;
    const iron = "#7c5c45";
    lattice(c, iron, () => eiffelPath(c));
    R(c, iron, 15, -66, 30, 4);
    R(c, light(iron, 0.15), 15, -66, 30, 0.8);
    R(c, iron, 22, -116, 16, 4);
    R(c, iron, 28, -170, 4, 7);
    R(c, iron, 29.6, -180, 0.8, 10);
    if (l.night > 0.05) {
      eiffelPath(g);
      g.fillStyle = `rgba(255, 190, 80, ${l.night * 0.55})`;
      g.fill();
      R(g, `rgba(255, 200, 100, ${l.night * 0.8})`, 15, -66, 30, 4);
      R(g, `rgba(255, 200, 100, ${l.night * 0.8})`, 22, -116, 16, 4);
      glow(g, 30, -90, 60, "255, 180, 80", l.night * 0.18);
      if (Math.floor(l.t / 5000) % 2 === 0) {
        for (let i = 0; i < 70; i++) {
          const y = -rand(i * 3.1) * 164;
          const span = 60 * Math.pow(1 + y / 180, 2.4);
          const x = 30 + (rand(i * 7.7) - 0.5) * span * 0.9;
          if (rand(i + Math.floor(l.t / 80)) > 0.5) dot(g, `rgba(255, 250, 225, ${l.night})`, x, y, 0.7);
        }
      }
      const a = l.t * 0.0007;
      for (const k of [0, Math.PI]) {
        const reach = Math.cos(a + k) * 240;
        if (Math.abs(reach) < 1) continue;
        const beam = g.createLinearGradient(30, 0, 30 + reach, 0);
        beam.addColorStop(0, `rgba(255, 240, 200, ${l.night * 0.22})`);
        beam.addColorStop(1, "rgba(255, 240, 200, 0)");
        P(g, beam, [30, -172, 30 + reach, -176 - Math.abs(reach) * 0.03, 30 + reach, -168 + Math.abs(reach) * 0.03]);
      }
    }
    beacon(p, 30, -180);
  },
};

const invalides: Piece = {
  x: 266,
  h: 96,
  draw(p) {
    const { c, g, l } = p;
    const stone = "#e3d6bc";
    R(c, stone, 0, -32, 44, 32);
    R(c, dark(stone, 0.12), 38, -32, 6, 32);
    for (let i = 0; i < 11; i++) R(c, dark(stone, 0.2), 2 + i * 3.8, -30, 0.8, 22);
    P(c, stone, [14, -32, 22, -40, 30, -32]);
    R(c, stone, 12, -54, 20, 22);
    for (let i = 0; i < 7; i++) R(c, dark(stone, 0.22), 13.5 + i * 2.8, -52, 0.7, 18);
    const gold = c.createLinearGradient(10, 0, 34, 0);
    gold.addColorStop(0, "#f1d27a");
    gold.addColorStop(1, "#a97d2c");
    c.fillStyle = gold;
    c.beginPath();
    c.ellipse(22, -54, 12, 18, 0, Math.PI, 0);
    c.fill();
    c.strokeStyle = "rgba(90, 60, 20, 0.5)";
    c.lineWidth = 0.4;
    for (let i = 1; i <= 3; i++) {
      c.beginPath();
      c.ellipse(22, -54, i * 3.6, 18, 0, Math.PI, 0);
      c.stroke();
    }
    R(c, "#d9b45a", 20.5, -78, 3, 6);
    P(c, "#d9b45a", [20.5, -78, 22, -96, 23.5, -78]);
    if (l.night > 0.05) glow(g, 22, -62, 26, "255, 200, 110", l.night * 0.5);
  },
};

export const paris: City = {
  name: "Paris",
  short: "Paris",
  zone: "Europe/Paris",
  pieces: [
    haze(17, "#c6c3bc", 20, 56),
    haus(0, 34, 52, 1),
    haus(32, 30, 46, 2),
    haus(60, 34, 56, 3),
    haus(92, 26, 48, 4),
    eiffel,
    haus(180, 30, 50, 5),
    haus(208, 32, 58, 6),
    haus(238, 28, 46, 7),
    invalides,
    haus(312, 28, 52, 8),
    haus(338, 30, 46, 9),
    front((c) => [10, 52, 100, 190, 236, 300, 348].forEach((x, i) => tree(c, x, 1.05, "#5d8a46", i * 13))),
  ],
  ground(p) {
    const { l } = p;
    road(p, 0, 8, "#e8e2d0");
    R(p.c, "#c2b394", 0, 8, W, 4);
    R(p.c, "#a5967a", 0, 11.4, W, 0.6);
    water(p, 12, "#6a8a83", "#46625d", 17);
    car(p, lanes(l.t, 0.03, 30), 7.5, 1, "#b33a2f");
    car(p, W - lanes(l.t, 0.026, 200), 7.5, -1, "#e8e4da");
    boat(p, W - lanes(l.t, 0.007, 100, 90), 26, -1, "#f3f1ea", 44);
  },
  air(p) {
    birds(p, "#4a4a50", 52, 4, 0.012, 3);
  },
};
