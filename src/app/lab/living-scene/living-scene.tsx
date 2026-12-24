"use client";

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { scenes, type SceneConfig, type SceneId } from "./scenes";
import "./living-scene.css";

export type ScenePhase = "idle" | "hover" | "hold" | "lit";

export type SceneControl = {
  phase: ScenePhase;
  phaseRef: RefObject<ScenePhase>;
  holdRef: RefObject<number>;
  rootRef: RefObject<HTMLDivElement | null>;
  reducedMotion: boolean;
  scene: SceneConfig;
  reset: () => void;
};

type LivingSceneProps = {
  scene: SceneId;
  holdMs?: number;
  showImages?: boolean;
  showLights?: boolean;
  className?: string;
  copy?: Partial<Pick<SceneConfig, "eyebrow" | "headline" | "body" | "cta" | "doneLabel" | "toast">>;
  children?: ReactNode;
};

const SceneContext = createContext<SceneControl | null>(null);

export function useSceneControl() {
  const control = use(SceneContext);
  if (!control) throw new Error("useSceneControl must be used inside <LivingScene>");
  return control;
}

const reducedQuery = "(prefers-reduced-motion: reduce)";

function subscribeReduced(callback: () => void) {
  const media = window.matchMedia(reducedQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

export function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(reducedQuery).matches,
    () => false,
  );
}

export function LivingScene({
  scene: sceneId,
  holdMs = 1400,
  showImages = true,
  showLights = true,
  className,
  copy,
  children,
}: LivingSceneProps) {
  const scene = { ...scenes[sceneId], ...copy };
  const reducedMotion = useReducedMotion();

  const [hovered, setHovered] = useState(false);
  const [pressing, setPressing] = useState(false);
  const [lit, setLit] = useState(false);
  const [toast, setToast] = useState(false);

  const phase: ScenePhase = lit ? "lit" : pressing ? "hold" : hovered ? "hover" : "idle";

  const rootRef = useRef<HTMLDivElement | null>(null);
  const holdRef = useRef(0);
  const phaseRef = useRef<ScenePhase>(phase);
  const pressStart = useRef(0);
  const frame = useRef(0);
  const toastTimer = useRef<number | undefined>(undefined);
  const litRef = useRef(false);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const writeHold = useCallback((value: number) => {
    holdRef.current = value;
    rootRef.current?.style.setProperty("--ls-hold", value.toFixed(4));
  }, []);

  const payoff = useCallback(() => {
    setPressing(false);
    if (litRef.current) return;
    litRef.current = true;
    setLit(true);
    window.clearTimeout(toastTimer.current);
    setToast(true);
    toastTimer.current = window.setTimeout(() => setToast(false), 2800);
  }, []);

  const reset = () => {
    window.clearTimeout(toastTimer.current);
    setToast(false);
    litRef.current = false;
    setLit(false);
    setPressing(false);
    setHovered(false);
    writeHold(0);
  };

  useEffect(() => {
    cancelAnimationFrame(frame.current);
    if (lit) {
      writeHold(1);
      return;
    }

    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (pressing) {
        const value = Math.min(1, (now - pressStart.current) / holdMs);
        writeHold(value);
        if (value >= 1) {
          payoff();
          return;
        }
      } else {
        const value = Math.max(0, holdRef.current - dt / (holdMs * 0.5));
        writeHold(value);
        if (value <= 0) return;
      }
      frame.current = requestAnimationFrame(tick);
    };

    if (pressing || holdRef.current > 0) frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [pressing, lit, holdMs, payoff, writeHold]);

  useEffect(() => {
    if (!pressing) return;
    const end = () => setPressing(false);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("blur", end);
    return () => {
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("blur", end);
    };
  }, [pressing]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const startPress = useCallback(
    (holdFrom: number) => {
      if (lit) return;
      pressStart.current = performance.now() - holdFrom * holdMs;
      setPressing(true);
    },
    [lit, holdMs],
  );

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    setHovered(true);
    startPress(holdRef.current);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === " " && !event.repeat) startPress(holdRef.current);
  };

  const onKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === " " && pressing) payoff();
  };

  const control: SceneControl = {
    phase,
    phaseRef,
    holdRef,
    rootRef,
    reducedMotion,
    scene,
    reset,
  };

  return (
    <div
      ref={rootRef}
      className={["ls-card", className].filter(Boolean).join(" ")}
      data-phase={phase}
      data-reduced={reducedMotion || undefined}
      style={{ "--ls-hold": 0, "--ls-sky": scene.sky, "--ls-hold-ms": `${holdMs}ms` } as CSSProperties}
    >
      <div className="ls-stage" aria-hidden="true">
        {showImages && scene.images ? (
          <>
            <img className="ls-base" src={scene.images.base} alt="" draggable={false} />
            <img className="ls-lit" src={scene.images.lit} alt="" draggable={false} />
          </>
        ) : null}
        {showLights
          ? scene.lights.map((light, index) => (
              <span
                key={index}
                className="ls-light"
                style={
                  {
                    "--x": `${light.x * 100}%`,
                    "--y": `${light.y * 100}%`,
                    "--c": light.color,
                    "--r": `${light.radius * 100}cqw`,
                    "--i": index,
                  } as CSSProperties
                }
              />
            ))
          : null}
        <SceneContext value={control}>{children}</SceneContext>
      </div>

      <div className="ls-overlay">
        <p className="ls-eyebrow">{scene.eyebrow}</p>
        <h2 className="ls-headline">{scene.headline}</h2>
        <p className="ls-body">{scene.body}</p>
        <button
          type="button"
          className="ls-cta"
          aria-pressed={lit}
          onPointerEnter={() => setHovered(true)}
          onPointerLeave={() => setHovered(false)}
          onFocus={(event) => setHovered(event.currentTarget.matches(":focus-visible"))}
          onBlur={() => setHovered(false)}
          onPointerDown={onPointerDown}
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
          onClick={payoff}
        >
          <span className="ls-cta-fill" aria-hidden="true" />
          <span className="ls-cta-label">{lit ? scene.doneLabel : scene.cta}</span>
        </button>
      </div>

      {lit ? (
        <button type="button" className="ls-reset" onClick={reset}>
          Replay
        </button>
      ) : null}

      <div className="ls-toast" role="status" aria-live="polite" data-open={toast || undefined}>
        {toast ? scene.toast : ""}
      </div>
    </div>
  );
}
