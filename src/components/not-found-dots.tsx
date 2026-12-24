"use client";

import { useEffect, useRef, useState } from "react";

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

// One dot per cell. The word is a texture read at each cell's center, so moving the point a cell reads
// from moves the word itself: the pointer pushes it aside, and every press sends a ring through it.
const FRAGMENT = `
precision highp float;
uniform vec2 uSize;
uniform float uScale;
uniform float uCell;
uniform float uTime;
uniform vec2 uPointer;
uniform float uPresence;
uniform vec3 uRipples[4];
uniform vec3 uInk;
uniform vec3 uAccent;
uniform sampler2D uWord;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uSize.y * uScale - gl_FragCoord.y) / uScale;
  vec2 cell = floor(px / uCell);
  vec2 center = (cell + 0.5) * uCell;
  float seed = hash(cell);

  vec2 away = center - uPointer;
  float near = exp(-dot(away, away) / 9000.0) * uPresence;
  vec2 shift = normalize(away + 0.001) * near * 62.0;

  float ring = 0.0;
  for (int i = 0; i < 4; i++) {
    float age = uRipples[i].z;
    vec2 out_ = center - uRipples[i].xy;
    float gap = (length(out_) - age * 720.0) / 46.0;
    float band = exp(-gap * gap) * max(0.0, 1.0 - age / 1.8) * step(0.0, age);
    shift += normalize(out_ + 0.001) * band * 26.0;
    ring += band;
  }

  // Close to the pointer the push is longer than the distance to it, so nothing lands there: a clean hole.
  float word = texture2D(uWord, (center - shift) / uSize).a * smoothstep(-4.0, 4.0, length(away) - near * 62.0);

  float beat = uTime * (0.35 + seed * 0.7) + seed * 10.0;
  float twinkle = mix(hash(cell + floor(beat) * 1.37), hash(cell + floor(beat + 1.0) * 1.37), smoothstep(0.0, 1.0, fract(beat)));
  float shown = smoothstep(0.0, 0.25, uTime - seed * 1.1);

  float lift = clamp(near * 0.8 + ring, 0.0, 1.0);
  float radius = uCell * (mix(0.1, 0.29, word) + twinkle * mix(0.03, 0.12, word) + lift * mix(0.13, 0.05, word)) * shown;
  float dot_ = smoothstep(radius + 0.5, radius - 0.5, distance(px, center));
  float alpha = dot_ * mix(0.12 + twinkle * 0.12 + lift * 0.45, 0.72 + twinkle * 0.28, word);
  vec3 color = mix(uInk, uAccent, clamp(word + lift * 0.7, 0.0, 1.0));

  gl_FragColor = vec4(color * alpha, alpha);
}
`;

function link(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** Any CSS color, as 0..1 RGB. The theme mixes hex and oklch, so the canvas does the parsing. */
function toRgb(context: CanvasRenderingContext2D, color: string) {
  context.clearRect(0, 0, 1, 1);
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3), (value) => value / 255);
}

/** A page-wide field of dots that spells "404". Without WebGL the number is plain text. */
export function NotFoundDots() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: true });
    const program = gl && link(gl);
    const word = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (!gl || !program || !word) {
      const frame = requestAnimationFrame(() => setFailed(true));
      return () => cancelAnimationFrame(frame);
    }

    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);

    const at = (name: string) => gl.getUniformLocation(program, name);
    const uniforms = {
      size: at("uSize"),
      scale: at("uScale"),
      cell: at("uCell"),
      time: at("uTime"),
      pointer: at("uPointer"),
      presence: at("uPresence"),
      ripples: at("uRipples"),
      ink: at("uInk"),
      accent: at("uAccent"),
    };

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = { x: 0, y: 0, toX: 0, toY: 0, presence: 0, to: 0 };
    let ripples: { x: number; y: number; at: number }[] = [];
    const start = performance.now();
    let last = start;
    let frame = 0;

    const draw = (now: number) => {
      const rings = new Float32Array(12).fill(-1);
      ripples = ripples.filter((ripple) => now - ripple.at < 1800);
      ripples.forEach((ripple, i) => rings.set([ripple.x, ripple.y, (now - ripple.at) / 1000], i * 3));
      gl.uniform1f(uniforms.time, reduced.matches ? 4 : (now - start) / 1000);
      gl.uniform2f(uniforms.pointer, pointer.x, pointer.y);
      gl.uniform1f(uniforms.presence, pointer.presence);
      gl.uniform3fv(uniforms.ripples, rings);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const paintTheme = () => {
      const style = getComputedStyle(canvas);
      word.save();
      word.globalCompositeOperation = "copy";
      gl.uniform3fv(uniforms.ink, toRgb(word, style.color));
      gl.uniform3fv(uniforms.accent, toRgb(word, style.getPropertyValue("--craft-accent")));
      word.restore();
    };

    const resize = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      paintTheme();
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      gl.viewport(0, 0, canvas.width, canvas.height);

      word.canvas.width = width;
      word.canvas.height = height;
      word.font = `800 ${Math.min(width * 0.46, height * 0.58)}px ${getComputedStyle(canvas).fontFamily}`;
      word.textAlign = "center";
      word.textBaseline = "alphabetic";
      const box = word.measureText("404");
      word.fillText("404", width / 2, height * 0.4 + box.actualBoundingBoxAscent / 2);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, word.canvas);

      gl.uniform2f(uniforms.size, width, height);
      gl.uniform1f(uniforms.scale, scale);
      gl.uniform1f(uniforms.cell, width < 640 ? 6 : 9);
      draw(performance.now());
    };

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const step = 1 - Math.exp(-Math.min(0.1, (now - last) / 1000) * 11);
      last = now;
      pointer.x += (pointer.toX - pointer.x) * step;
      pointer.y += (pointer.toY - pointer.y) * step;
      pointer.presence += (pointer.to - pointer.presence) * step * 0.7;
      draw(now);
    };

    const sync = () => {
      cancelAnimationFrame(frame);
      last = performance.now();
      if (reduced.matches) {
        pointer.presence = 0;
        ripples = [];
        draw(last);
      } else if (!document.hidden) {
        frame = requestAnimationFrame(loop);
      }
    };

    const move = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.toX = event.clientX - rect.left;
      pointer.toY = event.clientY - rect.top;
      if (pointer.presence < 0.02) {
        pointer.x = pointer.toX;
        pointer.y = pointer.toY;
      }
      pointer.to = 1;
    };
    const press = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest("a, button")) return;
      move(event);
      ripples = [...ripples.slice(-3), { x: pointer.toX, y: pointer.toY, at: performance.now() }];
    };
    const leave = () => {
      pointer.to = 0;
    };
    const lift = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") leave();
    };

    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);
    const theme = new MutationObserver(() => {
      paintTheme();
      draw(performance.now());
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    let alive = true;
    document.fonts.ready.then(() => alive && resize());
    sync();

    const listeners = new AbortController();
    const { signal } = listeners;
    window.addEventListener("pointermove", move, { signal });
    window.addEventListener("pointerdown", press, { signal });
    window.addEventListener("pointerup", lift, { signal });
    window.addEventListener("pointercancel", leave, { signal });
    document.documentElement.addEventListener("pointerleave", leave, { signal });
    document.addEventListener("visibilitychange", sync, { signal });
    reduced.addEventListener("change", sync, { signal });

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      listeners.abort();
      sizes.disconnect();
      theme.disconnect();
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    };
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-foreground">
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
      {failed ? (
        <p className="absolute inset-x-0 top-[40%] -translate-y-1/2 text-center text-[min(46vw,58vh)] leading-none font-extrabold text-(--craft-accent)">
          404
        </p>
      ) : null}
    </div>
  );
}
