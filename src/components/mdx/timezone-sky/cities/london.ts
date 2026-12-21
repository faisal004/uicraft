import type { City, Piece } from "../kit";
import { W, R, dot, glow, lanes, sprite, paint, skyline } from "../kit";

const bus = sprite("/assets/timezone-sky/london/bus.webp");

const eye: Piece = {
  x: 205,
  h: 83,
  draw({ c, g, l }) {
    const y = -43;
    const r = 36;
    c.strokeStyle = "#8596a6";
    c.lineWidth = 0.9;
    c.beginPath();
    c.arc(0, y, r, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 0.35;
    c.beginPath();
    c.arc(0, y, r - 2, 0, Math.PI * 2);
    for (let i = 0; i < 32; i++) {
      const angle = l.t * 0.000065 + i * Math.PI / 16;
      const x = Math.cos(angle) * r;
      const dy = Math.sin(angle) * r;
      c.moveTo(0, y);
      c.lineTo(x, y + dy);
      dot(g, `rgba(255, 213, 153, ${l.night})`, x, y + dy, 1);
      c.fillStyle = "#667989";
      c.fillRect(x - 1.45, y + dy - 0.9, 2.9, 1.8);
    }
    c.stroke();
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-15, 0);
    c.lineTo(0, y);
    c.lineTo(8, 0);
    c.stroke();
    dot(c, "#617486", 0, y, 2.5);
  },
};

const westminster = skyline("london", 392);
const bigBen: Piece = {
  ...westminster,
  draw(p) {
    westminster.draw(p);
    const { g, l } = p;
    // Anchor the dial to the front face in the Westminster photograph.
    const x = 121;
    const y = -82.5;
    glow(g, x, y, 13, "255, 207, 121", l.night * 0.6);
    dot(g, "#72502b", x, y, 6.1);
    dot(g, "#fff1c9", x, y, 5.2);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      dot(g, "#755830", x + Math.sin(a) * 4.5, y - Math.cos(a) * 4.5, 0.35);
    }
    g.strokeStyle = "#27221e";
    g.lineCap = "round";
    for (const [turns, length, weight] of [[l.hour / 12, 2.7, 1.1], [l.hour, 4, 0.75]]) {
      const angle = turns * 2 * Math.PI;
      g.lineWidth = weight;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.sin(angle) * length, y - Math.cos(angle) * length);
      g.stroke();
    }
  },
};

export const london: City = {
  name: "London",
  short: "London",
  zone: "Europe/London",
  pieces: [eye, bigBen],
  ground(p) {
    R(p.c, "#85898c", 0, 0, W, 12);
    const x = W - lanes(p.l.t, 0.016, 260, 90);
    const h = paint(p, bus, x, 9, 37);
    if (!h || !bus.img || !p.l.night) return;
    const { g, l } = p;
    g.save();
    g.globalAlpha = l.night * 0.36;
    g.drawImage(bus.img, x, 9 - h, 37, h);
    g.restore();
    for (const y of [0.18, 0.55]) {
      for (const left of [0.21, 0.38, 0.52, 0.67]) {
        R(g, `rgba(255, 218, 155, ${l.night * 0.72})`, x + left * 37, 9 - h + y * h, 4.3, 1.8);
      }
    }
    dot(g, "#ffedbd", x + 0.6, 5, 0.65);
    glow(g, x, 5, 4, "255, 223, 164", l.night * 0.65);
  },
  air() {},
};
