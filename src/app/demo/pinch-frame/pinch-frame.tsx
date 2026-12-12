"use client";

import type { HandLandmarker, NormalizedLandmark } from "@mediapipe/tasks-vision";
import { Camera, CameraOff } from "lucide-react";
import Image from "next/image";
import { useEffect, useEffectEvent, useRef, useState, type PointerEvent } from "react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";

import { createFrameRenderer } from "./frame-renderer";
import { usePeel, type Frame, type Point } from "./peel";
import { SHADER_EFFECTS } from "./shaders";

const WASM_ROOT = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/wasm";
const HAND_MODEL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

const cssFilters = [
  { value: "mono", label: "Mono", css: "grayscale(1) contrast(1.2)" },
  { value: "sepia", label: "Sepia", css: "sepia(1) saturate(1.3)" },
  { value: "invert", label: "Invert", css: "invert(1)" },
] as const;
const filters = [...cssFilters, ...SHADER_EFFECTS];
type Filter = (typeof filters)[number]["value"];
type Connection = { start: number; end: number };

const sampleFrame: Frame = { left: 0.27, top: 0.22, width: 0.46, height: 0.56 };
const clamp = (value: number) => Math.max(0, Math.min(1, value));

function videoPosition(point: Point, video: HTMLVideoElement): Point {
  const { videoWidth, videoHeight, clientWidth, clientHeight } = video;
  const scale = Math.max(clientWidth / videoWidth, clientHeight / videoHeight);
  return {
    x: 0.5 + ((0.5 - point.x) * videoWidth * scale) / clientWidth,
    y: 0.5 + ((point.y - 0.5) * videoHeight * scale) / clientHeight,
  };
}

function frameBetween(a: Point, b: Point): Frame {
  return {
    left: Math.min(a.x, b.x),
    top: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

function pinchPoint(hand: NormalizedLandmark[], video: HTMLVideoElement, holding: boolean) {
  const { videoWidth, videoHeight } = video;
  const [wrist, thumb, index, middleKnuckle] = [hand[0], hand[4], hand[8], hand[9]];
  const distance = (a: Point, b: Point) =>
    Math.hypot((a.x - b.x) * videoWidth, (a.y - b.y) * videoHeight);
  const palmSize = distance(wrist, middleKnuckle);

  // Give a pinch that is already active a wider margin before it releases.
  if (!palmSize || distance(thumb, index) > palmSize * (holding ? 0.5 : 0.35)) return null;

  const position = videoPosition({ x: (thumb.x + index.x) / 2, y: (thumb.y + index.y) / 2 }, video);
  return { x: clamp(position.x), y: clamp(position.y) };
}

function smoothPoint(previous: Point, next: Point): Point {
  return {
    x: previous.x + (next.x - previous.x) * 0.45,
    y: previous.y + (next.y - previous.y) * 0.45,
  };
}

function drawHands(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  hands: NormalizedLandmark[][],
  connections: Connection[],
  pinches: (Point | null)[],
) {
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

  hands.forEach((hand, index) => {
    const points = hand.map((point) => {
      const position = videoPosition(point, video);
      return { x: position.x * width, y: position.y * height };
    });
    const pinch = pinches[index];
    ctx.beginPath();
    connections.forEach(({ start, end }) => {
      ctx.moveTo(points[start].x, points[start].y);
      ctx.lineTo(points[end].x, points[end].y);
    });
    ctx.strokeStyle = "#000b";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = "#f4f4f5";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    points.forEach(({ x, y }, i) => {
      const tip = i === 4 || i === 8;
      ctx.beginPath();
      ctx.arc(x, y, tip ? 4 : 1.75, 0, 2 * Math.PI);
      ctx.fillStyle = tip ? "#bef264" : "#f4f4f5";
      ctx.fill();
      if (tip) {
        ctx.strokeStyle = "#18181b";
        ctx.stroke();
      }
    });
    if (pinch) {
      ctx.beginPath();
      ctx.arc(pinch.x * width, pinch.y * height, 10, 0, 2 * Math.PI);
      ctx.strokeStyle = "#bef264";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  });
}

export function PinchFrame() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const photoRef = useRef<HTMLImageElement>(null);
  const shaderRef = useRef<HTMLCanvasElement>(null);
  const handsRef = useRef<HTMLCanvasElement>(null);
  const waitForRelease = useRef(false);
  const dragStart = useRef<{ pointerId: number; point: Point } | null>(null);
  const pointerPeel = useRef<number | null>(null);
  const handSeenAt = useRef(0);
  const [filter, setFilter] = useState<Filter>("foil");
  const [cameraOn, setCameraOn] = useState(false);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [shaderError, setShaderError] = useState(false);
  const [showHands, setShowHands] = useState(true);
  const [handCount, setHandCount] = useState(0);
  const [pinchCount, setPinchCount] = useState(0);
  const [cameraFrame, setCameraFrame] = useState<Frame | null>(null);
  const [previewFrame, setPreviewFrame] = useState<Frame | null>(sampleFrame);
  const peeling = usePeel(() => {
    if (ready) setCameraFrame(null);
    else setPreviewFrame(null);
  });

  const frame = ready ? cameraFrame : previewFrame;
  const cssFilter = cssFilters.find(({ value }) => value === filter)?.css;
  const shader = SHADER_EFFECTS.find(({ value }) => value === filter)?.value;
  const shaderActive = Boolean((shader || peeling.peel) && frame && !shaderError);
  const tracking = handCount
    ? `${handCount} ${handCount === 1 ? "hand" : "hands"} · ${pinchCount} ${pinchCount === 1 ? "pinch" : "pinches"}`
    : "No hands in view";

  const renderShader = useEffectEvent((renderer: ReturnType<typeof createFrameRenderer>, now: number, animate: boolean) => {
    const source = ready ? videoRef.current : photoRef.current;
    if (frame && source) renderer.draw(source, frame, filter, peeling.peel, now / 1000, animate);
  });

  const isHandPeeling = useEffectEvent(() => peeling.active() === "hand");
  const resetPeel = useEffectEvent(() => peeling.reset());
  const trackPeel = useEffectEvent((pinches: Point[], video: HTMLVideoElement, now: number, canGrab: boolean, handsInView: boolean) => {
    if (peeling.active() === "hand") {
      if (pinches.length === 1) {
        handSeenAt.current = now;
        peeling.move("hand", pinches[0]);
      } else if (pinches.length === 0 && (handsInView || now - handSeenAt.current > 135)) {
        peeling.finish("hand");
      }
      return true;
    }
    if (peeling.busy()) return true;
    if (pinches.length !== 1 || !canGrab || !cameraFrame || shaderError) return false;
    if (!peeling.start("hand", cameraFrame, pinches[0], video)) return false;
    handSeenAt.current = now;
    return true;
  });

  useEffect(() => {
    const canvas = shaderRef.current;
    if (!shaderActive || !canvas) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let renderer: ReturnType<typeof createFrameRenderer> | undefined;
    let lastDraw = -Infinity;
    let animation = requestAnimationFrame(draw);

    function draw(now: number) {
      try {
        renderer ??= createFrameRenderer(canvas!);
        if (now - lastDraw >= 1000 / 30) {
          renderShader(renderer, now, !reducedMotion.matches);
          lastDraw = now;
        }
        animation = requestAnimationFrame(draw);
      } catch (cause) {
        console.error("Pinch Frame shader error", cause);
        setShaderError(true);
      }
    }

    return () => {
      cancelAnimationFrame(animation);
      renderer?.dispose();
    };
  }, [shaderActive]);

  useEffect(() => {
    const video = videoRef.current;
    if (!cameraOn || !video) return;

    let active = true;
    let stream: MediaStream | undefined;
    let tracker: HandLandmarker | undefined;
    let animation = 0;
    let lastVideoTime = -1;
    let lastDetection = -Infinity;
    let previous: [Point, Point] | null = null;
    let connections: Connection[] = [];
    let drawingEnded = false;

    function fail(reason: string) {
      if (!active) return;
      setError(reason);
      setCameraOn(false);
      setReady(false);
      resetPeel();
    }

    const cameraEnded = () => fail("The camera disconnected. Try turning it on again.");

    function track(now: number) {
      if (!video || !tracker || !active) return;

      // Work on new frames only, up to 24 times per second.
      if (video.readyState >= 2 && video.currentTime !== lastVideoTime && now - lastDetection >= 1000 / 24) {
        lastVideoTime = video.currentTime;
        lastDetection = now;
        try {
          const { landmarks } = tracker.detectForVideo(video, now);
          const pinches = landmarks.map((hand) => pinchPoint(hand, video, !!previous || isHandPeeling()));
          const [a, b] = pinches;
          const held = pinches.filter((point): point is Point => point !== null);
          setHandCount(landmarks.length);
          setPinchCount(held.length);
          if (handsRef.current) drawHands(handsRef.current, video, landmarks, connections, pinches);

          if (held.length === 0) drawingEnded = false;
          if (previous && held.length === 1) drawingEnded = true;
          if (trackPeel(held, video, now, !drawingEnded, landmarks.length > 0)) {
            previous = null;
            animation = requestAnimationFrame(track);
            return;
          }
          if (!a || !b) {
            previous = null;
            waitForRelease.current = false;
          } else if (!waitForRelease.current) {
            const [left, right] = a.x < b.x ? [a, b] : [b, a];
            previous = previous
              ? [smoothPoint(previous[0], left), smoothPoint(previous[1], right)]
              : [left, right];
            const frame = frameBetween(...previous);
            if (frame.width > 0.02 && frame.height > 0.02) setCameraFrame(frame);
          }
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
        const requestedStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (!active) {
          requestedStream.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = requestedStream;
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
          baseOptions: { modelAssetPath: HAND_MODEL },
          runningMode: "VIDEO",
          numHands: 2,
        });
        if (!active) {
          landmarker.close();
          return;
        }
        tracker = landmarker;
        connections = HandLandmarker.HAND_CONNECTIONS;
        setReady(true);
        animation = requestAnimationFrame(track);
      } catch {
        fail("Couldn’t load hand tracking. Check your connection and try again.");
      }
    }

    void start();
    return () => {
      active = false;
      waitForRelease.current = false;
      cancelAnimationFrame(animation);
      stream?.getTracks().forEach((track) => {
        track.removeEventListener("ended", cameraEnded);
        track.stop();
      });
      video.srcObject = null;
      tracker?.close();
    };
  }, [cameraOn]);

  function toggleCamera() {
    setError("");
    setReady(false);
    setCameraFrame(null);
    setHandCount(0);
    setPinchCount(0);
    peeling.reset();
    pointerPeel.current = null;
    dragStart.current = null;
    setMessage("Opening camera…");
    setCameraOn(!cameraOn);
  }

  function drawPreview(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || (cameraOn && !ready)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const point = {
      x: clamp((event.clientX - rect.left) / rect.width),
      y: clamp((event.clientY - rect.top) / rect.height),
    };

    if (event.type === "pointerdown" && event.button === 0) {
      const grabbed = frame && !shaderError && peeling.start("pointer", frame, point, event.currentTarget);
      if (!grabbed && (cameraOn || peeling.busy())) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      if (grabbed) pointerPeel.current = event.pointerId;
      else dragStart.current = { pointerId: event.pointerId, point };
      return;
    }

    if (pointerPeel.current === event.pointerId) {
      peeling.move("pointer", point);
      return;
    }
    const start = dragStart.current;
    if (start?.pointerId !== event.pointerId) return;
    const next = frameBetween(start.point, point);
    if (next.width > 0.02 && next.height > 0.02) setPreviewFrame(next);
  }

  function releasePointer(event: PointerEvent<HTMLDivElement>) {
    if (pointerPeel.current === event.pointerId) {
      pointerPeel.current = null;
      peeling.finish("pointer", event.type !== "pointerup");
    }
    if (dragStart.current?.pointerId === event.pointerId) dragStart.current = null;
  }

  function clearFrame() {
    peeling.reset();
    pointerPeel.current = null;
    if (ready) {
      waitForRelease.current = pinchCount === 2;
      setCameraFrame(null);
    } else {
      setPreviewFrame(null);
    }
  }

  const instruction = ready
    ? "Pinch with both hands and spread diagonally to draw. Open your fingers to pin the frame, then pinch one edge and pull across the frame to peel it off."
    : cameraOn
      ? message
      : "Drag a frame edge inward to peel it off. Drag diagonally anywhere else to draw a new frame, or turn on the camera to use your hands.";

  return (
    <main className="min-h-dvh bg-zinc-950 px-4 py-10 text-zinc-50 sm:px-8 sm:py-16">
      <div className="mx-auto max-w-4xl">
        <h1 className="text-balance text-4xl font-semibold sm:text-5xl">Pinch Frame</h1>
        <p className="mt-3 min-h-12 max-w-xl text-pretty text-sm leading-6 text-zinc-400" role="status">
          {instruction}
        </p>

        <div
          className="relative mt-4 aspect-4/3 overflow-hidden rounded-xl bg-zinc-900 ring-1 ring-white/15 select-none sm:aspect-video"
          style={{ touchAction: cameraOn && !frame ? "auto" : "none", cursor: peeling.peel ? "grabbing" : cameraOn ? "auto" : "crosshair" }}
          onPointerDown={drawPreview}
          onPointerMove={drawPreview}
          onPointerUp={releasePointer}
          onPointerCancel={releasePointer}
          onLostPointerCapture={releasePointer}
        >
          <video
            ref={videoRef}
            className="absolute inset-0 size-full -scale-x-100 object-cover"
            style={{ visibility: ready ? "visible" : "hidden" }}
            aria-label="Mirrored camera preview"
            muted
            playsInline
          />
          {!ready && (
            <Image
              ref={photoRef}
              src="/assets/paper-transitions/bahamas.jpg"
              alt="Turquoise water around islands in the Bahamas"
              fill
              sizes="(min-width: 960px) 896px, 100vw"
              className="pointer-events-none object-cover"
              draggable={false}
            />
          )}
          {shaderActive && (
            <canvas
              ref={shaderRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 size-full"
            />
          )}
          {frame && (!peeling.peel || shaderError) && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute border border-lime-300"
              style={{
                left: `${frame.left * 100}%`,
                top: `${frame.top * 100}%`,
                width: `${frame.width * 100}%`,
                height: `${frame.height * 100}%`,
                backdropFilter: cssFilter ?? (shaderError ? cssFilters[0].css : undefined),
                WebkitBackdropFilter: cssFilter ?? (shaderError ? cssFilters[0].css : undefined),
              }}
            />
          )}
          {ready && (
            <>
              <canvas
                ref={handsRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 size-full"
                style={{ visibility: showHands ? "visible" : "hidden" }}
              />
              <div className="pointer-events-none absolute right-3 bottom-3 left-3 flex flex-wrap gap-2 text-xs text-white" aria-hidden="true">
                {showHands && <span className="rounded-md bg-zinc-950/90 px-2.5 py-1.5">{tracking}</span>}
                {cameraFrame && (
                  <span className="rounded-md bg-zinc-950/90 px-2.5 py-1.5">
                    {peeling.peel ? "Peeling frame" : pinchCount === 2 ? "Drawing frame" : "Frame pinned"}
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              items={filters}
              value={filter}
              onValueChange={(value) => {
                if (!value) return;
                setShaderError(false);
                setFilter(value);
              }}
            >
              <SelectTrigger aria-label="Frame effect" className="h-11 min-w-40 border-zinc-700 bg-zinc-900 px-3 text-zinc-100">
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false} className="border border-zinc-700 bg-zinc-900 text-zinc-100">
                <SelectGroup>
                  <SelectLabel>ReelKit effects</SelectLabel>
                  {SHADER_EFFECTS.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                </SelectGroup>
                <SelectGroup>
                  <SelectLabel>Basic filters</SelectLabel>
                  {cssFilters.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                </SelectGroup>
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="ghost"
              className="h-11 px-3 text-zinc-300 hover:bg-zinc-800 hover:text-white"
              disabled={!frame}
              onClick={clearFrame}
            >
              Clear frame
            </Button>
            {ready && (
              <Button
                type="button"
                variant="ghost"
                className="h-11 px-3 text-zinc-300 hover:bg-zinc-800 hover:text-white"
                onClick={() => setShowHands(!showHands)}
                aria-pressed={showHands}
              >
                Hand tracking
              </Button>
            )}
          </div>
          <Button
            size="lg"
            className="h-11 bg-lime-300 px-4 text-zinc-950 hover:bg-lime-200"
            onClick={toggleCamera}
          >
            {cameraOn ? <CameraOff aria-hidden="true" /> : <Camera aria-hidden="true" />}
            {ready ? "Turn off camera" : cameraOn ? "Cancel" : "Turn on camera"}
          </Button>
        </div>
        <p className="mt-3 text-pretty text-xs text-zinc-400">Camera frames are processed in your browser.</p>
        {shader && shaderError && (
          <p role="status" className="mt-3 text-pretty text-sm text-zinc-300">
            The shader couldn’t run. The frame is using Mono.
          </p>
        )}
        {error && <p role="alert" className="mt-3 text-pretty text-sm text-red-300">{error}</p>}
      </div>
    </main>
  );
}
