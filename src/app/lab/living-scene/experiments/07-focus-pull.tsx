"use client";

import { DepthScene, type FrameContext } from "../webgl";

const fragment = `
uniform float uFocus;
uniform float uBlur;
uniform float uLampOn;

vec3 sceneAt(vec2 uv) {
  return mix(texture2D(uBaseTex, uv).rgb, texture2D(uLitTex, uv).rgb, uLitAmt);
}

void main() {
  vec2 uv = vUv;
  float d = depthAt(uv);
  float coc = clamp(abs(d - uFocus) * 2.4, 0.0, 1.0) * uBlur;
  vec2 radius = vec2(coc * 0.018) * vec2(1.0 / uAspect, 1.0);

  vec3 sum = sceneAt(uv);
  float weight = 1.0;
  for (int i = 1; i < 24; i++) {
    float fi = float(i);
    float r = sqrt(fi / 24.0);
    float a = fi * 2.39996;
    vec2 offset = vec2(cos(a), sin(a)) * r * radius;
    vec2 suv = uv + offset;
    float sd = depthAt(suv);
    float scoc = clamp(abs(sd - uFocus) * 2.4, 0.0, 1.0) * uBlur;
    float w = smoothstep(r - 0.1, r + 0.1, scoc / max(coc, 0.001)) * 0.7 + 0.3;
    sum += sceneAt(suv) * w;
    weight += w;
  }
  vec3 col = sum / weight;

  vec2 lampDelta = (uv - uLamp) * vec2(uAspect, 1.0);
  col += vec3(1.0, 0.82, 0.55) * uLampOn * (0.004 / (dot(lampDelta, lampDelta) + 0.004)) * 0.7;

  float vignette = smoothstep(1.2, 0.35, length((uv - 0.5) * vec2(uAspect, 1.0)));
  col *= mix(1.0, vignette, uBlur * 0.5);
  gl_FragColor = vec4(col, 1.0);
}
`;

const lens = { focus: 0.95, blur: 0 };

function onFrame(frame: FrameContext) {
  const { gl, uniform, dt, control } = frame;
  const reduced = control.reducedMotion;
  const engaged = frame.hover;
  const focusTarget = engaged > 0.5 ? 0.58 : 0.95;
  const blurTarget = Math.min(1, engaged * (0.75 + frame.hold * 0.35) + frame.lit * 0.15);
  const rack = reduced ? 1 : 1 - Math.exp(-dt * 2.6);
  lens.focus += (focusTarget - lens.focus) * rack;
  lens.blur += (blurTarget - lens.blur) * (reduced ? 1 : 1 - Math.exp(-dt * 3.5));
  gl.uniform1f(uniform("uFocus"), lens.focus);
  gl.uniform1f(uniform("uBlur"), lens.blur);
  gl.uniform1f(uniform("uLampOn"), frame.lampOn);
}

export default function FocusPull() {
  return <DepthScene fragment={fragment} onFrame={onFrame} />;
}
