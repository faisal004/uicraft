import type { City, Piece } from "../kit";
import { W, R, birds, lanes, sprite, paint } from "../kit";

const taxi = sprite("/assets/timezone-sky/new-york/taxi.webp");
const panorama = sprite("/assets/timezone-sky/new-york/skyline.webp", 0.3, [[0, 0.21, 0]]);
const manhattan: Piece = {
  x: 178,
  h: 92,
  draw(p) {
    paint(p, panorama, 0, 0, 182);
  },
};

export const newYork: City = {
  name: "New York",
  short: "NYC",
  zone: "America/New_York",
  pieces: [manhattan],
  ground(p) {
    R(p.c, "#85898c", 0, 0, W, 12);
    paint(p, taxi, lanes(p.l.t, 0.019, 145), 8, 24);
  },
  air(p) {
    birds(p, "#657280", 92, 3, 0.012, 1);
  },
};
