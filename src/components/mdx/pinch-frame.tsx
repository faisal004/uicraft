"use client";

import type { HandLandmarker, NormalizedLandmark } from "@mediapipe/tasks-vision";
import { Camera, CameraOff, Eraser } from "lucide-react";
import Image from "next/image";
import { useEffect, useEffectEvent, useRef, useState, type PointerEvent } from "react";

import { createFrameRenderer, type Layer, type ShaderEffect } from "./pinch-frame-renderer";
import {
  clamp, contains, frameBetween, inwardDirection, oneEuro, peelAt, peelProgress,
  type Frame, type Peel, type Point,
} from "./pinch-frame-peel";

const WASM_ROOT = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/wasm";
const HAND_MODEL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

const EFFECTS = [
  { value: "halftone", label: "Halftone" },
  { value: "foil", label: "Foil" },
  { value: "chrome", label: "Chrome" },
  { value: "plastic", label: "Plastic" },
  { value: "glass", label: "Glass" },
  { value: "fractal", label: "Fluted" },
  { value: "ascii", label: "ASCII" },
  { value: "prism", label: "Prism" },
] as const satisfies readonly { value: ShaderEffect; label: string }[];
type Effect = (typeof EFFECTS)[number]["value"];

type Owner = "hand" | "pointer";
type Phase = "idle" | "draw" | "peel";
type Sticker = { id: number; frame: Frame; effect: Effect };
type Draft = { owner: Owner; a: Point; b: Point; targetA: Point; targetB: Point };
type Grab = { id: number; owner: Owner; origin: Point; target: Point; finger: Point; direction: Point; amount: number; speed: number };
type Settle = { id: number; peel: Peel; from: number; to: number; start: number; duration: number; remove: boolean };
type Connection = { start: number; end: number };

const SAMPLE: Sticker = { id: 0, frame: { left: 0.4, top: 0.06, width: 0.3, height: 0.5 }, effect: "halftone" };
const MOVING = new Set<Effect>(["chrome", "foil", "prism", "plastic"]);
const MAX_STICKERS = 8;

function videoPosition(point: Point, video: HTMLVideoElement): Point {
  const { videoWidth, videoHeight, clientWidth, clientHeight } = video;
  const scale = Math.max(clientWidth / videoWidth, clientHeight / videoHeight);
  return {
    x: 0.5 + ((0.5 - point.x) * videoWidth * scale) / clientWidth,
    y: 0.5 + ((point.y - 0.5) * videoHeight * scale) / clientHeight,
  };
}

function pinchPoint(hand: NormalizedLandmark[], video: HTMLVideoElement, holding: boolean) {
  const { videoWidth, videoHeight } = video;
  const [wrist, thumb, index, knuckle] = [hand[0], hand[4], hand[8], hand[9]];
  const distance = (a: Point, b: Point) => Math.hypot((a.x - b.x) * videoWidth, (a.y - b.y) * videoHeight);
  const palm = distance(wrist, knuckle);
  if (!palm || distance(thumb, index) > palm * (holding ? 0.55 : 0.32)) return null;
  const position = videoPosition({ x: (thumb.x + index.x) / 2, y: (thumb.y + index.y) / 2 }, video);
  return { x: clamp(position.x), y: clamp(position.y) };
}

function drawHands(canvas: HTMLCanvasElement, hands: Point[][], pinches: (Point | null)[], connections: Connection[]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { clientWidth: width, clientHeight: height } = canvas;
  const ratio = Math.min(window.devicePixelRatio, 2);
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.lineCap = "round";

  hands.forEach((hand, i) => {
    const points = hand.map(({ x, y }) => ({ x: x * width, y: y * height }));
    ctx.beginPath();
    connections.forEach(({ start, end }) => {
      ctx.moveTo(points[start].x, points[start].y);
      ctx.lineTo(points[end].x, points[end].y);
    });
    ctx.strokeStyle = "rgb(255 255 255 / 0.22)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const [thumb, index] = [points[4], points[8]];
    const pinch = pinches[i];
    const center = { x: (thumb.x + index.x) / 2, y: (thumb.y + index.y) / 2 };
    const radius = pinch ? 9 : Math.max(10, Math.min(36, Math.hypot(thumb.x - index.x, thumb.y - index.y) / 2));

    ctx.beginPath();
    ctx.moveTo(thumb.x, thumb.y);
    ctx.lineTo(index.x, index.y);
    ctx.strokeStyle = pinch ? "rgb(190 242 100 / 0.9)" : "rgb(255 255 255 / 0.5)";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = pinch ? "#bef264" : "rgb(255 255 255 / 0.7)";
    ctx.shadowColor = pinch ? "rgb(190 242 100 / 0.8)" : "transparent";
    ctx.shadowBlur = pinch ? 14 : 0;
    ctx.stroke();
    if (pinch) {
      ctx.fillStyle = "rgb(190 242 100 / 0.35)";
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    for (const tip of [thumb, index]) {
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = pinch ? "#bef264" : "#fff";
      ctx.fill();
    }
  });
}

export function PinchFrame({ thumbnail = false }: { thumbnail?: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const photoRef = useRef<HTMLImageElement>(null);
  const shaderRef = useRef<HTMLCanvasElement>(null);
  const handsRef = useRef<HTMLCanvasElement>(null);
  const readyRef = useRef(false);
  const effectRef = useRef<Effect>("halftone");
  const nextId = useRef(1);
  const pointerId = useRef<number | null>(null);
  const scene = useRef({
    stickers: [SAMPLE] as Sticker[],
    draft: null as Draft | null,
    grab: null as Grab | null,
    settle: null as Settle | null,
    tease: true,
    hands: [] as Point[][],
    pinches: [] as (Point | null)[],
    connections: [] as Connection[],
  });
  const gesture = useRef({
    mode: "idle" as "idle" | "wait" | "draw" | "peel",
    count: 0,
    lowSince: 0,
    points: [] as Point[],
    filters: [oneEuro(), oneEuro()],
  });

  const [effect, setEffect] = useState<Effect>("halftone");
  const [stickers, setStickers] = useState<Sticker[]>([SAMPLE]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [cameraOn, setCameraOn] = useState(false);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [shaderError, setShaderError] = useState(false);
  const [handCount, setHandCount] = useState(0);

  const syncStickers = () => setStickers([...scene.current.stickers]);

  function aspect() {
    const stage = stageRef.current;
    return stage && stage.clientHeight ? stage.clientWidth / stage.clientHeight : 16 / 9;
  }

  function grabAt(point: Point, owner: Owner) {
    const s = scene.current;
    if (s.settle || s.grab) return false;
    const margin = owner === "hand" ? 0.025 : 0;
    const index = s.stickers.findLastIndex((sticker) => contains(sticker.frame, point, margin));
    if (index < 0) return false;
    const [sticker] = s.stickers.splice(index, 1);
    s.stickers.push(sticker);
    const origin = { x: clamp(point.x, sticker.frame.left, sticker.frame.left + sticker.frame.width), y: clamp(point.y, sticker.frame.top, sticker.frame.top + sticker.frame.height) };
    s.grab = {
      id: sticker.id, owner, origin, target: point, finger: origin,
      direction: inwardDirection(sticker.frame, origin, aspect()), amount: 0, speed: 0,
    };
    s.tease = false;
    setPhase("peel");
    return true;
  }

  function releaseGrab(canceled = false) {
    const s = scene.current;
    const grab = s.grab;
    s.grab = null;
    setPhase("idle");
    const sticker = grab && s.stickers.find(({ id }) => id === grab.id);
    if (!grab || !sticker) return;
    const ratio = aspect();
    const peel = peelAt(grab.origin, grab.finger, ratio, grab.direction);
    const reach = peelAt(grab.origin, grab.target, ratio, grab.direction);
    const { progress, near, far } = peelProgress(sticker.frame, reach, ratio);
    const remove = !canceled && (progress > 0.28 || (grab.speed > 0.7 && progress > 0.08));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || peel.amount < 0.002) {
      if (remove) {
        s.stickers = s.stickers.filter(({ id }) => id !== grab.id);
        syncStickers();
      }
      return;
    }
    s.settle = {
      id: grab.id, peel, from: peel.amount, start: performance.now(), remove,
      to: remove ? 2 * far + (far - near) + 0.4 : 0,
      duration: remove ? 520 : 320,
    };
  }

  function startDraft(a: Point, b: Point, owner: Owner) {
    scene.current.draft = { owner, a, b, targetA: a, targetB: b };
    scene.current.tease = false;
    setPhase("draw");
  }

  function commitDraft() {
    const s = scene.current;
    const draft = s.draft;
    s.draft = null;
    setPhase("idle");
    if (!draft) return;
    const frame = frameBetween(draft.targetA, draft.targetB);
    if (frame.width < 0.04 || frame.height < 0.04) return;
    s.stickers = [...s.stickers, { id: nextId.current++, frame, effect: effectRef.current }].slice(-MAX_STICKERS);
    syncStickers();
  }

  const renderFrame = useEffectEvent((renderer: ReturnType<typeof createFrameRenderer> | null, now: number, dt: number, reducedMotion: boolean) => {
    const s = scene.current;
    const ratio = aspect();
    const follow = (k: number) => 1 - Math.exp(-dt * k);

    if (s.draft) {
      const t = follow(s.draft.owner === "hand" ? 22 : 60);
      s.draft.a = { x: s.draft.a.x + (s.draft.targetA.x - s.draft.a.x) * t, y: s.draft.a.y + (s.draft.targetA.y - s.draft.a.y) * t };
      s.draft.b = { x: s.draft.b.x + (s.draft.targetB.x - s.draft.b.x) * t, y: s.draft.b.y + (s.draft.targetB.y - s.draft.b.y) * t };
    }

    let activePeel: { id: number; peel: Peel } | null = null;
    if (s.grab) {
      const g = s.grab;
      const t = follow(g.owner === "hand" ? 18 : 45);
      g.finger = { x: g.finger.x + (g.target.x - g.finger.x) * t, y: g.finger.y + (g.target.y - g.finger.y) * t };
      const peel = peelAt(g.origin, g.finger, ratio, g.direction);
      if (peel.amount > 0.015) g.direction = peel.direction;
      g.speed = g.speed * 0.75 + ((peel.amount - g.amount) / Math.max(dt, 1e-3)) * 0.25;
      g.amount = peel.amount;
      activePeel = { id: g.id, peel };
    } else if (s.settle) {
      const { id, peel, from, to, start, duration, remove } = s.settle;
      const t = clamp((now - start) / duration);
      const eased = remove ? t * t * (3 - 2 * t) : 1 - (1 - t) ** 3;
      activePeel = {
        id,
        peel: { ...peel, amount: from + (to - from) * eased, alpha: remove ? 1 - clamp((t - 0.55) / 0.45) : 1 },
      };
      if (t >= 1) {
        s.settle = null;
        activePeel = null;
        if (remove) {
          s.stickers = s.stickers.filter((sticker) => sticker.id !== id);
          syncStickers();
        }
      }
    } else if (s.tease && !s.draft && s.stickers.length) {
      const { id, frame } = s.stickers[s.stickers.length - 1];
      const wave = reducedMotion ? 0 : Math.sin(now / 1000 * 2.2);
      activePeel = {
        id,
        peel: {
          origin: { x: (frame.left + frame.width) * ratio - 0.002, y: frame.top + frame.height - 0.002 },
          direction: { x: -Math.SQRT1_2, y: -Math.SQRT1_2 },
          amount: 0.05 + 0.02 * wave,
          alpha: 1,
        },
      };
    }

    const layers: Layer[] = s.stickers.map(({ id, frame, effect }) => ({
      frame, effect, peel: activePeel?.id === id ? activePeel.peel : null,
    }));
    if (s.draft) {
      const frame = frameBetween(s.draft.a, s.draft.b);
      if (frame.width > 0.01 && frame.height > 0.01) layers.push({ frame, effect: effectRef.current, peel: null });
    }

    const source = readyRef.current ? videoRef.current : photoRef.current;
    if (renderer && source) {
      renderer.draw(source, layers, now / 1000, !reducedMotion && layers.some(({ effect }) => MOVING.has(effect as Effect)));
    }

    const handCanvas = handsRef.current;
    if (handCanvas) drawHands(handCanvas, readyRef.current ? s.hands : [], s.pinches, s.connections);
  });

  useEffect(() => {
    const canvas = shaderRef.current;
    if (!canvas) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let renderer: ReturnType<typeof createFrameRenderer> | null = null;
    let failed = shaderError;
    let last = performance.now();
    let animation = requestAnimationFrame(loop);

    function loop(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      try {
        if (!renderer && !failed) renderer = createFrameRenderer(canvas!);
        renderFrame(renderer, now, dt, reducedMotion.matches);
      } catch (cause) {
        console.error("Pinch Frame shader error", cause);
        renderer?.dispose();
        renderer = null;
        failed = true;
        setShaderError(true);
      }
      animation = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(animation);
      renderer?.dispose();
    };
  }, [shaderError]);

  const onHands = useEffectEvent((landmarks: NormalizedLandmark[][], video: HTMLVideoElement, now: number) => {
    const s = scene.current;
    const g = gesture.current;
    const pinches = landmarks.map((hand) => pinchPoint(hand, video, g.count > 0));
    s.hands = landmarks.map((hand) => hand.map((point) => videoPosition(point, video)));
    s.pinches = pinches;
    const raw = pinches.filter((point): point is Point => point !== null);
    setHandCount(landmarks.length);

    let changed = false;
    if (raw.length >= g.count) {
      changed = raw.length !== g.count;
      g.count = raw.length;
      g.lowSince = 0;
    } else {
      g.lowSince ||= now;
      if (now - g.lowSince > 120) {
        g.count = raw.length;
        g.lowSince = 0;
        changed = true;
      }
    }
    if (changed) g.filters.forEach((filter) => filter.reset());
    if (raw.length === g.count) {
      const ordered = raw.length === 2 ? [...raw].sort((a, b) => a.x - b.x) : raw;
      g.points = ordered.map((point, i) => g.filters[i].filter(point, now));
    }

    const n = g.count;
    const points = g.points;
    if (g.mode === "peel") {
      const grab = s.grab;
      if (!grab || grab.owner !== "hand") g.mode = n ? "wait" : "idle";
      else if (n === 0) {
        releaseGrab();
        g.mode = "idle";
      } else {
        grab.target = points.reduce((a, b) =>
          Math.hypot(a.x - grab.target.x, a.y - grab.target.y) <= Math.hypot(b.x - grab.target.x, b.y - grab.target.y) ? a : b);
      }
    } else if (g.mode === "draw") {
      const draft = s.draft;
      if (!draft || draft.owner !== "hand") g.mode = n ? "wait" : "idle";
      else if (n === 2) {
        draft.targetA = points[0];
        draft.targetB = points[1];
      } else {
        commitDraft();
        g.mode = n ? "wait" : "idle";
      }
    } else if (n === 2 && !s.draft && !s.grab) {
      startDraft(points[0], points[1], "hand");
      g.mode = "draw";
    } else if (n === 1 && g.mode === "idle") {
      g.mode = grabAt(points[0], "hand") ? "peel" : "wait";
    } else if (n === 0) {
      g.mode = "idle";
    }
  });

  const resetScene = useEffectEvent((withSample: boolean) => {
    const s = scene.current;
    s.stickers = withSample ? [{ ...SAMPLE, effect: effectRef.current }] : [];
    s.draft = null;
    s.grab = null;
    s.settle = null;
    s.tease = withSample;
    s.hands = [];
    s.pinches = [];
    gesture.current.mode = "idle";
    gesture.current.count = 0;
    pointerId.current = null;
    setPhase("idle");
    setHandCount(0);
    syncStickers();
  });

  useEffect(() => {
    const video = videoRef.current;
    if (!cameraOn || !video) return;

    let active = true;
    let stream: MediaStream | undefined;
    let tracker: HandLandmarker | undefined;
    let animation = 0;
    let lastVideoTime = -1;

    function fail(reason: string) {
      if (!active) return;
      setError(reason);
      setCameraOn(false);
    }
    const cameraEnded = () => fail("The camera disconnected. Try turning it on again.");

    function track(now: number) {
      if (!video || !tracker || !active) return;
      if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        try {
          onHands(tracker.detectForVideo(video, now).landmarks, video, now);
        } catch {
          fail("Hand tracking stopped. Try turning the camera on again.");
          return;
        }
      }
      animation = requestAnimationFrame(track);
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        fail("Camera access needs localhost or a secure HTTPS page.");
        return;
      }
      try {
        const requested = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } },
          audio: false,
        });
        if (!active) {
          requested.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = requested;
        stream.getVideoTracks().forEach((track) => track.addEventListener("ended", cameraEnded));
        video!.srcObject = stream;
        await video!.play();
      } catch (cause) {
        fail(
          cause instanceof DOMException && cause.name === "NotAllowedError"
            ? "Camera access was denied. Allow it in your browser and try again."
            : "Couldn’t open the camera. Check that it’s connected and available.",
        );
        return;
      }

      if (!active) return;
      setMessage("Loading hand tracking…");
      try {
        const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision");
        const vision = await FilesetResolver.forVisionTasks(WASM_ROOT);
        if (!active) return;
        const landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: HAND_MODEL, delegate: "GPU" },
          runningMode: "VIDEO",
          numHands: 2,
          minHandDetectionConfidence: 0.6,
          minTrackingConfidence: 0.5,
        });
        if (!active) {
          landmarker.close();
          return;
        }
        tracker = landmarker;
        scene.current.connections = HandLandmarker.HAND_CONNECTIONS;
        readyRef.current = true;
        resetScene(false);
        setReady(true);
        animation = requestAnimationFrame(track);
      } catch {
        fail("Couldn’t load hand tracking. Check your connection and try again.");
      }
    }

    void start();
    return () => {
      active = false;
      cancelAnimationFrame(animation);
      stream?.getTracks().forEach((track) => {
        track.removeEventListener("ended", cameraEnded);
        track.stop();
      });
      video.srcObject = null;
      tracker?.close();
      readyRef.current = false;
      setReady(false);
      resetScene(true);
    };
  }, [cameraOn]);

  function stagePoint(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height) };
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || (cameraOn && !ready) || pointerId.current !== null) return;
    const s = scene.current;
    if (s.grab || s.draft) return;
    const point = stagePoint(event);
    event.preventDefault();
    pointerId.current = event.pointerId;
    if (!grabAt(point, "pointer")) startDraft(point, point, "pointer");
    if (event.currentTarget.hasPointerCapture?.(event.pointerId) === false) {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {}
    }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const s = scene.current;
    const point = stagePoint(event);
    if (pointerId.current !== event.pointerId) {
      const hovering = s.stickers.some(({ frame }) => contains(frame, point));
      event.currentTarget.style.cursor = hovering ? "grab" : "crosshair";
      return;
    }
    if (s.grab?.owner === "pointer") s.grab.target = point;
    if (s.draft?.owner === "pointer") s.draft.targetB = point;
    event.currentTarget.style.cursor = s.grab ? "grabbing" : "crosshair";
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    if (pointerId.current !== event.pointerId) return;
    pointerId.current = null;
    const s = scene.current;
    if (s.grab?.owner === "pointer") releaseGrab(event.type === "pointercancel");
    if (s.draft?.owner === "pointer") commitDraft();
  }

  function chooseEffect(value: Effect) {
    effectRef.current = value;
    setEffect(value);
    setShaderError(false);
    const s = scene.current;
    const top = s.stickers[s.stickers.length - 1];
    if (top && s.grab?.id !== top.id && s.settle?.id !== top.id) {
      s.stickers = [...s.stickers.slice(0, -1), { ...top, effect: value }];
      syncStickers();
    }
  }

  function clearStickers() {
    const s = scene.current;
    s.stickers = [];
    s.grab = null;
    s.settle = null;
    s.tease = false;
    gesture.current.mode = gesture.current.count ? "wait" : "idle";
    setPhase("idle");
    syncStickers();
  }

  function toggleCamera() {
    setError("");
    setMessage("Opening camera…");
    setCameraOn(!cameraOn);
  }

  const hasStickers = stickers.length > 0;
  const hint = error
    ? error
    : cameraOn && !ready
      ? message
      : ready
        ? phase === "draw"
          ? "Open your fingers to stick it down"
          : phase === "peel"
            ? "Pull it across to peel it off"
            : handCount === 0
              ? "Raise both hands into view"
              : hasStickers
                ? "Pinch a sticker and pull to peel · pinch with both hands to draw"
                : "Pinch with both hands and pull apart to draw"
        : phase === "draw"
          ? "Let go to stick it down"
          : phase === "peel"
            ? "Pull it across to peel it off"
            : hasStickers
              ? "Grab a sticker and pull to peel it off · drag anywhere to draw"
              : "Drag anywhere to draw a sticker";

  return (
    <div
      className={`relative w-full overflow-hidden bg-zinc-950 text-zinc-50 select-none ${thumbnail ? "aspect-4/3" : "craft-fill min-h-[560px]"}`}
      inert={thumbnail}
    >
      <div
        ref={stageRef}
        className={`absolute inset-0 ${thumbnail ? "pointer-events-none" : ""}`}
        style={{ touchAction: "none", cursor: "crosshair" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onLostPointerCapture={onPointerEnd}
      >
        <video
          ref={videoRef}
          className="absolute inset-0 size-full -scale-x-100 object-cover"
          style={{ visibility: ready ? "visible" : "hidden" }}
          aria-label="Mirrored camera preview"
          muted
          playsInline
        />
        <Image
          ref={photoRef}
          src="/assets/pinch-frame/jason-lucia.jpg"
          alt="Jason leaning into a car window with a pistol while Lucia walks up behind him"
          fill
          priority={!thumbnail}
          sizes={thumbnail ? "380px" : "100vw"}
          className="pointer-events-none object-cover transition-opacity duration-500"
          style={{ opacity: ready ? 0 : 1 }}
          draggable={false}
        />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgb(0_0_0/0.45))]" />
        <canvas ref={shaderRef} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />
        {shaderError && stickers.map(({ id, frame }) => (
          <div
            key={id}
            aria-hidden="true"
            className="pointer-events-none absolute shadow-2xl ring-1 ring-white/40"
            style={{
              left: `${frame.left * 100}%`,
              top: `${frame.top * 100}%`,
              width: `${frame.width * 100}%`,
              height: `${frame.height * 100}%`,
              backdropFilter: "grayscale(1) contrast(1.2)",
              WebkitBackdropFilter: "grayscale(1) contrast(1.2)",
            }}
          />
        ))}
        <canvas ref={handsRef} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />
      </div>

      {!thumbnail && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center p-4 sm:p-6">
            <p
              role={error ? "alert" : "status"}
              className={`rounded-full px-4 py-2 text-center text-sm text-pretty shadow-lg backdrop-blur-md ${error ? "bg-red-500/20 text-red-100 ring-1 ring-red-300/30" : "bg-zinc-950/55 text-zinc-100 ring-1 ring-white/10"}`}
            >
              {hint}
            </p>
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 p-4 sm:p-6">
            <div className="pointer-events-auto flex max-w-full items-center gap-1 rounded-full bg-zinc-950/60 p-1.5 shadow-2xl ring-1 ring-white/10 backdrop-blur-md">
              <div className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Sticker effect">
                {EFFECTS.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={effect === value}
                    onClick={() => chooseEffect(value)}
                    className={`h-9 shrink-0 rounded-full px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-lime-300 ${effect === value ? "bg-white text-zinc-950" : "text-zinc-300 hover:bg-white/10 hover:text-white"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="mx-1 h-6 w-px shrink-0 bg-white/15" aria-hidden="true" />
              <button
                type="button"
                onClick={clearStickers}
                disabled={!hasStickers}
                aria-label="Clear stickers"
                className="grid size-9 shrink-0 place-items-center rounded-full text-zinc-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-lime-300 disabled:opacity-35 disabled:hover:bg-transparent"
              >
                <Eraser className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={toggleCamera}
                className="flex h-9 shrink-0 items-center gap-2 rounded-full bg-lime-300 px-3.5 text-sm font-medium text-zinc-950 transition-colors hover:bg-lime-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300"
              >
                {cameraOn ? <CameraOff className="size-4" aria-hidden="true" /> : <Camera className="size-4" aria-hidden="true" />}
                <span className="hidden sm:inline">{ready ? "Stop camera" : cameraOn ? "Cancel" : "Use your hands"}</span>
              </button>
            </div>
            <p className="text-xs text-white/60 [text-shadow:0_1px_2px_rgb(0_0_0/0.6)]">Camera frames stay in your browser.</p>
          </div>
        </>
      )}
    </div>
  );
}
