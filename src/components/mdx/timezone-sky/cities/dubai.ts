import type { Ctx, Pen, Piece, City } from "../kit";
import { W, rand, P, R, glow, at, windows, beacon, glassTower, haze, birds, lanes, car, water, road, palm, front } from "../kit";

function balloon(p: Pen, x: number, y: number, s: number, colors: string[]) {
  const { c } = p;
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.beginPath();
  c.moveTo(0, 6);
  c.bezierCurveTo(-7, 0, -8, -8, -5, -11);
  c.arc(0, -8, 6.4, Math.PI * 1.15, Math.PI * 1.85);
  c.bezierCurveTo(8, -8, 7, 0, 0, 6);
  c.closePath();
  c.save();
  c.clip();
  for (let i = 0; i < 6; i++) R(c, colors[i % colors.length], -8 + i * 2.7, -16, 2.7, 24);
  R(c, "rgba(0, 0, 0, 0.18)", 2.5, -16, 6, 24);
  c.restore();
  c.strokeStyle = "#5a4630";
  c.lineWidth = 0.35;
  c.beginPath();
  c.moveTo(-1.6, 5);
  c.lineTo(-1.2, 8.5);
  c.moveTo(1.6, 5);
  c.lineTo(1.2, 8.5);
  c.stroke();
  R(c, "#7a5532", -1.4, 8.5, 2.8, 2.2);
  c.restore();
}

const burjKhalifa: Piece = {
  x: 82,
  h: 190,
  draw(p) {
    const { c, g, l } = p;
    const left: [number, number][] = [[0, 40], [3, 76], [6, 104], [9, 128], [11.5, 148], [14, 160]];
    const right: [number, number][] = [[40, 52], [37, 90], [34, 116], [31, 138], [28.5, 154], [26, 166]];
    const face = c.createLinearGradient(0, 0, 20, 0);
    face.addColorStop(0, "#eef3f7");
    face.addColorStop(1, "#bfcbd7");
    left.forEach(([x, h]) => R(c, face, x, -h, 20 - x, h));
    right.forEach(([x, h]) => R(c, "#8ea1b5", 20, -h, x - 20, h));
    P(c, "#d8e1ea", [17.5, -160, 19.3, -190, 20.7, -190, 22.5, -160]);
    R(c, "#ffffff", 19.6, -176, 0.8, 176);
    c.fillStyle = "rgba(40, 60, 80, 0.12)";
    for (let y = -160; y < 0; y += 3) c.fillRect(0, y, 40, 0.4);
    if (l.night > 0.05) {
      for (let r = 0; r < 52; r++) {
        if (rand(r + 1200) > 0.45) continue;
        const y = -4 - r * 3;
        const a = [...left].reverse().find(([, h]) => h >= -y);
        const b = [...right].reverse().find(([, h]) => h >= -y);
        const x0 = a ? a[0] : 18;
        const x1 = b ? b[0] : 22;
        g.fillStyle = `rgba(255, 236, 200, ${l.night * 0.75})`;
        g.fillRect(x0 + 0.5, y, x1 - x0 - 1, 1.3);
      }
      const strobe = Math.sin(l.t * 0.006) > 0.85 ? 1 : 0;
      glow(g, 20, -186, 16, "255, 255, 255", l.night * strobe);
    }
    beacon(p, 20, -190);
  },
};

function emirates(x: number, w: number, h: number): Piece {
  return {
    x,
    h,
    draw(p) {
      const { c } = p;
      P(c, "#d4dbe2", [0, 0, 0, -h + 16, w * 0.5, -h + 8, w * 0.5, 0]);
      P(c, "#97a6b6", [w * 0.5, 0, w * 0.5, -h + 8, w, -h, w, 0]);
      windows(p, 1, -h + 20, w - 2, h - 22, { cw: 1.2, ch: 1.8, gx: 1.4, gy: 1.6, glass: "#6f8296", seed: x });
      R(c, "#c1c8cf", w - 0.8, -h - 8, 0.6, 8);
      beacon(p, w - 0.5, -h - 8);
    },
  };
}

const dubaiFrame: Piece = {
  x: 200,
  h: 92,
  draw(p) {
    const { c, g, l } = p;
    const gold = c.createLinearGradient(0, 0, 30, 0);
    gold.addColorStop(0, "#f0cf78");
    gold.addColorStop(1, "#b08532");
    c.fillStyle = gold;
    c.beginPath();
    c.rect(0, -92, 30, 92);
    c.rect(6, -84, 18, 76);
    c.fill("evenodd");
    R(c, "#9fbccc", 6, -92, 18, 6);
    if (l.night > 0.05) {
      g.fillStyle = `rgba(255, 200, 90, ${l.night * 0.6})`;
      g.beginPath();
      g.rect(0, -92, 30, 92);
      g.rect(6, -84, 18, 76);
      g.fill("evenodd");
      R(g, `rgba(200, 230, 255, ${l.night * 0.8})`, 6, -92, 18, 6);
    }
  },
};

function sailPath(ctx: Ctx) {
  ctx.beginPath();
  ctx.moveTo(8, -4);
  ctx.lineTo(8, -100);
  ctx.quadraticCurveTo(40, -78, 42, -4);
  ctx.closePath();
}

const burjArab: Piece = {
  x: 262,
  h: 114,
  draw(p) {
    const { c, g, l } = p;
    P(c, "#d9c39a", [0, 0, 46, 0, 42, -4, 4, -4]);
    sailPath(c);
    const white = c.createLinearGradient(8, 0, 42, 0);
    white.addColorStop(0, "#ffffff");
    white.addColorStop(1, "#cfd6dc");
    c.fillStyle = white;
    c.fill();
    c.save();
    sailPath(c);
    c.clip();
    c.strokeStyle = "rgba(120, 135, 150, 0.35)";
    c.lineWidth = 0.4;
    for (let y = -96; y < 0; y += 5) {
      c.beginPath();
      c.moveTo(8, y);
      c.lineTo(46, y + 6);
      c.stroke();
    }
    c.restore();
    c.strokeStyle = "#a7b0b8";
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(5, -4);
    c.quadraticCurveTo(3, -60, 7, -112);
    c.stroke();
    c.fillStyle = "#e3e7ea";
    c.beginPath();
    c.ellipse(36, -68, 6, 1.4, 0, 0, Math.PI * 2);
    c.fill();
    R(c, "#b9c0c7", 31, -68, 4, 0.8);
    if (l.night > 0.05) {
      sailPath(g);
      g.fillStyle = `hsla(${(l.t * 0.02) % 360}, 70%, 62%, ${l.night * 0.5})`;
      g.fill();
    }
    beacon(p, 7, -112);
  },
};

export const dubai: City = {
  name: "Dubai",
  short: "Dubai",
  zone: "Asia/Dubai",
  pieces: [
    haze(23, "#d8d2c6", 24, 72),
    glassTower(0, 20, 88, "#8fb2c9", 21),
    emirates(20, 14, 112),
    emirates(36, 12, 98),
    glassTower(52, 24, 128, "#c4a46a", 22, "slant"),
    burjKhalifa,
    glassTower(124, 18, 112, "#7aa7c4", 23, "spire"),
    glassTower(144, 20, 140, "#9bb7cc", 24),
    glassTower(166, 28, 84, "#d1b27a", 25),
    dubaiFrame,
    glassTower(232, 24, 100, "#86aac2", 26, "slant"),
    burjArab,
    glassTower(312, 20, 120, "#a9c0d2", 27, "antenna"),
    glassTower(334, 26, 76, "#c9ae7c", 28),
    front((c) => [10, 114, 196, 304, 352].forEach((x, i) => palm(c, x, 0.95 + rand(i) * 0.25, i * 7))),
  ],
  ground(p) {
    const { l } = p;
    road(p, 0, 8, "#e8e2d0");
    R(p.c, "#e8d3a6", 0, 8, W, 4);
    water(p, 12, "#46b8c2", "#22808f", 23);
    car(p, lanes(l.t, 0.05, 0), 7.5, 1, "#f2f2f2");
    car(p, W - lanes(l.t, 0.04, 170), 7.5, -1, "#c2a14d");
    at(p, lanes(l.t, 0.006, 200, 90), 27, () => {
      const { c } = p;
      P(c, "#7a4f2e", [-2, -7, 36, -5, 31, 1, 4, 1]);
      R(c, "#5c3a20", 16, -26, 0.8, 22);
      P(c, "#efe3c8", [16.4, -26, 32, -8, 16.4, -6]);
    });
  },
  air(p) {
    const { c, l } = p;
    if (l.day > 0.2) {
      const before = c.globalAlpha;
      c.globalAlpha = before * l.day;
      balloon(p, ((l.t * 0.003 + 40) % (W + 40)) - 20, 46 + Math.sin(l.t * 0.0008) * 4, 1.1, ["#e2483d", "#f5c33b", "#2f6fb5"]);
      balloon(p, ((l.t * 0.0024 + 230) % (W + 40)) - 20, 70 + Math.sin(l.t * 0.001 + 2) * 4, 0.8, ["#f08a2b", "#ffffff", "#3aa66b"]);
      c.globalAlpha = before;
    }
    birds(p, "#4a443c", 60, 3, 0.02, 4);
  },
};
