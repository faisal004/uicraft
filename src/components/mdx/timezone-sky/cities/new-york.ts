import type { Pen, Piece, City } from "../kit";
import { B, P, R, dot, glow, at, birds, water, dark, light, sprite, paint } from "../kit";

const art = "/assets/timezone-sky/new-york";
const skyline = sprite(`${art}/manhattan.webp`, 0.5);
const bridgeArt = sprite(`${art}/brooklyn-bridge.webp`);
const libertyArt = sprite(`${art}/liberty.webp`);
const taxiArt = sprite(`${art}/taxi.webp`);
const ferryArt = sprite(`${art}/ferry.webp`, 0.9);

const city = { x: -10, w: 380 };
const span = { x: 0, w: 360, deck: 0.65, towers: [0.21, 0.79] };
const statue = { x: -4, w: 68 };

const manhattan: Piece = {
  x: city.x,
  h: 130,
  draw(p) {
    const { g, l } = p;
    const h = paint(p, skyline, 0, 0, city.w);
    if (!h || l.night < 0.05) return;
    const hue = Math.floor(l.t / 4000) % 3;
    const rgb = ["120, 180, 255", "255, 255, 255", "255, 130, 160"][hue];
    const ex = 0.485 * city.w;
    glow(g, ex, -h + 0.2 * h, 16, rgb, l.night * 0.6);
    R(g, `rgba(${rgb}, ${l.night * 0.55})`, ex - 2.2, -h + 0.16 * h, 4.4, 0.09 * h);
    const cx = 0.735 * city.w;
    glow(g, cx, -h + 0.38 * h, 12, "255, 240, 210", l.night * 0.45);
    for (const [u, v] of [[0.17, 0.06], [0.485, 0.02]]) {
      const on = Math.sin(l.t * 0.004 + u * 40) > 0.5;
      dot(g, `rgba(255, 70, 60, ${l.night * (on ? 1 : 0.25)})`, u * city.w, -h + v * h, 0.9);
    }
  },
};

function traffic(p: Pen, deckY: number) {
  const { l } = p;
  const cars: [number, number, number][] = [[1, 0.024, 0], [1, 0.024, 150], [-1, 0.03, 60], [-1, 0.03, 230], [1, 0.024, 290]];
  for (const [dir, speed, offset] of cars) {
    const run = ((l.t * speed + offset) % 400) - 20;
    const x = dir > 0 ? run : span.w - run;
    const w = 10;
    const h = paint(p, taxiArt, x - w / 2, deckY + (dir > 0 ? 0.4 : -0.2), w, dir);
    if (h && l.night > 0.05) {
      const front = dir > 0 ? x + w / 2 : x - w / 2;
      const beam = p.g.createLinearGradient(front, 0, front + dir * 20, 0);
      beam.addColorStop(0, `rgba(255, 238, 190, ${0.5 * l.night})`);
      beam.addColorStop(1, "rgba(255, 238, 190, 0)");
      P(p.g, beam, [front, deckY - 1.6, front + dir * 20, deckY - 3.6, front + dir * 20, deckY + 0.8]);
      dot(p.g, `rgba(255, 60, 50, ${l.night})`, dir > 0 ? x - w / 2 : x + w / 2, deckY - 1.4, 0.6);
    }
  }
}

const bridge: Piece = {
  x: span.x,
  h: 52,
  draw(p) {
    const { g, l } = p;
    const h = paint(p, bridgeArt, 0, 0, span.w);
    if (!h) return;
    const deckY = -h + span.deck * h;
    traffic(p, deckY);
    if (l.night > 0.05) {
      for (let x = 6; x < span.w; x += 9) {
        dot(g, `rgba(255, 236, 200, ${l.night * (0.6 + 0.4 * Math.sin(l.t * 0.003 + x))})`, x, deckY - 0.6, 0.55);
      }
      for (const u of span.towers) glow(g, u * span.w, -h * 0.5, 22, "255, 214, 160", l.night * 0.4);
    }
  },
};

const liberty: Piece = {
  x: statue.x,
  h: 100,
  draw(p) {
    const { g, l } = p;
    const h = paint(p, libertyArt, 0, 0, statue.w);
    if (!h) return;
    const tx = 0.35 * statue.w;
    const ty = -h + 0.025 * h;
    glow(g, tx, ty, 8 + Math.sin(l.t * 0.02), "255, 190, 80", 0.3 + l.night * 0.65);
    if (l.night > 0.05) glow(g, statue.w / 2, -h * 0.45, 40, "190, 255, 225", l.night * 0.2);
  },
};

function harbour(p: Pen) {
  const { c, l } = p;
  water(p, 0, "#6a90a8", "#2f4d66", 5);
  const sway = (y: number) => Math.sin(l.t * 0.003 + y * 0.8) * 1.2;
  const reflections: [number, number, string][] = [
    [span.x + span.towers[0] * span.w - 7, 14, "rgba(110, 90, 70, 0.22)"],
    [span.x + span.towers[1] * span.w - 7, 14, "rgba(110, 90, 70, 0.22)"],
    [statue.x + statue.w * 0.3, statue.w * 0.4, "rgba(80, 140, 120, 0.2)"],
    [170, 14, "rgba(200, 180, 150, 0.12)"],
  ];
  for (const [x, w, color] of reflections) {
    for (let y = 1; y < 30; y += 2) R(c, color, x + sway(y), y, w * (1 - y / 40), 1.4);
  }
  R(c, "rgba(255, 255, 255, 0.35)", 0, 0, 400, 0.6);
}

function ferry(p: Pen) {
  const { c, l } = p;
  const x = ((l.t * 0.006 + 40) % 460) - 60;
  const w = 48;
  c.strokeStyle = "rgba(255, 255, 255, 0.5)";
  c.lineWidth = 0.5;
  c.beginPath();
  c.moveTo(x, 25);
  c.lineTo(x - 18, 24.2);
  c.moveTo(x, 26);
  c.lineTo(x - 13, 27.4);
  c.stroke();
  const h = paint(p, ferryArt, x, 26, w);
  if (h && l.night > 0.05) glow(p.g, x + w / 2, 30, 24, "255, 190, 110", l.night * 0.3);
}

function tug(p: Pen) {
  const x = 380 - (((p.l.t * 0.01 + 200) % 440) - 20);
  at(p, x, 15, () => {
    const { c, g, l } = p;
    P(c, "#b8322b", [0, -3, 14, -3, 12.5, 0.6, 1.5, 0.6]);
    R(c, dark("#b8322b", 0.5), 0, -0.4, 14, 1);
    R(c, "#f2efe8", 4, -6.5, 6, 3.5);
    R(c, light("#2f3a46", 0.1), 4.6, -6, 4.8, 1.2);
    R(c, "#1f2226", 7.5, -9, 1.6, 2.5);
    if (l.night > 0.05) dot(g, `rgba(120, 255, 140, ${l.night})`, 13, -4, 0.6);
  }, -1);
}

function plane(p: Pen) {
  const { c, g, l } = p;
  const x = ((l.t * 0.012) % 900) - 120;
  if (x < -20 || x > 380) return;
  const y = 30 - x * 0.03;
  R(c, "#e9edf1", x, y, 9, 1.4);
  P(c, "#cfd6dd", [x + 3, y + 0.6, x + 6, y + 0.6, x + 4, y + 3.2]);
  P(c, "#cfd6dd", [x, y, x + 1.6, y, x, y - 2.4]);
  if (l.night > 0.05) {
    const on = Math.sin(l.t * 0.01) > 0.6;
    dot(g, `rgba(255, 60, 60, ${l.night * (on ? 1 : 0.2)})`, x + 4, y + 3, 0.8);
    dot(g, `rgba(255, 255, 255, ${l.night * (on ? 0.2 : 1)})`, x + 9, y + 0.7, 0.7);
  }
}

export const newYork: City = {
  name: "New York",
  short: "NYC",
  zone: "America/New_York",
  pieces: [manhattan, bridge, liberty],
  ground(p) {
    harbour(p);
    tug(p);
    ferry(p);
  },
  air(p) {
    plane(p);
    birds(p, "#2e333d", B - 150, 7, 0.018, 1);
  },
};
