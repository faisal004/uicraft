import type { Ctx, Light, Pen } from "./kit";
import { W, H, B, SKY_MS, rand, mix, clamp, R, dot, glow, at } from "./kit";
import { cities } from "./cities";

export type Scene = { city: number; prev: number; start: number; from: number; hour: number };

const skyStops: [number, string, string][] = [
  [0, "#070b1d", "#16203f"],
  [4.5, "#0a1027", "#1d2650"],
  [5.8, "#1c2a5c", "#d0786a"],
  [6.8, "#4a7cc4", "#f6c39a"],
  [9, "#4a8fe0", "#bfe0f7"],
  [15, "#4589dc", "#c6e2f6"],
  [17.3, "#4170bf", "#f3c293"],
  [18.4, "#26336f", "#ec7c58"],
  [19.4, "#121a42", "#46396d"],
  [21, "#080c20", "#182143"],
  [24, "#070b1d", "#16203f"],
];

export function sky(hour: number) {
  let i = 0;
  while (skyStops[i + 1][0] < hour) i++;
  const [h0, t0, b0] = skyStops[i];
  const [h1, t1, b1] = skyStops[i + 1];
  const t = (hour - h0) / (h1 - h0);
  return { top: mix(t0, t1, t), bottom: mix(b0, b1, t) };
}

export function darkness(hour: number) {
  if (hour < 4.5 || hour > 19.6) return 1;
  if (hour < 7) return 1 - (hour - 4.5) / 2.5;
  if (hour <= 17) return 0;
  return (hour - 17) / 2.6;
}

export function period(hour: number) {
  if (hour < 5) return "Night";
  if (hour < 7) return "Dawn";
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  if (hour < 19.5) return "Sunset";
  if (hour < 22) return "Evening";
  return "Night";
}

const formatters = new Map<string, Intl.DateTimeFormat>();

export function clock(zone: string, now: Date) {
  let format = formatters.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      timeZoneName: "shortOffset",
    });
    formatters.set(zone, format);
  }
  const parts = format.formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  const h = Number(get("hour"));
  const m = Number(get("minute"));
  const s = Number(get("second"));
  return { hour: h + m / 60 + s / 3600, text: `${get("hour")}:${get("minute")}`, offset: get("timeZoneName") };
}

const stars = Array.from({ length: 32 }, (_, i) => [rand(i) * W, rand(i + 99) * B * 0.7, 0.5 + rand(i + 7) * 0.9, rand(i + 3) * 6]);

export type Layers = { main: Ctx; art: Ctx; halo: Ctx; scale: number; width: number; height: number };

export function render(layers: Layers, scene: Scene, now: number, date: Date, still: boolean) {
  const { main, art, halo, scale, width, height } = layers;
  const elapsed = still ? Infinity : now - scene.start;
  const target = clock(cities[scene.city].zone, date).hour;
  let hour = target;
  if (elapsed < SKY_MS) {
    const p = elapsed / SKY_MS;
    const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
    const diff = ((target - scene.from + 36) % 24) - 12;
    hour = (scene.from + diff * e + 24) % 24;
  }
  scene.hour = hour;

  const colors = sky(hour);
  const night = darkness(hour);
  const dusk = Math.max(0, 1 - Math.abs(hour - 6.2) / 1.4, 1 - Math.abs(hour - 18.3) / 1.4);
  const l: Light = { t: still ? 0 : now, hour, night, dusk, day: 1 - night };

  main.setTransform(scale, 0, 0, scale, 0, 0);
  const gradient = main.createLinearGradient(0, 0, 0, B);
  gradient.addColorStop(0, mix(colors.top, "#f6faff", 0.45 * l.day));
  gradient.addColorStop(1, mix(colors.bottom, "#ffffff", 0.7 * l.day));
  R(main, gradient, 0, 0, W, H);

  if (night > 0.05) {
    main.fillStyle = "#ffffff";
    for (const [x, y, size, phase] of stars) {
      main.globalAlpha = night * (0.45 + 0.55 * Math.sin(l.t * 0.0016 + phase) ** 2);
      main.fillRect(x, y, size, size);
    }
    main.globalAlpha = 1;
  }

  const day = hour >= 6 && hour <= 18;
  const arc = day ? (hour - 6) / 12 : ((hour - 18 + 24) % 24) / 12;
  const bodyX = 24 + arc * (W - 48);
  const bodyY = B - Math.sin(Math.PI * arc) * 170 + 8;
  const low = 1 - Math.sin(Math.PI * arc);

  if (dusk > 0) glow(main, 24 + clamp((hour - 6) / 12) * (W - 48), B, 240, "255, 150, 95", dusk * 0.55);
  glow(main, bodyX, bodyY, day ? 70 : 40, day ? "255, 236, 190" : "220, 230, 255", day ? 0.55 : 0.28);
  dot(main, day ? mix("#fff7da", "#ffad66", low) : "#f3f0e4", bodyX, bodyY, day ? 9 : 8.5);
  if (!day) dot(main, mix(colors.top, colors.bottom, clamp(bodyY / B)), bodyX + 4, bodyY - 2.5, 7.6);

  for (const ctx of [art, halo]) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }
  const pen: Pen = { c: art, g: halo, l };

  const shown: [number, number][] = [];
  if (elapsed < 900 && scene.prev !== scene.city) shown.push([scene.prev, -1]);
  shown.push([scene.city, 1]);

  const clip = (y: number, h: number) => {
    for (const ctx of [art, halo]) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y, W, h);
      ctx.clip();
    }
  };
  const unclip = () => {
    art.restore();
    halo.restore();
  };

  for (const [index, direction] of shown) {
    const city = cities[index];
    const lift = (x: number, h: number) => {
      if (elapsed === Infinity) return 0;
      if (direction < 0) {
        const p = clamp((elapsed - (x / W) * 220) / 480);
        return p * p * p * (h + 30);
      }
      const p = clamp((elapsed - 300 - (x / W) * 460) / 800);
      return (1 - p) ** 3 * (h + 30);
    };
    clip(0, B);
    // Scale the landmarks and their lights together around the right horizon.
    const zoom = city.zone === "Europe/London" ? 1.18 : 1.3;
    for (const ctx of [art, halo]) {
      ctx.translate(W, B);
      ctx.scale(zoom, zoom);
      ctx.translate(-W, -B);
    }
    for (const piece of city.pieces) at(pen, piece.x, B + lift(piece.x, piece.h), () => piece.draw(pen));
    unclip();
    clip(B - 16, H - B + 16);
    at(pen, 0, B + lift(W / 2, H - B), () => city.ground(pen));
    unclip();
    if (direction > 0) {
      art.globalAlpha = elapsed === Infinity ? 1 : clamp((elapsed - 900) / 600);
      city.air(pen);
      art.globalAlpha = 1;
    }
  }

  art.setTransform(1, 0, 0, 1, 0, 0);
  art.globalCompositeOperation = "source-atop";
  if (night > 0.01) R(art, `rgba(20, 40, 110, ${0.22 * night})`, 0, 0, width, height);
  if (dusk > 0.01) R(art, `rgba(255, 128, 80, ${0.22 * dusk})`, 0, 0, width, height);
  art.globalCompositeOperation = "source-over";

  main.setTransform(1, 0, 0, 1, 0, 0);
  if (night > 0.01) main.filter = `brightness(${1 - 0.58 * night}) contrast(${1 + 0.12 * night}) saturate(${1 - 0.15 * night})`;
  main.drawImage(art.canvas, 0, 0);
  main.filter = "none";
  main.drawImage(halo.canvas, 0, 0);
}
