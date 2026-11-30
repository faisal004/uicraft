"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortraitMelt } from "./portrait-melt";

type Point = { x: number; y: number };
type Eyes = [Point, Point];
const WIDTH = 720;
const HEIGHT = 540;
const TILE = 36;
const PORTRAIT_MS = 670;
const SAMPLES = ["first", "second", "third", "fourth", "fifth", "sixth"]
  .map((name) => `/assets/portrait-morph/${name}.jpg`);
const SAMPLE_EYES: Eyes[] = [
  [{ x: 0.426, y: 0.405 }, { x: 0.64, y: 0.402 }],
  [{ x: 0.388, y: 0.397 }, { x: 0.62, y: 0.398 }],
  [{ x: 0.418, y: 0.402 }, { x: 0.602, y: 0.401 }],
  [{ x: 0.427, y: 0.382 }, { x: 0.582, y: 0.379 }],
  [{ x: 0.429, y: 0.394 }, { x: 0.62, y: 0.39 }],
  [{ x: 0.404, y: 0.367 }, { x: 0.592, y: 0.365 }],
];
const UPLOAD_EYES: Eyes = [{ x: 0.39, y: 0.42 }, { x: 0.61, y: 0.42 }];
const TARGET_EYES: Eyes = [{ x: 276, y: 229.5 }, { x: 444, y: 229.5 }];
const clamp = (value: number) => Math.max(0, Math.min(1, value));

function align(canvas: HTMLCanvasElement, photo: HTMLImageElement, eyes: Eyes) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const left = { x: eyes[0].x * photo.naturalWidth, y: eyes[0].y * photo.naturalHeight };
  const dx = eyes[1].x * photo.naturalWidth - left.x;
  const dy = eyes[1].y * photo.naturalHeight - left.y;
  const scale = (TARGET_EYES[1].x - TARGET_EYES[0].x) / Math.hypot(dx, dy);
  ctx.resetTransform();
  ctx.fillStyle = "#151515";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.translate(TARGET_EYES[0].x, TARGET_EYES[0].y);
  ctx.rotate(-Math.atan2(dy, dx));
  ctx.scale(scale, scale);
  ctx.filter = "grayscale(1)";
  ctx.drawImage(photo, -left.x, -left.y);
}

function replace<T>(items: T[], index: number, value: T) {
  return items.map((item, at) => at === index ? value : item);
}

function watchMotionPreference(onChange: () => void) {
  const query = matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const columns = WIDTH / TILE;
const rows = HEIGHT / TILE;
const tiles = Array.from({ length: columns * rows }, (_, index) => {
  const column = index % columns;
  const row = Math.floor(index / columns);
  const jitter = ((column * 41 + row * 67 + column * row * 13) % 23) / 23;
  return {
    x: column * TILE,
    y: row * TILE,
    delay: (column / columns) * 0.83 + jitter * 0.12,
    split: (row + column) % 3 === 0,
    glint: (row + column) % 2 === 0 ? "#fff" : "#000",
  };
});

function draw(canvas: HTMLCanvasElement, layers: HTMLCanvasElement[], progress: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const time = progress * layers.length;
  for (const { x, y, delay, split, glint } of tiles) {
    const row = y / HEIGHT;
    const flow = progress * 2;
    const ripple = Math.sin((row + flow) * Math.PI * 2) * 0.23
      + Math.sin((row * 2 - flow) * Math.PI * 2) * 0.065;
    const local = time - delay - ripple;
    const whole = Math.floor(local);
    const current = (whole + layers.length) % layers.length;
    const next = (current + 1) % layers.length;
    const phase = local - whole;
    const amount = clamp((phase - 0.77) / 0.23);
    const blend = amount * amount * (3 - 2 * amount);

    ctx.globalAlpha = 1;
    ctx.drawImage(layers[current], x, y, TILE, TILE, x, y, TILE, TILE);
    if (blend === 0) continue;

    ctx.globalAlpha = blend;
    ctx.drawImage(layers[next], x, y, TILE, TILE, x, y, TILE, TILE);
    ctx.globalAlpha = blend * (1 - blend) * 0.44;
    ctx.fillStyle = glint;
    ctx.fillRect(x, y, TILE, TILE);
    if (split) {
      ctx.globalAlpha = blend;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + TILE, y);
      ctx.lineTo(x + TILE, y + TILE);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(layers[next], x, y, TILE, TILE, x, y, TILE, TILE);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}

export function PortraitMorph({ thumbnail = false }: { thumbnail?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const requests = useRef(SAMPLES.map(() => 0));
  const mounted = useRef(false);
  const photoUrls = useRef(SAMPLES.map(() => ""));
  const layers = useRef<HTMLCanvasElement[] | null>(null);
  const melt = useRef<ReturnType<typeof createPortraitMelt>>(undefined);
  const [photos, setPhotos] = useState<(HTMLImageElement | null)[]>(() => SAMPLES.map(() => null));
  const [eyes, setEyes] = useState(SAMPLE_EYES);
  const [error, setError] = useState(() => SAMPLES.map(() => ""));
  const [progress, setProgress] = useState(0.255);
  const [playOverride, setPlayOverride] = useState<boolean | null>(null);
  const reducedMotion = useSyncExternalStore(watchMotionPreference,
    () => matchMedia("(prefers-reduced-motion: reduce)").matches, () => true);
  const playing = playOverride ?? (!thumbnail && !reducedMotion);

  function seek(value: number) {
    setPlayOverride(false);
    setProgress(clamp(value));
  }

  useEffect(() => {
    mounted.current = true;
    const renderer = createPortraitMelt(WIDTH, HEIGHT, SAMPLES.length);
    melt.current = renderer;
    const urls = photoUrls.current;
    const images = SAMPLES.map((src, index) => {
      const photo = new Image();
      photo.onload = () => {
        if (requests.current[index] !== 0) return;
        setPhotos((current) => replace(current, index, photo));
      };
      photo.onerror = () => setError((current) => replace(current, index, "Sample unavailable. Choose a photo."));
      photo.src = src;
      return photo;
    });
    return () => {
      mounted.current = false;
      renderer?.dispose();
      melt.current = undefined;
      for (const image of images) image.onload = image.onerror = null;
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, []);

  useEffect(() => {
    const fallback = photos.find((photo) => photo !== null);
    if (!fallback) return;
    const fallbackEyes = eyes[photos.indexOf(fallback)];
    layers.current = photos.map((photo, index) => {
      const layer = document.createElement("canvas");
      layer.width = WIDTH;
      layer.height = HEIGHT;
      align(layer, photo ?? fallback, photo ? eyes[index] : fallbackEyes);
      return layer;
    });
    melt.current?.upload(layers.current);
  }, [photos, eyes]);

  useEffect(() => {
    if (!canvas.current || !layers.current) return;
    if (!melt.current?.draw(canvas.current, progress)) draw(canvas.current, layers.current, progress % 1);
  }, [progress, photos, eyes]);

  useEffect(() => {
    if (!playing) return;
    let lastTime: number | undefined;
    let frame: number;
    function animate(now: number) {
      const elapsed = now - (lastTime ?? now);
      lastTime = now;
      setProgress((current) => (current + elapsed / (PORTRAIT_MS * SAMPLES.length)) % 1);
      frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  async function upload(index: number, file: File) {
    const request = ++requests.current[index];
    const url = URL.createObjectURL(file);
    const photo = new Image();
    photo.src = url;
    let message = "";
    let keepUrl = false;
    try {
      await photo.decode();
      if (!mounted.current || request !== requests.current[index]) return;
      URL.revokeObjectURL(photoUrls.current[index]);
      photoUrls.current[index] = url;
      keepUrl = true;
      setPhotos((current) => replace(current, index, photo));
      setEyes((current) => replace(current, index, UPLOAD_EYES));
    } catch {
      message = "Could not open this image. Try a JPG, PNG, or WebP.";
    } finally {
      if (!keepUrl) URL.revokeObjectURL(url);
      if (mounted.current && request === requests.current[index]) {
        setError((current) => replace(current, index, message));
      }
    }
  }

  function moveEye(index: number, eye: number, point: Point) {
    setEyes((current) => {
      const pair: Eyes = [...current[index]];
      const other = pair[1 - eye];
      const gap = 0.03;
      pair[eye] = {
        x: eye === 0 ? Math.min(clamp(point.x), other.x - gap) : Math.max(clamp(point.x), other.x + gap),
        y: clamp(point.y),
      };
      return replace(current, index, pair);
    });
  }

  return (
    <div className={thumbnail ? undefined : "craft-fill"} style={thumbnail ? undefined : {
      display: "grid", placeItems: "center", padding: "clamp(14px, 3vw, 36px)", boxSizing: "border-box",
    }}>
      <div style={{ width: thumbnail ? "100%" : "min(100%, 930px, max(300px, calc(133svh - 12rem)))" }}>
        <canvas
          ref={canvas}
          width={WIDTH}
          height={HEIGHT}
          role="img"
          aria-label="Black-and-white portraits changing in a rolling wave of mosaic tiles"
          style={{ display: "block", width: "100%", background: "#151515", borderRadius: 8 }}
        />
        {!thumbnail && (
          <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button type="button" onClick={() => setPlayOverride(!playing)} aria-pressed={playing}
                style={{ width: 66, padding: "5px 6px", border: "1px solid currentColor", borderRadius: 5, font: "inherit", fontSize: 12 }}>
                {playing ? "Pause" : "Play"}
              </button>
              <div
                role="slider"
                tabIndex={0}
                aria-label="Transition progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress * 100)}
                onPointerDown={(event) => {
                  if (event.button !== 0) return;
                  const track = event.currentTarget;
                  track.focus();
                  track.setPointerCapture(event.pointerId);
                  const bounds = track.getBoundingClientRect();
                  seek((event.clientX - bounds.left) / bounds.width);
                }}
                onPointerMove={(event) => {
                  const track = event.currentTarget;
                  if (!track.hasPointerCapture(event.pointerId)) return;
                  const bounds = track.getBoundingClientRect();
                  seek((event.clientX - bounds.left) / bounds.width);
                }}
                onKeyDown={(event) => {
                  const step = 0.01;
                  const shortcuts: Record<string, number> = {
                    ArrowLeft: progress - step, ArrowDown: progress - step,
                    ArrowRight: progress + step, ArrowUp: progress + step,
                    PageDown: progress - 0.1, PageUp: progress + 0.1,
                    Home: 0, End: 1,
                  };
                  if (!Object.hasOwn(shortcuts, event.key)) return;
                  event.preventDefault();
                  seek(shortcuts[event.key]);
                }}
                style={{ position: "relative", flex: 1, height: 32, cursor: "ew-resize", touchAction: "pan-y", borderRadius: 4, outlineOffset: 3 }}
              >
                <div aria-hidden="true" style={{ position: "absolute", inset: "9px 0", display: "flex", gap: 3, pointerEvents: "none" }}>
                  {SAMPLES.map((_, index) => (
                    <span key={index} style={{ position: "relative", flex: 1, overflow: "hidden", borderRadius: 2, background: "currentColor", opacity: 0.16 }} />
                  ))}
                </div>
                <div aria-hidden="true" style={{
                  position: "absolute", inset: "9px 0", display: "flex", gap: 3, pointerEvents: "none",
                  clipPath: `inset(0 ${(1 - progress) * 100}% 0 0)`,
                }}>
                  {SAMPLES.map((_, index) => (
                    <span key={index} style={{ flex: 1, borderRadius: 2, background: "#a4ba75" }} />
                  ))}
                </div>
                <span aria-hidden="true" style={{
                  position: "absolute", top: 5, bottom: 5, left: `${progress * 100}%`, width: 4,
                  borderRadius: 3, background: "#ecf4de", boxShadow: "0 0 0 1px #24271f, 0 2px 5px #0005",
                  transform: "translateX(-50%)", pointerEvents: "none",
                }} />
              </div>
              <span aria-hidden="true" style={{ fontFamily: "monospace", fontSize: 12, minWidth: "4ch", textAlign: "right" }}>{Math.round(progress * 100)}%</span>
            </div>
            <details>
              <summary style={{ cursor: "pointer", fontSize: 13 }}>Photos and eye alignment</summary>
              <p style={{ fontSize: 12, margin: "8px 0" }}>Choose front-facing photos. Drag each marker onto a pupil, or focus it and use the arrow keys.</p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 120px), 1fr))", gap: 12 }}>
                {photos.map((photo, index) => (
                  <div key={index} style={{ minWidth: 0, fontSize: 12 }}>
                    <label style={{ display: "grid", gap: 4, marginBottom: 6 }}>
                      Portrait {index + 1}
                      <input type="file" accept="image/*" style={{ width: "100%" }} onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        if (file) void upload(index, file);
                        event.currentTarget.value = "";
                      }} />
                    </label>
                    {error[index] && <p role="status">{error[index]}</p>}
                    {photo && (
                      <div style={{ position: "relative", width: "100%", aspectRatio: photo.naturalWidth / photo.naturalHeight,
                        backgroundImage: `url("${photo.src}")`, backgroundSize: "100% 100%" }}>
                        {eyes[index].map((point, eye) => (
                          <button key={eye} type="button" aria-label={`Portrait ${index + 1} ${eye === 0 ? "left" : "right"} pupil`}
                            style={{ position: "absolute", left: `${point.x * 100}%`, top: `${point.y * 100}%`, transform: "translate(-50%, -50%)",
                              width: 26, height: 26, border: "1px solid white", borderRadius: "50%", background: "#0004", color: "white",
                              boxShadow: "0 0 0 1px #000", cursor: "grab", touchAction: "none", fontSize: 12 }}
                            onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
                            onPointerMove={(event) => {
                              if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                              const bounds = event.currentTarget.parentElement!.getBoundingClientRect();
                              moveEye(index, eye, { x: (event.clientX - bounds.left) / bounds.width, y: (event.clientY - bounds.top) / bounds.height });
                            }}
                            onKeyDown={(event) => {
                              const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
                              const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
                              if (!dx && !dy) return;
                              event.preventDefault();
                              const step = event.shiftKey ? 0.02 : 0.005;
                              moveEye(index, eye, { x: point.x + dx * step, y: point.y + dy * step });
                            }}
                          >+</button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </details>
          </div>
        )}
      </div>
    </div>
  );
}
