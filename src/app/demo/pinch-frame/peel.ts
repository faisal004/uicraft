import { useEffect, useRef, useState } from "react";

export type Point = { x: number; y: number };
export type Frame = { left: number; top: number; width: number; height: number };
export type Peel = { origin: Point; direction: Point; amount: number; span: number };
type Owner = "hand" | "pointer";
type Grab = { frame: Frame; origin: Point; contact: Point; inward: Point; aspect: number };

function edgeGrab(frame: Frame, point: Point, width: number, height: number): Grab | null {
  const { left, top } = frame;
  const right = left + frame.width;
  const bottom = top + frame.height;
  const nearestX = Math.min(right, Math.max(left, point.x));
  const nearestY = Math.min(bottom, Math.max(top, point.y));
  const edges = [
    { origin: { x: left, y: nearestY }, inward: { x: 1, y: 0 } },
    { origin: { x: right, y: nearestY }, inward: { x: -1, y: 0 } },
    { origin: { x: nearestX, y: top }, inward: { x: 0, y: 1 } },
    { origin: { x: nearestX, y: bottom }, inward: { x: 0, y: -1 } },
  ];
  const distance = ({ x, y }: Point) => Math.hypot((x - point.x) * width, (y - point.y) * height);
  const closest = edges.reduce((a, b) => distance(a.origin) < distance(b.origin) ? a : b);
  const radius = Math.min(28, Math.max(12, height * 0.05));
  if (distance(closest.origin) > radius) return null;

  for (const x of [left, right]) {
    for (const y of [top, bottom]) {
      if (distance({ x, y }) < radius && Math.min(frame.width * width, frame.height * height) > radius * 3) {
        const diagonal = Math.SQRT1_2;
        return {
          frame, contact: point, origin: { x, y }, aspect: width / height,
          inward: { x: x === left ? diagonal : -diagonal, y: y === top ? diagonal : -diagonal },
        };
      }
    }
  }
  return { ...closest, frame, contact: point, aspect: width / height };
}

function pull(grab: Grab, point: Point): Peel {
  const { frame, origin, contact, inward, aspect } = grab;
  const x = (point.x - contact.x) * aspect;
  const y = point.y - contact.y;
  const forward = Math.max(0, x * inward.x + y * inward.y);
  const side = Math.max(-forward, Math.min(forward, x * -inward.y + y * inward.x));
  const distance = Math.hypot(forward, side);
  const direction = distance > 0
    ? { x: (inward.x * forward - inward.y * side) / distance, y: (inward.y * forward + inward.x * side) / distance }
    : inward;
  const farX = direction.x >= 0 ? frame.left + frame.width : frame.left;
  const farY = direction.y >= 0 ? frame.top + frame.height : frame.top;
  const span = Math.max(0.01, (farX - origin.x) * aspect * direction.x + (farY - origin.y) * direction.y);
  return { origin, direction, amount: Math.min(distance, span * 1.35), span };
}

export function usePeel(removeFrame: (owner: Owner) => void) {
  const [peel, setPeel] = useState<Peel | null>(null);
  const gesture = useRef<{ owner: Owner; grab: Grab; peel: Peel } | null>(null);
  const settlement = useRef(0);

  useEffect(() => () => cancelAnimationFrame(settlement.current), []);

  function reset() {
    cancelAnimationFrame(settlement.current);
    settlement.current = 0;
    gesture.current = null;
    setPeel(null);
  }

  function start(owner: Owner, frame: Frame, point: Point, stage: HTMLElement) {
    if (gesture.current || settlement.current) return false;
    const grab = edgeGrab(frame, point, stage.clientWidth, stage.clientHeight);
    if (!grab) return false;
    gesture.current = { owner, grab, peel: pull(grab, point) };
    return true;
  }

  function move(owner: Owner, point: Point) {
    if (gesture.current?.owner !== owner) return;
    const next = pull(gesture.current.grab, point);
    gesture.current.peel = next;
    setPeel(next.amount > 0.003 ? next : null);
  }

  function finish(owner: Owner, canceled = false) {
    if (gesture.current?.owner !== owner) return;
    const current = gesture.current.peel;
    gesture.current = null;
    const removed = !canceled && current.amount >= current.span * 0.48;
    if (current.amount <= 0.003 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPeel(null);
      if (removed) removeFrame(owner);
      return;
    }

    const startTime = performance.now();
    const target = removed ? current.span * 2.35 + 0.12 : 0;
    function settle(now: number) {
      const t = Math.min(1, (now - startTime) / (removed ? 290 : 200));
      const eased = 1 - (1 - t) ** 3;
      setPeel({ ...current, amount: current.amount + (target - current.amount) * eased });
      if (t < 1) {
        settlement.current = requestAnimationFrame(settle);
      } else {
        settlement.current = 0;
        setPeel(null);
        if (removed) removeFrame(owner);
      }
    }
    settlement.current = requestAnimationFrame(settle);
  }

  return {
    peel, start, move, finish, reset,
    active: () => gesture.current?.owner,
    busy: () => Boolean(gesture.current || settlement.current),
  };
}
