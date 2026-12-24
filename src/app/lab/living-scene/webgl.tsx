"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

import { LivingScene, useSceneControl, type SceneControl } from "./living-scene";
import { scenes } from "./scenes";

const CssFallback = dynamic(() => import("./experiments/01-lighthouse-beacon"), { ssr: false });

export const PRELUDE = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uBaseTex;
uniform sampler2D uLitTex;
uniform sampler2D uDepthTex;
uniform vec2 uRes;
uniform vec2 uMouse;
uniform vec2 uLamp;
uniform float uAspect;
uniform float uMouseIn;
uniform float uTime;
uniform float uHover;
uniform float uHold;
uniform float uLitAmt;
uniform float uReduced;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return v;
}

float depthAt(vec2 uv) {
  return texture2D(uDepthTex, uv).r;
}

vec3 worldAt(vec2 uv, float d) {
  return vec3((uv.x - 0.5) * uAspect, uv.y, 1.0 - d);
}
`;

const VERTEX = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export type FrameContext = {
  gl: WebGLRenderingContext;
  uniform: (name: string) => WebGLUniformLocation | null;
  time: number;
  dt: number;
  mouse: { x: number; y: number };
  mouseIn: number;
  pointerInside: boolean;
  hover: number;
  hold: number;
  lit: number;
  lampOn: number;
  control: SceneControl;
};

type DepthSceneProps = {
  fragment: string;
  holdMs?: number;
  onFrame?: (frame: FrameContext) => void;
};

function supportsWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? "shader compile failed");
  }
  return shader;
}

function approach(current: number, target: number, dt: number, rate: number, instant: boolean) {
  if (instant) return target;
  return current + (target - current) * (1 - Math.exp(-dt * rate));
}

function flickerAt(t: number) {
  if (t > 0.9) return 1;
  const steps = [0, 0.8, 0.1, 0.6, 0.15, 0.9, 0.5, 1];
  return steps[Math.min(steps.length - 1, Math.floor((t / 0.9) * steps.length))];
}

function SceneCanvas({ fragment, onFrame, onFail }: DepthSceneProps & { onFail: () => void }) {
  const control = useSceneControl();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(false);
  const controlRef = useRef(control);
  const onFrameRef = useRef(onFrame);

  useEffect(() => {
    controlRef.current = control;
    onFrameRef.current = onFrame;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = control.rootRef.current;
    if (!canvas || !root) return;
    const gl = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: false });
    if (!gl) {
      onFail();
      return;
    }

    let program: WebGLProgram;
    try {
      program = gl.createProgram()!;
      gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
      gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, PRELUDE + fragment));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "link failed");
    } catch (error) {
      console.error(error);
      onFail();
      return;
    }
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const locations = new Map<string, WebGLUniformLocation | null>();
    const uniform = (name: string) => {
      if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
      return locations.get(name)!;
    };

    const images = scenes.lighthouse.images!;
    const sources = [images.base, images.lit, images.depth!];
    const names = ["uBaseTex", "uLitTex", "uDepthTex"];
    let disposed = false;
    let loaded = false;

    Promise.all(sources.map(loadImage))
      .then((loadedImages) => {
        if (disposed) return;
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        loadedImages.forEach((image, index) => {
          const texture = gl.createTexture();
          gl.activeTexture(gl.TEXTURE0 + index);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
          gl.uniform1i(uniform(names[index]), index);
        });
        loaded = true;
      })
      .catch(onFail);

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const mouse = { x: 0.5, y: 0.5 };
    let pointerInside = false;
    const onMove = (event: PointerEvent) => {
      const rect = root.getBoundingClientRect();
      mouse.x = (event.clientX - rect.left) / rect.width;
      mouse.y = 1 - (event.clientY - rect.top) / rect.height;
      pointerInside = true;
    };
    const onLeave = () => {
      pointerInside = false;
    };
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerdown", onMove);
    root.addEventListener("pointerleave", onLeave);

    const state = { hover: 0, hold: 0, lit: 0, mouseIn: 0, lampOn: 0, hoverStart: -1 };
    const start = performance.now();
    let last = start;
    let frame = 0;
    let shown = false;

    const render = (now: number) => {
      frame = requestAnimationFrame(render);
      if (!loaded) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const time = (now - start) / 1000;
      const current = controlRef.current;
      const reduced = current.reducedMotion;
      const phase = current.phaseRef.current;
      const engaged = phase !== "idle";

      if (engaged && state.hoverStart < 0) state.hoverStart = time;
      if (!engaged && phase === "idle") state.hoverStart = -1;
      const flicker = state.hoverStart < 0 || reduced ? 1 : flickerAt(time - state.hoverStart);

      state.hover = approach(state.hover, engaged ? 1 : 0, dt, 6, reduced);
      state.hold = current.holdRef.current;
      state.lit = approach(state.lit, phase === "lit" ? 1 : 0, dt, 2.2, reduced);
      state.mouseIn = approach(state.mouseIn, pointerInside ? 1 : 0, dt, 5, reduced);
      const lampTarget = phase === "lit" ? 1 : engaged ? (0.45 + 0.55 * state.hold) * flicker : 0;
      state.lampOn = approach(state.lampOn, lampTarget, dt, phase === "hold" ? 30 : 8, reduced);

      gl.uniform2f(uniform("uRes"), canvas.width, canvas.height);
      gl.uniform2f(uniform("uMouse"), mouse.x, mouse.y);
      gl.uniform2f(uniform("uLamp"), current.scene.lights[0]?.x ?? 0.74, 1 - (current.scene.lights[0]?.y ?? 0.205));
      gl.uniform1f(uniform("uAspect"), canvas.width / canvas.height);
      gl.uniform1f(uniform("uMouseIn"), state.mouseIn);
      gl.uniform1f(uniform("uTime"), reduced ? 0 : time);
      gl.uniform1f(uniform("uHover"), state.hover);
      gl.uniform1f(uniform("uHold"), state.hold);
      gl.uniform1f(uniform("uLitAmt"), state.lit);
      gl.uniform1f(uniform("uReduced"), reduced ? 1 : 0);

      onFrameRef.current?.({
        gl,
        uniform,
        time,
        dt,
        mouse,
        mouseIn: state.mouseIn,
        pointerInside,
        hover: state.hover,
        hold: state.hold,
        lit: state.lit,
        lampOn: state.lampOn,
        control: current,
      });

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!shown) {
        shown = true;
        setReady(true);
      }
    };
    frame = requestAnimationFrame(render);

    const onLost = (event: Event) => {
      event.preventDefault();
      onFail();
    };
    canvas.addEventListener("webglcontextlost", onLost);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerdown", onMove);
      root.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("webglcontextlost", onLost);
    };
  }, [control.rootRef, fragment, onFail]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        inset: 0,
        width: "100%",
        height: "100%",
        opacity: ready ? 1 : 0,
        transition: "opacity 0.4s ease",
      }}
    />
  );
}

export function DepthScene({ fragment, holdMs, onFrame }: DepthSceneProps) {
  const [failed, setFailed] = useState(() => !supportsWebGL());
  const [onFail] = useState(() => () => setFailed(true));

  if (failed) {
    return (
      <div>
        <CssFallback />
        <p className="mt-3 text-xs text-white/45">WebGL isn&apos;t available here, so this is the CSS version.</p>
      </div>
    );
  }

  return (
    <LivingScene scene="lighthouse" holdMs={holdMs} showLights={false}>
      <SceneCanvas fragment={fragment} onFrame={onFrame} onFail={onFail} />
    </LivingScene>
  );
}
