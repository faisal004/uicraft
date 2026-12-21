import type { Pen, Piece, City } from "../kit";
import type { Ctx } from "../kit";
import { W, B, dark, P, R, dot, glow, at, birds, water, wheels, lanes, sprite, paint } from "../kit";

const art = "/assets/timezone-sky/india";
const mumbaiArt = sprite(`${art}/mumbai.webp`, 0.55, [[0.58, 0.94, 0.36]]);
const tajArt = sprite(`${art}/taj-mahal.webp`);

const mumbai = { x: 150, w: 214 };
const taj = { x: -8, w: 196 };

const mumbaiPiece: Piece = {
  x: mumbai.x,
  h: 92,
  draw(p) {
    const { g, l } = p;
    const h = paint(p, mumbaiArt, 0, 0, mumbai.w);
    if (!h || l.night < 0.05) return;
    glow(g, 0.36 * mumbai.w, -h * 0.84, 9, "255, 170, 90", l.night * 0.35);
    const gx0 = 0.594 * mumbai.w;
    const gx1 = 0.926 * mumbai.w;
    const wash = g.createLinearGradient(0, 0, 0, -h * 0.64);
    wash.addColorStop(0, `rgba(255, 190, 110, ${l.night * 0.42})`);
    wash.addColorStop(1, "rgba(255, 190, 110, 0)");
    g.save();
    g.globalCompositeOperation = "lighter";
    R(g, wash, gx0, -h * 0.64, gx1 - gx0, h * 0.64);
    g.restore();
  },
};

const tajPiece: Piece = {
  x: taj.x,
  h: 130,
  draw(p) {
    const { c, g, l } = p;
    const h = paint(p, tajArt, 0, 0, taj.w);
    if (!h) return;
    if (l.dusk > 0.02) {
      c.save();
      c.globalCompositeOperation = "source-atop";
      R(c, `rgba(255, 150, 110, ${l.dusk * 0.25})`, 0, -h, taj.w, h);
      c.restore();
    }
    if (l.night > 0.05 && tajArt.img) {
      g.save();
      g.globalAlpha = l.night * 0.5;
      g.drawImage(tajArt.img, 0, -h, taj.w, h);
      g.restore();
      for (let x = 0.1; x <= 0.9; x += 0.04) {
        dot(g, `rgba(255, 206, 130, ${l.night * (0.75 + 0.25 * Math.sin(l.t * 0.004 + x * 50))})`, x * taj.w, -h * 0.262, 0.45);
      }
    }
  },
};

function lamps(g: Ctx, night: number) {
  if (night < 0.05) return;
  const beam = g.createLinearGradient(18.4, 0, 30, 0);
  beam.addColorStop(0, `rgba(255, 236, 190, ${night * 0.45})`);
  beam.addColorStop(1, "rgba(255, 236, 190, 0)");
  P(g, beam, [18.4, -3.6, 30, -5, 30, -1.4, 18.4, -2.6]);
  dot(g, `rgba(255, 245, 220, ${night})`, 18.2, -3.1, 0.55);
  R(g, `rgba(255, 50, 40, ${night * 0.9})`, 0, -3.6, 0.6, 1);
}

function kaaliPeeli(p: Pen, x: number, y: number, dir: number) {
  at(p, x, y, () => {
    const { c } = p;
    P(c, "#17181a", [0, -1, 0, -4, 3, -4.6, 15, -4.6, 18, -4, 18.4, -1]);
    P(c, "#f6c419", [3.6, -4.6, 5, -8.2, 13, -8.2, 14.6, -4.6]);
    P(c, "#3d4d5c", [5.4, -7.6, 8.8, -7.6, 8.8, -5, 4.6, -5]);
    P(c, "#3d4d5c", [9.6, -7.6, 12.6, -7.6, 13.8, -5, 9.6, -5]);
    R(c, "#9aa0a6", 0, -2, 18.4, 0.5);
    R(c, "#2a2a2a", 6, -9.2, 6, 0.6);
    R(c, "#2a2a2a", 6.6, -8.8, 0.4, 0.6);
    R(c, "#2a2a2a", 11, -8.8, 0.4, 0.6);
    dot(c, "#f2efe2", 17.8, -3.2, 0.7);
    wheels(c, [4, 14.4], 1.7);
    lamps(p.g, p.l.night);
  }, dir);
}

function boat(p: Pen, x: number, y: number, seed: number) {
  at(p, x, y + Math.sin(p.l.t * 0.002 + seed) * 0.6, () => {
    const { c, g, l } = p;
    const stripes = ["#2f6fd1", "#e2483d", "#f5c02a", "#2e9a57"];
    P(c, stripes[seed % 4], [0, -4, 22, -4, 19, 0.6, 2.5, 0.6]);
    R(c, stripes[(seed + 1) % 4], 1, -3, 20.6, 1);
    R(c, stripes[(seed + 2) % 4], 1.8, -1.6, 19, 0.9);
    R(c, "#e9dcc0", 7, -7.5, 7, 3.5);
    R(c, "#6b4a2b", 7, -8.2, 7.6, 0.8);
    R(c, "#5a3e26", 16, -15, 0.5, 11);
    P(c, stripes[(seed + 3) % 4], [16.5, -15, 20, -13.8, 16.5, -12.6]);
    P(c, stripes[(seed + 1) % 4], [16.5, -12, 19, -11.2, 16.5, -10.4]);
    if (l.night > 0.05) {
      dot(g, `rgba(255, 210, 130, ${l.night})`, 10.5, -5.8, 0.8);
      glow(g, 10.5, -5.8, 7, "255, 190, 110", l.night * 0.5);
    }
  });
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

function promenade(p: Pen) {
  const { c, g, l } = p;
  R(c, "#cdb48c", 0, 0, W, 2.5);
  R(c, "#36383d", 0, 2.5, W, 12);
  R(c, "#26282c", 0, 2.5, W, 0.6);
  for (let x = 4; x < W; x += 14) R(c, "#efe7d2", x, 8.2, 6, 0.5);
  R(c, "#d8d2c4", 0, 14.5, W, 1.6);
  for (let x = 2; x < W; x += 4) R(c, "#bdb6a6", x, 15, 2.4, 0.8);
  for (const x of [30, 90, 150, 210, 270, 330]) {
    R(c, "#2a2c30", x, 14.5 - 11, 0.7, 11);
    R(c, "#2a2c30", x - 1.5, 3.5, 3.6, 0.6);
    if (l.night > 0.05) {
      dot(g, `rgba(255, 214, 140, ${l.night})`, x + 0.3, 3.8, 0.9);
      glow(g, x + 0.3, 6, 12, "255, 196, 110", l.night * 0.45);
    }
  }
}

export const india: City = {
  name: "India",
  short: "India",
  zone: "Asia/Kolkata",
  pieces: [mumbaiPiece, tajPiece],
  ground(p) {
    const { c, l } = p;
    water(p, 16, "#5f8fa4", "#2f566b", 41);
    const sway = (y: number) => Math.sin(l.t * 0.003 + y * 0.8) * 1.2;
    for (let y = 18; y < 34; y += 2) R(c, "rgba(240, 230, 210, 0.14)", 60 + sway(y), y, 60 * (1 - (y - 16) / 26), 1.3);
    promenade(p);
    kaaliPeeli(p, W - lanes(l.t, 0.03, 0), 7.5, -1);
    kaaliPeeli(p, W - lanes(l.t, 0.03, 170), 7.5, -1);
    kaaliPeeli(p, lanes(l.t, 0.04, 60), 13, 1);
    kaaliPeeli(p, lanes(l.t, 0.04, 230), 13, 1);
    boat(p, ((l.t * 0.004 + 80) % 440) - 40, 27, 1);
    boat(p, W + 20 - (((l.t * 0.003 + 260) % 440) - 20), 31, 2);
  },
  air(p) {
    const { c, l } = p;
    if (l.day > 0.2) {
      const before = c.globalAlpha;
      c.globalAlpha = before * l.day;
      kite(p, 214, 44, "#e2483d", 1);
      kite(p, 268, 30, "#f5a623", 2);
      kite(p, 334, 54, "#7b3fb5", 3);
      c.globalAlpha = before;
    }
    birds(p, "#3b352f", 34, 6, 0.016, 5);
  },
};
