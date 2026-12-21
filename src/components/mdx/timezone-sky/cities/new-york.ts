import type { Piece, City } from "../kit";
import { W, rand, P, R, dot, glow, windows, beacon, slab, building, glassTower, haze, birds, lamps, lanes, taxi, car, road } from "../kit";

const empire: Piece = {
  x: 72,
  h: 178,
  draw(p) {
    const { c, g, l } = p;
    const stone = "#d2c8b6";
    const tiers: [number, number, number][] = [[0, 44, 62], [4, 36, 100], [9, 26, 126], [13, 18, 138], [16, 12, 146]];
    tiers.forEach(([x, w, h], i) => {
      const side = slab(c, x, w, h, stone);
      const below = i ? tiers[i - 1][2] : 0;
      windows(p, x + 1.2, -h + 3, w - side - 2, h - below - 4, { cw: 1.1, ch: 2.4, gx: 1.6, gy: 1.6, glass: "#6f7480", seed: 40 + i });
    });
    R(c, "#bfb6a6", 19.5, -160, 5, 14);
    R(c, "#9fa4ab", 21.4, -178, 1.2, 18);
    if (l.night > 0.05) {
      const hue = Math.floor(l.t / 4000) % 3;
      const rgb = ["120, 180, 255", "255, 255, 255", "255, 130, 160"][hue];
      R(g, `rgba(${rgb}, ${l.night * 0.55})`, 13, -146, 18, 8);
      R(g, `rgba(${rgb}, ${l.night * 0.7})`, 16, -154, 12, 8);
      R(g, `rgba(${rgb}, ${l.night * 0.85})`, 19.5, -160, 5, 14);
      glow(g, 22, -152, 24, rgb, l.night * 0.25);
    }
    beacon(p, 22, -178);
  },
};

const chrysler: Piece = {
  x: 138,
  h: 168,
  draw(p) {
    const { c, g, l } = p;
    const steel = "#bfc4cb";
    const side = slab(c, 0, 26, 98, steel);
    windows(p, 1.2, -95, 26 - side - 2, 92, { cw: 1.4, ch: 2.4, gx: 1.4, gy: 1.8, glass: "#5f6670", seed: 61 });
    slab(c, 3, 20, 108, steel);
    for (let k = 0; k < 5; k++) {
      c.fillStyle = k % 2 ? "#e6eaee" : "#a3a9b1";
      c.beginPath();
      c.ellipse(13, -108 - k * 6.5, 10 - k * 2, 10, 0, Math.PI, 0);
      c.fill();
      for (let j = -1; j <= 1; j++) {
        const tri = [13 + j * (6 - k) - 0.8, -112 - k * 6.5, 13 + j * (6 - k), -115 - k * 6.5, 13 + j * (6 - k) + 0.8, -112 - k * 6.5];
        P(c, "#2f3540", tri);
        if (l.night > 0.05) P(g, `rgba(255, 240, 210, ${l.night})`, tri);
      }
    }
    P(c, "#d9dde2", [11.6, -140, 14.4, -140, 13, -168]);
    if (l.night > 0.05) glow(g, 13, -125, 22, "255, 240, 210", l.night * 0.3);
  },
};

const oneWtc: Piece = {
  x: 196,
  h: 190,
  draw(p) {
    const { c, g, l } = p;
    R(c, "#8fa6bf", 0, -30, 30, 30);
    windows(p, 1, -28, 28, 26, { cw: 1.2, ch: 2.6, gx: 1.2, gy: 1.6, glass: "#5d7088", seed: 71 });
    P(c, "#a9c0d8", [0, -30, 11, -166, 15, -98, 15, -30]);
    P(c, "#7893b0", [15, -30, 15, -98, 19, -166, 30, -30]);
    P(c, "#93acc6", [11, -166, 19, -166, 15, -98]);
    c.fillStyle = "rgba(255, 255, 255, 0.12)";
    for (let y = -160; y < -32; y += 3.6) c.fillRect(0, y, 30, 0.4);
    R(c, "#c7ccd2", 14.6, -190, 0.8, 24);
    if (l.night > 0.05) {
      for (let r = 0; r < 34; r++) {
        if (rand(r + 900) > 0.4) continue;
        const y = -36 - r * 3.6;
        const inset = ((-y - 30) / 136) * 11;
        g.fillStyle = `rgba(255, 236, 190, ${l.night * 0.8})`;
        g.fillRect(inset + 1, y, 28 - inset * 2, 1.6);
      }
    }
    beacon(p, 15, -190);
  },
};

const liberty: Piece = {
  x: 4,
  h: 80,
  draw(p) {
    const { c, g, l } = p;
    P(c, "#9c8f7a", [-2, 0, 22, 0, 20, -6, 0, -6]);
    P(c, "#c8b79b", [2, -6, 18, -6, 16, -24, 4, -24]);
    R(c, "#b3a386", 5, -30, 10, 6);
    const green = "#6fa695";
    const shade = "#4f8576";
    P(c, green, [5.5, -30, 14.5, -30, 12.4, -50, 10.2, -58, 7.6, -50]);
    P(c, shade, [10.2, -30, 14.5, -30, 12.4, -50, 10.2, -58]);
    dot(c, green, 10, -60, 2.3);
    for (let k = -2; k <= 2; k++) R(c, green, 10 + k * 1.1 - 0.25, -64.5, 0.5, 2.6);
    P(c, green, [10.8, -52, 12.6, -53, 14, -71, 12.6, -71]);
    R(c, "#d8a43c", 12.4, -74, 2, 3);
    P(c, "#f5b83d", [12.1, -74, 14.7, -74, 13.4, -79]);
    R(c, shade, 5.6, -50, 2.6, 6);
    glow(g, 13.4, -76, 9, "255, 190, 80", 0.25 + l.night * 0.6);
  },
};

export const newYork: City = {
  name: "New York",
  short: "NYC",
  zone: "America/New_York",
  pieces: [
    haze(5, "#b9c5d4", 30, 96),
    liberty,
    building(28, 22, 54, "#9c5a45", "#3f3a3a", 1, "water"),
    glassTower(48, 22, 118, "#7fa3c4", 2),
    empire,
    building(116, 24, 70, "#b56a4f", "#3f3a3a", 3, "water"),
    chrysler,
    building(166, 28, 86, "#cdbfa8", "#4a4d55", 4, "ac"),
    oneWtc,
    building(228, 24, 62, "#8f4f3e", "#3a3434", 5, "water"),
    glassTower(250, 18, 140, "#93a9bd", 6, "antenna"),
    building(270, 30, 96, "#d3c7b2", "#4a4d55", 7, "antenna"),
    building(300, 24, 58, "#a65d47", "#3f3a3a", 8, "water"),
    glassTower(322, 20, 110, "#6f93b5", 9),
    building(340, 24, 74, "#c2b39c", "#4a4d55", 10, "ac"),
  ],
  ground(p) {
    const { c, l } = p;
    R(c, "#a8a39a", 0, 0, W, 4);
    road(p, 4, 30);
    lamps(p, [46, 136, 226, 316], 2, 15);
    taxi(p, W - lanes(l.t, 0.03, 0), 15, -1);
    taxi(p, W - lanes(l.t, 0.03, 200), 15, -1);
    car(p, W - lanes(l.t, 0.03, 110), 15, -1, "#3b5b8c");
    taxi(p, lanes(l.t, 0.042, 40), 30, 1);
    taxi(p, lanes(l.t, 0.042, 250), 30, 1);
    car(p, lanes(l.t, 0.042, 150), 30, 1, "#8c8f96");
  },
  air(p) {
    birds(p, "#2e333d", 46, 7, 0.018, 1);
  },
};
