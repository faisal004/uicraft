import type { City, Pen } from "../kit";
import { W, H, rand, P, R, at, headlights, skyline } from "../kit";

function petals(p: Pen, count: number) {
  const { c, l } = p;
  for (let i = 0; i < count; i++) {
    const speed = 0.5 + rand(i + 4);
    const x = (rand(i) * W + l.t * 0.011 * speed + Math.sin(l.t * 0.0015 + i) * 6 + W) % W;
    const y = (rand(i + 8) * H + l.t * 0.016 * speed) % H;
    c.save();
    c.translate(x, y);
    c.rotate(l.t * 0.002 * speed + i);
    c.fillStyle = i % 3 ? "#f7bfd0" : "#fbd9e4";
    c.beginPath();
    c.ellipse(0, 0, 1.4, 0.8, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
}

function shinkansen(p: Pen, x: number) {
  at(p, x, 3, () => {
    const { c, g, l } = p;
    const body = new Path2D();
    body.moveTo(0, -2);
    body.bezierCurveTo(4, -5, 19, -5, 27, -11);
    body.quadraticCurveTo(32, -14, 39, -14);
    body.lineTo(256, -14);
    body.bezierCurveTo(273, -14, 274, -8, 287, -6);
    body.quadraticCurveTo(306, -3, 306, -1);
    body.lineTo(301, 0);
    body.lineTo(4, 0);
    body.closePath();

    g.save();
    g.globalCompositeOperation = "destination-out";
    g.fill(body);
    g.restore();
    const shell = c.createLinearGradient(0, -14, 0, 0);
    shell.addColorStop(0, "#a8b8c8");
    shell.addColorStop(0.22, "#ffffff");
    shell.addColorStop(0.72, "#edf2f8");
    shell.addColorStop(1, "#8997a8");
    c.fillStyle = shell;
    c.fill(body);
    c.clip(body);
    R(c, "#154692", 0, -5, 306, 1.7);
    R(c, "#154692", 0, -2.7, 306, 0.55);
    P(c, "#243750", [260, -13, 272, -12, 281, -8, 267, -8]);
    P(c, "#243750", [19, -8, 31, -13, 38, -13, 32, -8]);
    for (let car = 0; car < 3; car++) {
      const start = 41 + car * 72;
      if (car) R(c, "#56677c", start - 2, -14, 1.4, 14);
      for (const door of [start, start + 65]) {
        R(c, "#aab7c2", door, -12, 4, 10);
        R(c, "#344759", door + 1, -10, 2, 3);
      }
      for (let i = 0; i < 11; i++) {
        const left = start + 7 + i * 5.2;
        R(c, "#263c55", left, -10.5, 3, 3.4);
        R(g, `rgba(255, 225, 171, ${l.night * 0.82})`, left, -10.5, 3, 3.4);
      }
    }
    headlights(p, 303, -2);
  });
}

export const tokyo: City = {
  name: "Tokyo",
  short: "Tokyo",
  zone: "Asia/Tokyo",
  pieces: [skyline("tokyo", 306)],
  ground(p) {
    R(p.c, "#abb2bc", 0, 0, W, 12);
    R(p.c, "#818995", 0, 2, W, 1);
    const x = ((p.l.t * 0.11 + 215) % 1040) - 340;
    shinkansen(p, x);
  },
  air(p) {
    petals(p, 8);
  },
};
