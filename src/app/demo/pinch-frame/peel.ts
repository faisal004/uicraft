export type Point = { x: number; y: number };
export type Frame = { left: number; top: number; width: number; height: number };
export type Peel = { origin: Point; direction: Point; amount: number; alpha: number };

export const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));

export function frameBetween(a: Point, b: Point): Frame {
  return {
    left: Math.min(a.x, b.x),
    top: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

export function contains(frame: Frame, point: Point, margin = 0) {
  return point.x >= frame.left - margin && point.x <= frame.left + frame.width + margin
    && point.y >= frame.top - margin && point.y <= frame.top + frame.height + margin;
}

export function inwardDirection(frame: Frame, point: Point, aspect: number): Point {
  const x = (frame.left + frame.width / 2 - point.x) * aspect;
  const y = frame.top + frame.height / 2 - point.y;
  const length = Math.hypot(x, y);
  return length > 1e-4 ? { x: x / length, y: y / length } : { x: 1, y: 0 };
}

export function peelAt(origin: Point, finger: Point, aspect: number, fallback: Point): Peel {
  const x = (finger.x - origin.x) * aspect;
  const y = finger.y - origin.y;
  const amount = Math.hypot(x, y);
  return {
    origin: { x: origin.x * aspect, y: origin.y },
    direction: amount > 1e-4 ? { x: x / amount, y: y / amount } : fallback,
    amount,
    alpha: 1,
  };
}

export function peelProgress(frame: Frame, peel: Peel, aspect: number) {
  const { origin, direction } = peel;
  const reach = [frame.left, frame.left + frame.width].flatMap((x) =>
    [frame.top, frame.top + frame.height].map((y) =>
      (x * aspect - origin.x) * direction.x + (y - origin.y) * direction.y));
  const near = Math.min(...reach);
  const far = Math.max(...reach);
  return { progress: (peel.amount / 2 - near) / Math.max(1e-4, far - near), near, far };
}

export function oneEuro(minCutoff = 1.2, beta = 3, derivativeCutoff = 1) {
  let previous: Point | null = null;
  let speed = { x: 0, y: 0 };
  let time = 0;
  const smoothing = (cutoff: number, dt: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));

  return {
    reset() {
      previous = null;
    },
    filter(point: Point, now: number): Point {
      if (!previous) {
        previous = point;
        speed = { x: 0, y: 0 };
        time = now;
        return point;
      }
      const dt = Math.max(1e-3, (now - time) / 1000);
      time = now;
      const a = smoothing(derivativeCutoff, dt);
      speed = {
        x: speed.x + a * ((point.x - previous.x) / dt - speed.x),
        y: speed.y + a * ((point.y - previous.y) / dt - speed.y),
      };
      const b = smoothing(minCutoff + beta * Math.hypot(speed.x, speed.y), dt);
      previous = { x: previous.x + b * (point.x - previous.x), y: previous.y + b * (point.y - previous.y) };
      return previous;
    },
  };
}
