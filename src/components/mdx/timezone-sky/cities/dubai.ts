import type { City, Pen } from "../kit";
import { W, R, lanes, car, skyline } from "../kit";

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

export const dubai: City = {
  name: "Dubai",
  short: "Dubai",
  zone: "Asia/Dubai",
  pieces: [skyline("dubai", 324, 64)],
  ground(p) {
    R(p.c, "#a9a49c", 0, 0, W, 12);
    car(p, lanes(p.l.t, 0.016, 120), 8, 1, "#f2f2f2");
  },
  air(p) {
    const { c, l } = p;
    c.globalAlpha *= l.day;
    balloon(p, ((l.t * 0.003 + 105) % (W + 40)) - 20, 90 + Math.sin(l.t * 0.0008) * 4, 0.75, ["#d86a47", "#fff1cc", "#d86a47"]);
  },
};
