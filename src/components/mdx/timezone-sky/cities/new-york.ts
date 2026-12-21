import type { City, Piece } from "../kit";
import { W, R, birds, dot, glow, headlights, taillight, lanes, sprite, paint } from "../kit";

const taxi = sprite("/assets/timezone-sky/new-york/taxi.webp");
const panorama = sprite("/assets/timezone-sky/new-york/skyline.webp", 0.3, [[0, 0.21, 0]]);
const manhattan: Piece = {
  x: 178,
  h: 92,
  draw(p) {
    const h = paint(p, panorama, 0, 0, 182);
    if (!h) return;
    // The torch bowl is at (157, 139) in the 1400 × 702 panorama.
    const { g, l } = p;
    const x = 182 * (157 / 1400);
    const y = -h * (1 - 139 / 702);
    const flicker = Math.sin(l.t * 0.009) + 0.45 * Math.sin(l.t * 0.017);
    glow(g, x, y - 1, 8 + flicker, "255, 164, 52", 0.24 + 0.6 * l.night);
    g.fillStyle = "#ffad32";
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x - 2.5, y, x - 1, y - 2.7, x + 0.8, y - 4 - flicker * 0.5);
    g.bezierCurveTo(x + 0.3, y - 2, x + 2.8, y - 0.4, x, y);
    g.fill();
    dot(g, "#fff3bb", x, y - 0.9, 0.8);
  },
};

export const newYork: City = {
  name: "New York",
  short: "NYC",
  zone: "America/New_York",
  pieces: [manhattan],
  ground(p) {
    R(p.c, "#85898c", 0, 0, W, 12);
    const x = lanes(p.l.t, 0.019, 145);
    const h = paint(p, taxi, x, 8, 24);
    if (!h) return;
    headlights(p, x + 23, 8 - h * 0.45);
    taillight(p, x + 1, 8 - h * 0.53);
  },
  air(p) {
    birds(p, "#657280", 92, 3, 0.012, 1);
  },
};
