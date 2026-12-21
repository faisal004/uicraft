import type { Piece, City } from "../kit";
import { W, rand, dark, P, R, dot, glow, windows, slab, building, glassTower, haze, birds, lanes, car, bus, boat, water, road } from "../kit";

function bigBen(x: number): Piece {
  return {
    x,
    h: 168,
    draw(p) {
      const { c, g, l } = p;
      const stone = "#d1b47c";
      R(c, stone, 1, -110, 14, 110);
      R(c, dark(stone, 0.18), 12, -110, 3, 110);
      for (let i = 0; i < 4; i++) R(c, dark(stone, 0.25), 3 + i * 2.6, -108, 0.5, 104);
      windows(p, 2.5, -104, 9, 98, { cw: 1, ch: 3.2, gx: 1.6, gy: 3.6, glass: "#5e5444", seed: 81, density: 0.25 });
      R(c, stone, 0, -129, 16, 19);
      R(c, dark(stone, 0.15), 13, -129, 3, 19);
      dot(c, "#2d2a26", 8, -119.5, 6.3);
      dot(c, "#f4ead0", 8, -119.5, 5.4);
      R(c, stone, 1.5, -139, 13, 10);
      for (let i = 0; i < 3; i++) R(c, "#3a3630", 3.3 + i * 3.6, -137, 1.6, 6);
      P(c, "#3e4a58", [0, -139, 8, -163, 16, -139]);
      P(c, "#56657a", [0, -139, 8, -163, 8, -139]);
      R(c, "#d8b55a", 2.6, -147, 10.8, 0.7);
      R(c, "#d8b55a", 7.6, -168, 0.8, 6);
      for (const px of [0, 15]) P(c, "#d8b55a", [px, -129, px + 0.5, -134, px + 1, -129]);
      if (l.night > 0.05) {
        glow(g, 8, -119.5, 14, "255, 226, 150", l.night * 0.5);
        dot(g, `rgba(255, 236, 180, ${l.night})`, 8, -119.5, 5.4);
      }
      const ctx = l.night > 0.05 ? g : c;
      const hour = ((l.hour % 12) / 12) * Math.PI * 2;
      const minute = (l.hour % 1) * Math.PI * 2;
      ctx.strokeStyle = "#1e1c1a";
      ctx.lineCap = "round";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(8, -119.5);
      ctx.lineTo(8 + Math.sin(hour) * 2.8, -119.5 - Math.cos(hour) * 2.8);
      ctx.stroke();
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.moveTo(8, -119.5);
      ctx.lineTo(8 + Math.sin(minute) * 4.4, -119.5 - Math.cos(minute) * 4.4);
      ctx.stroke();
    },
  };
}

const parliament: Piece = {
  x: 38,
  h: 78,
  draw(p) {
    const { c } = p;
    const stone = "#cfb27a";
    R(c, stone, 0, -28, 84, 28);
    R(c, "#6f7a6a", 0, -29.5, 84, 1.6);
    windows(p, 1, -25, 82, 22, { cw: 1.4, ch: 5, gx: 2.2, gy: 2.6, glass: "#5d5546", seed: 91, density: 0.55 });
    for (let i = 0; i <= 16; i++) {
      R(c, dark(stone, 0.22), i * 5.2, -28, 0.8, 28);
      P(c, dark(stone, 0.1), [i * 5.2 - 0.6, -29.5, i * 5.2 + 0.4, -35, i * 5.2 + 1.4, -29.5]);
    }
    R(c, stone, 38, -40, 6, 12);
    P(c, "#6f7a6a", [37.5, -40, 41, -54, 44.5, -40]);
    const side = slab(c, 70, 14, 66, "#c9ac74");
    windows(p, 71.5, -62, 14 - side - 2, 56, { cw: 1.2, ch: 4, gx: 1.6, gy: 3, glass: "#5d5546", seed: 92 });
    for (const px of [70, 83]) P(c, "#c9ac74", [px - 0.6, -66, px + 0.5, -72, px + 1.6, -66]);
    R(c, "#3a3a3a", 77, -78, 0.5, 12);
    R(c, "#c8102e", 77.5, -78, 4, 2.6);
    R(c, "#012169", 77.5, -78, 1.6, 1.2);
  },
};

const londonEye: Piece = {
  x: 136,
  h: 112,
  draw(p) {
    const { c, g, l } = p;
    const cx = 36;
    const cy = -60;
    const r = 50;
    const spin = l.t * 0.00003;
    c.strokeStyle = "#d9dee3";
    c.lineWidth = 0.3;
    c.beginPath();
    for (let i = 0; i < 32; i++) {
      const a = spin + (i / 32) * Math.PI * 2;
      c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    c.stroke();
    c.strokeStyle = "#eef1f4";
    c.lineWidth = 1.7;
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 0.6;
    c.beginPath();
    c.arc(cx, cy, r - 3.5, 0, Math.PI * 2);
    c.stroke();
    for (let i = 0; i < 32; i++) {
      const a = spin + (i / 32) * Math.PI * 2;
      const px = cx + Math.cos(a) * (r + 2);
      const py = cy + Math.sin(a) * (r + 2);
      c.fillStyle = "#f5f7f9";
      c.beginPath();
      c.ellipse(px, py, 1.5, 1.1, 0, 0, Math.PI * 2);
      c.fill();
      dot(c, "#7e94a6", px, py, 0.55);
      if (l.night > 0.05) dot(g, `rgba(255, 230, 190, ${l.night * 0.9})`, px, py, 0.7);
    }
    c.strokeStyle = "#e6eaee";
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(6, 0);
    c.lineTo(cx, cy);
    c.lineTo(22, 0);
    c.stroke();
    dot(c, "#c9ced4", cx, cy, 2.4);
    if (l.night > 0.05) {
      g.strokeStyle = `rgba(110, 150, 255, ${l.night * 0.85})`;
      g.lineWidth = 1.8;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = `rgba(200, 110, 255, ${l.night * 0.5})`;
      g.lineWidth = 0.6;
      g.beginPath();
      g.arc(cx, cy, r - 3.5, 0, Math.PI * 2);
      g.stroke();
    }
  },
};

const shard: Piece = {
  x: 228,
  h: 162,
  draw(p) {
    const { c, g, l } = p;
    P(c, "#cfdbe7", [0, 0, 12, -150, 15, -96, 15, 0]);
    P(c, "#93a8bd", [15, 0, 15, -96, 16.5, -148, 30, 0]);
    P(c, "#b3c4d4", [12, -150, 15, -96, 16.5, -148]);
    P(c, "#dfe8f0", [11.6, -150, 13, -162, 13.4, -150]);
    P(c, "#a9bccd", [16, -148, 17.6, -160, 17.2, -148]);
    c.save();
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(12, -150);
    c.lineTo(16.5, -148);
    c.lineTo(30, 0);
    c.closePath();
    c.clip();
    c.fillStyle = "rgba(60, 80, 100, 0.18)";
    for (let y = -146; y < 0; y += 3.4) c.fillRect(0, y, 30, 0.4);
    c.restore();
    if (l.night > 0.05) {
      for (let r = 0; r < 40; r++) {
        if (rand(r + 400) > 0.42) continue;
        const y = -4 - r * 3.6;
        const inset = (-y / 150) * 13;
        g.fillStyle = `rgba(255, 232, 190, ${l.night * 0.8})`;
        g.fillRect(inset + 0.5, y, 29 - inset * 2, 1.5);
      }
      glow(g, 14.5, -154, 12, "255, 255, 255", l.night * 0.4);
    }
  },
};

const gherkin: Piece = {
  x: 300,
  h: 98,
  draw(p) {
    const { c, g, l } = p;
    const path = () => {
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(-3, -52, 4, -98, 12, -98);
      c.bezierCurveTo(20, -98, 27, -52, 24, 0);
      c.closePath();
    };
    const body = c.createLinearGradient(0, 0, 24, 0);
    body.addColorStop(0, "#7fb0ae");
    body.addColorStop(1, "#3f6b6a");
    path();
    c.fillStyle = body;
    c.fill();
    c.save();
    path();
    c.clip();
    c.strokeStyle = "rgba(30, 50, 55, 0.45)";
    c.lineWidth = 0.4;
    c.beginPath();
    for (let k = -100; k < 120; k += 3) {
      c.moveTo(k, 0);
      c.lineTo(k + 60, -100);
      c.moveTo(k + 24, 0);
      c.lineTo(k - 36, -100);
    }
    c.stroke();
    c.strokeStyle = "rgba(25, 40, 45, 0.55)";
    c.lineWidth = 2;
    c.beginPath();
    for (let k = -80; k < 80; k += 18) {
      c.moveTo(k, 0);
      c.lineTo(k + 60, -100);
    }
    c.stroke();
    c.restore();
    if (l.night > 0.05) {
      for (let r = 0; r < 24; r++) {
        if (rand(r + 600) > 0.4) continue;
        g.fillStyle = `rgba(255, 230, 180, ${l.night * 0.75})`;
        g.fillRect(3 + rand(r + 650) * 13, -6 - r * 3.8, 6, 1.6);
      }
    }
  },
};

export const london: City = {
  name: "London",
  short: "London",
  zone: "Europe/London",
  pieces: [
    haze(11, "#bcc4cd", 24, 74),
    building(0, 26, 46, "#cbbf9f", "#4a4d55", 11),
    parliament,
    bigBen(22),
    building(124, 18, 58, "#d6cdb8", "#4a4d55", 12),
    londonEye,
    building(206, 24, 72, "#c9c2b2", "#4a4d55", 13, "ac"),
    shard,
    glassTower(258, 20, 104, "#8ea4b6", 14),
    building(278, 22, 64, "#b8a98f", "#4a4d55", 15),
    gherkin,
    building(326, 34, 56, "#cfc4ad", "#4a4d55", 16, "antenna"),
  ],
  ground(p) {
    const { l } = p;
    R(p.c, "#b3a58a", 0, 0, W, 2);
    road(p, 2, 9, "#e8e2d0");
    R(p.c, "#8e8470", 0, 11, W, 3);
    water(p, 14, "#5f7f88", "#3d5961", 11);
    bus(p, W - lanes(l.t, 0.024, 0, 90), 10, -1);
    car(p, lanes(l.t, 0.032, 120), 10, 1, "#1f2124");
    bus(p, lanes(l.t, 0.032, 260, 90), 10, 1);
    boat(p, lanes(l.t, 0.008, 60, 80), 26, 1, "#eef0f2", 34);
  },
  air(p) {
    birds(p, "#3a3f47", 40, 5, 0.014, 2);
  },
};
