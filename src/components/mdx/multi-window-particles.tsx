"use client";

import { useEffect, useRef, useState } from "react";

// Every window (or every embedded canvas) is a "peer". Peers share where they
// sit on the physical screen, plus their cursor and clicks, then each one
// draws the same scene in screen coordinates. Particle positions come only
// from the shared clock and the shared peer list, so every window computes
// identical particles and the scene lines up across the gap between windows.

type Point = { x: number; y: number };

type PeerState = {
  id: string;
  hue: number;
  x: number; // screen-space left of the canvas, in CSS pixels
  y: number; // screen-space top of the canvas
  w: number;
  h: number;
  cursor: Point | null; // screen-space pointer, when it is over this canvas
};

type Peer = PeerState & { seen: number };
type Pulse = Point & { at: number; hue: number };

type Message =
  | { type: "state"; peer: PeerState }
  | { type: "hello"; id: string }
  | { type: "bye"; id: string }
  | { type: "pulse"; pulse: Pulse };

const CHANNEL = "uicraft-multi-window-particles";
const STALE_MS = 3_000;
const SPHERE_POINTS = 1_100;
const RING_POINTS = 420;
const HALO_POINTS = 260;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const CURSOR_RADIUS = 110;
const PULSE_SPEED = 700; // px per second
const PULSE_LIFE = 2_200; // ms

const random = (seed: number) => {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43_758.5453;
  return value - Math.floor(value);
};

const hashHue = (id: string) => {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(hash) % 360;
};

const blobRadius = (peer: { w: number; h: number }) => Math.max(45, Math.min(150, Math.min(peer.w, peer.h) * 0.2));

// Where the page's content area starts on the monitor. screenX/Y point at the
// outer window, so add the browser chrome (tabs, address bar) above the page.
function contentOrigin() {
  const chromeX = Math.max(0, (window.outerWidth - window.innerWidth) / 2);
  const chromeY = Math.max(0, window.outerHeight - window.innerHeight - chromeX);
  return { x: window.screenX + chromeX, y: window.screenY + chromeY };
}

export function MultiWindowParticles({ className, style }: { className?: string; style?: React.CSSProperties }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [count, setCount] = useState(1);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const id = Math.random().toString(36).slice(2, 10);
    const hue = hashHue(id);
    const peers = new Map<string, Peer>();
    // Smoothed positions so remote windows glide instead of jumping between messages.
    const shown = new Map<string, { cx: number; cy: number; r: number }>();
    let pulses: Pulse[] = [];
    const channel = "BroadcastChannel" in window ? new BroadcastChannel(CHANNEL) : null;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frozenTime = Date.now() / 1000;

    let self: PeerState = { id, hue, x: 0, y: 0, w: 0, h: 0, cursor: null };
    let pointer: Point | null = null; // in canvas-local CSS pixels
    let scale = 1;
    let lastSent = "";
    let lastSentAt = 0;
    let frame = 0;
    let width = 0;
    let height = 0;
    let lastCount = 1;
    let previousOrigin: Point | null = null;

    const post = (message: Message) => channel?.postMessage(message);

    const measure = () => {
      const rect = canvas.getBoundingClientRect();
      const origin = contentOrigin();
      const x = origin.x + rect.left;
      const y = origin.y + rect.top;
      self = {
        id,
        hue,
        x,
        y,
        w: rect.width,
        h: rect.height,
        cursor: pointer ? { x: x + pointer.x, y: y + pointer.y } : null,
      };
      scale = Math.min(window.devicePixelRatio || 1, 2);
      if (rect.width !== width || rect.height !== height) {
        width = rect.width;
        height = rect.height;
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        previousOrigin = null;
      }
    };

    const broadcast = (force = false) => {
      const key = `${self.x}|${self.y}|${self.w}|${self.h}|${self.cursor?.x}|${self.cursor?.y}`;
      const now = performance.now();
      if (force || key !== lastSent || now - lastSentAt > 500) {
        post({ type: "state", peer: self });
        lastSent = key;
        lastSentAt = now;
      }
    };

    if (channel) {
      channel.onmessage = (event: MessageEvent<Message>) => {
        const message = event.data;
        if (message.type === "state") peers.set(message.peer.id, { ...message.peer, seen: Date.now() });
        if (message.type === "hello") broadcast(true);
        if (message.type === "bye") peers.delete(message.id);
        if (message.type === "pulse") pulses.push(message.pulse);
      };
    }

    const onPointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const onPointerLeave = () => {
      pointer = null;
    };
    const onPointerDown = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const pulse = { x: self.x + event.clientX - rect.left, y: self.y + event.clientY - rect.top, at: Date.now(), hue };
      pulses.push(pulse);
      post({ type: "pulse", pulse });
    };
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerleave", onPointerLeave);
    canvas.addEventListener("pointerdown", onPointerDown);

    const draw = () => {
      measure();
      broadcast();

      const now = Date.now();
      for (const [key, peer] of peers) if (now - peer.seen > STALE_MS) peers.delete(key);
      pulses = pulses.filter((pulse) => now - pulse.at < PULSE_LIFE);

      const all: PeerState[] = [self, ...peers.values()].sort((a, b) => a.id.localeCompare(b.id));
      if (all.length !== lastCount) {
        lastCount = all.length;
        setCount(all.length);
      }

      const blobs = all.map((peer) => {
        const target = { cx: peer.x + peer.w / 2, cy: peer.y + peer.h / 2, r: blobRadius(peer) };
        const previous = shown.get(peer.id);
        const next = peer.id === id || !previous
          ? target
          : {
              cx: previous.cx + (target.cx - previous.cx) * 0.35,
              cy: previous.cy + (target.cy - previous.cy) * 0.35,
              r: previous.r + (target.r - previous.r) * 0.35,
            };
        shown.set(peer.id, next);
        return { ...next, hue: peer.hue, seed: hashHue(peer.id) };
      });
      for (const key of shown.keys()) if (!all.some((peer) => peer.id === key)) shown.delete(key);
      const cursors = all.flatMap((peer) => (peer.cursor ? [peer.cursor] : []));

      const t = reducedMotion ? frozenTime : now / 1000;

      // Every cursor pushes particles aside; every click sends out a ring wave.
      // Both are shared, so the same push shows up in every window.
      const displace = (x: number, y: number): Point => {
        let ox = 0;
        let oy = 0;
        for (const cursor of cursors) {
          const dx = x - cursor.x;
          const dy = y - cursor.y;
          const d = Math.hypot(dx, dy);
          if (d < CURSOR_RADIUS && d > 0.001) {
            const push = (1 - d / CURSOR_RADIUS) ** 2 * 60;
            ox += (dx / d) * push;
            oy += (dy / d) * push;
          }
        }
        for (const pulse of pulses) {
          const dx = x - pulse.x;
          const dy = y - pulse.y;
          const d = Math.hypot(dx, dy);
          const age = (now - pulse.at) / 1000;
          const front = age * PULSE_SPEED;
          const gap = Math.abs(d - front);
          if (gap < 70 && d > 0.001) {
            const push = (1 - gap / 70) * 34 * (1 - age / (PULSE_LIFE / 1000));
            ox += (dx / d) * push;
            oy += (dy / d) * push;
          }
        }
        return { x: x + ox, y: y + oy };
      };

      // Motion trails: instead of clearing, darken the last frame a little.
      // When this window moves, slide the old frame the other way first so the
      // trails stay pinned to the screen rather than smearing with the window.
      context.setTransform(1, 0, 0, 1, 0, 0);
      if (previousOrigin && (previousOrigin.x !== self.x || previousOrigin.y !== self.y)) {
        context.globalCompositeOperation = "copy";
        context.drawImage(canvas, (previousOrigin.x - self.x) * scale, (previousOrigin.y - self.y) * scale);
      }
      previousOrigin = { x: self.x, y: self.y };
      context.globalCompositeOperation = "source-over";
      context.fillStyle = reducedMotion ? "#05060a" : "rgba(5, 6, 10, 0.24)";
      context.fillRect(0, 0, canvas.width, canvas.height);

      // Shift the whole screen-space scene so this window shows only its own slice.
      context.setTransform(scale, 0, 0, scale, -self.x * scale, -self.y * scale);
      context.globalCompositeOperation = "lighter";

      // Streams first, so the spheres sit on top of where they connect.
      for (let a = 0; a < blobs.length; a++) {
        for (let b = a + 1; b < blobs.length; b++) {
          const from = blobs[a];
          const to = blobs[b];
          const dx = to.cx - from.cx;
          const dy = to.cy - from.cy;
          const distance = Math.hypot(dx, dy) || 1;
          const nx = -dy / distance;
          const ny = dx / distance;
          const pairSeed = from.seed * 7 + to.seed * 13;
          const closeness = Math.max(0, Math.min(1, 1 - distance / 2_200));
          const total = Math.round(Math.min(1_600, 500 + distance * 0.8));
          const bow = (random(pairSeed) - 0.5) * distance * 0.25 + Math.sin(t * 0.6) * 18;
          const mx = (from.cx + to.cx) / 2 + nx * bow;
          const my = (from.cy + to.cy) / 2 + ny * bow;

          for (let i = 0; i < total; i++) {
            const seed = pairSeed * 1_000 + i;
            const forward = i % 2 === 0;
            // Constant speed in pixels, so long gaps don't make particles race.
            const speed = (120 + random(seed) * 90) / distance;
            const phase = (t * speed + random(seed + 1)) % 1;
            const p = forward ? phase : 1 - phase;
            const u = 1 - p;

            // Point on the curved centre line and its direction.
            const cx = u * u * from.cx + 2 * u * p * mx + p * p * to.cx;
            const cy = u * u * from.cy + 2 * u * p * my + p * p * to.cy;
            const tx = 2 * u * (mx - from.cx) + 2 * p * (to.cx - mx);
            const ty = 2 * u * (my - from.cy) + 2 * p * (to.cy - my);
            const tl = Math.hypot(tx, ty) || 1;
            const px = -ty / tl;
            const py = tx / tl;

            // Two strands twist around the line like a double helix, widest in the middle.
            const spark = random(seed + 2) < 0.18;
            const strand = i % 4 < 2 ? 0 : Math.PI;
            const twist = p * distance * 0.035 - t * 2.4 + strand;
            const tube = (8 + 26 * Math.sin(p * Math.PI)) * (spark ? 1.8 + random(seed + 5) * 1.5 : 1);
            const offset = spark ? (random(seed + 6) - 0.5) * 2 * tube : Math.cos(twist) * tube;
            const depth = spark ? 0.5 : (Math.sin(twist) + 1) / 2;

            const point = displace(cx + px * offset, cy + py * offset);
            const fade = Math.sin(phase * Math.PI);
            const alpha = fade * (0.2 + 0.6 * depth) * (0.55 + 0.45 * closeness);
            const hueMix = from.hue + (((to.hue - from.hue + 540) % 360) - 180) * p;
            context.fillStyle = `hsla(${hueMix}, 95%, ${62 + depth * 18}%, ${alpha})`;
            const size = (spark ? 0.9 : 1 + depth * 1.4) * (0.8 + random(seed + 3) * 0.6);
            context.fillRect(point.x, point.y, size, size);
          }
        }
      }

      for (const blob of blobs) {
        const { cx, cy, r } = blob;
        const pulseBeat = 1 + 0.04 * Math.sin(t * 2.2 + blob.seed);

        // Trails keep about 1/0.24 of each frame, so glows are drawn faint and build up.
        const glow = context.createRadialGradient(cx, cy, 0, cx, cy, r * 2.4);
        glow.addColorStop(0, `hsla(${blob.hue}, 100%, 75%, ${reducedMotion ? 0.32 : 0.15})`);
        glow.addColorStop(0.35, `hsla(${blob.hue}, 95%, 55%, ${reducedMotion ? 0.12 : 0.05})`);
        glow.addColorStop(1, `hsla(${blob.hue}, 90%, 50%, 0)`);
        context.fillStyle = glow;
        context.fillRect(cx - r * 2.4, cy - r * 2.4, r * 4.8, r * 4.8);

        const core = context.createRadialGradient(cx, cy, 0, cx, cy, r * 0.45);
        core.addColorStop(0, `rgba(255, 255, 255, ${reducedMotion ? 0.55 : 0.3})`);
        core.addColorStop(1, `hsla(${blob.hue}, 100%, 70%, 0)`);
        context.fillStyle = core;
        context.fillRect(cx - r * 0.5, cy - r * 0.5, r, r);

        // Rotation shared by the sphere and its ring: spin around Y, tilt around X.
        const spin = t * 0.35 + blob.seed;
        const tilt = 0.45 + Math.sin(t * 0.25 + blob.seed) * 0.25;
        const cosS = Math.cos(spin);
        const sinS = Math.sin(spin);
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);
        const project = (x: number, y: number, z: number) => {
          const x1 = x * cosS + z * sinS;
          const z1 = -x * sinS + z * cosS;
          const y2 = y * cosT - z1 * sinT;
          const z2 = y * sinT + z1 * cosT;
          const perspective = 1 + z2 * 0.18;
          return { x: cx + x1 * r * perspective, y: cy + y2 * r * perspective, depth: (z2 + 1) / 2 };
        };

        // A Fibonacci sphere spreads points evenly over the surface.
        context.fillStyle = `hsl(${blob.hue}, 100%, 78%)`;
        for (let i = 0; i < SPHERE_POINTS; i++) {
          const y = 1 - (2 * (i + 0.5)) / SPHERE_POINTS;
          const ring = Math.sqrt(1 - y * y);
          const angle = i * GOLDEN_ANGLE;
          const wobble = pulseBeat * (1 + 0.07 * Math.sin(t * 2.6 + y * 7 + angle));
          const projected = project(Math.cos(angle) * ring * wobble, y * wobble, Math.sin(angle) * ring * wobble);
          const point = displace(projected.x, projected.y);
          context.globalAlpha = 0.12 + projected.depth * 0.8;
          const size = 0.7 + projected.depth * 1.6;
          context.fillRect(point.x, point.y, size, size);
        }

        // A thin orbit ring, like a planet's.
        context.fillStyle = `hsl(${(blob.hue + 40) % 360}, 100%, 72%)`;
        for (let i = 0; i < RING_POINTS; i++) {
          const seed = blob.seed * 1_000 + i;
          const angle = (i / RING_POINTS) * Math.PI * 2 + t * 0.6;
          const radius = 1.55 + random(seed) * 0.25;
          const projected = project(Math.cos(angle) * radius, (random(seed + 1) - 0.5) * 0.04, Math.sin(angle) * radius);
          const point = displace(projected.x, projected.y);
          context.globalAlpha = 0.08 + projected.depth * 0.6;
          context.fillRect(point.x, point.y, 1.2, 1.2);
        }

        // Loose dust drifting out from the sphere and fading away.
        context.fillStyle = `hsl(${blob.hue}, 90%, 70%)`;
        for (let i = 0; i < HALO_POINTS; i++) {
          const seed = blob.seed * 2_000 + i;
          const life = (t * (0.08 + random(seed) * 0.1) + random(seed + 1)) % 1;
          const angle = random(seed + 2) * Math.PI * 2 + t * 0.1;
          const radius = r * (1.05 + life * 1.6);
          const point = displace(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
          context.globalAlpha = (1 - life) * 0.5;
          context.fillRect(point.x, point.y, 1, 1);
        }
        context.globalAlpha = 1;
      }

      // Click waves render as a faint expanding ring.
      for (const pulse of pulses) {
        const age = (now - pulse.at) / 1000;
        context.strokeStyle = `hsla(${pulse.hue}, 100%, 75%, ${0.35 * (1 - age / (PULSE_LIFE / 1000))})`;
        context.lineWidth = 1.5;
        context.beginPath();
        context.arc(pulse.x, pulse.y, age * PULSE_SPEED, 0, Math.PI * 2);
        context.stroke();
      }

      frame = requestAnimationFrame(draw);
    };

    measure();
    post({ type: "hello", id });
    broadcast(true);
    frame = requestAnimationFrame(draw);

    // rAF pauses in hidden tabs; keep announcing so other windows still see this one.
    const heartbeat = window.setInterval(() => {
      measure();
      broadcast(true);
    }, 1_000);
    const leave = () => post({ type: "bye", id });
    window.addEventListener("pagehide", leave);

    return () => {
      cancelAnimationFrame(frame);
      window.clearInterval(heartbeat);
      window.removeEventListener("pagehide", leave);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("pointerdown", onPointerDown);
      leave();
      channel?.close();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={`Glowing particle spheres, one per open window. ${count} window${count === 1 ? "" : "s"} connected.`}
      className={className}
      style={{ display: "block", width: "100%", height: "100%", touchAction: "none", cursor: "crosshair", ...style }}
    />
  );
}

export function MultiWindowParticlesDemo() {
  const openWindow = () => {
    const width = Math.round(Math.min(560, window.innerWidth * 0.6));
    const height = Math.round(Math.min(560, window.innerHeight * 0.8));
    const left = Math.round(window.screenX + window.outerWidth + 24);
    const top = Math.round(window.screenY + 60);
    window.open(
      window.location.pathname,
      `multi-window-${Date.now()}`,
      `popup,width=${width},height=${height},left=${left},top=${top}`,
    );
  };

  return (
    <main style={{ position: "fixed", inset: 0, background: "#05060a", color: "#e8e9ee", fontFamily: "var(--font-geist-sans), system-ui, sans-serif" }}>
      <MultiWindowParticles />
      <div style={{ position: "absolute", left: 16, bottom: 16, right: 16, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, pointerEvents: "none" }}>
        <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: "rgb(232 233 238 / 60%)", maxWidth: 380 }}>
          Open a second window and drag them around. Move your cursor through the particles, or click to send a shockwave. Both reach every window.
        </p>
        <button
          type="button"
          onClick={openWindow}
          style={{ pointerEvents: "auto", border: "1px solid rgb(232 233 238 / 25%)", background: "rgb(232 233 238 / 8%)", color: "inherit", padding: "8px 14px", fontSize: 12, cursor: "pointer" }}
        >
          Open another window
        </button>
      </div>
    </main>
  );
}
