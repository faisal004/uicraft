import type { Piece, City } from "../kit";
import { W, R, glow, car, lanes, sprite, paint } from "../kit";

const panorama = sprite("/assets/timezone-sky/india/skyline.webp", 0.5, [[0.43, 1, 0]]);
const landmarks: Piece = {
  x: 158,
  h: 74,
  draw(p) {
    const h = paint(p, panorama, 0, 0, 202);
    const { g, l } = p;
    if (!h || !panorama.img || l.night < 0.05) return;
    // Illuminate the marble without lighting the gaps between the minarets.
    g.save();
    g.globalAlpha = l.night * 0.45;
    g.beginPath();
    g.rect(202 * 0.43, -h, 202 * 0.57, h);
    g.clip();
    g.drawImage(panorama.img, 0, -h, 202, h);
    g.restore();
    glow(g, 202 * 0.205, -h * 0.36, 12, "255, 170, 90", l.night * 0.45);
  },
};

export const india: City = {
  name: "India",
  short: "India",
  zone: "Asia/Kolkata",
  pieces: [landmarks],
  ground(p) {
    R(p.c, "#948c81", 0, 0, W, 12);
    car(p, lanes(p.l.t, 0.017, 130), 9, 1, "#dce4ea");
  },
  air() {},
};
