"use client";

import { DepthScene, type FrameContext } from "../webgl";

const MAX_RIPPLES = 12;

const fragment = `
uniform vec3 uRipples[${MAX_RIPPLES}];
uniform float uLampOn;

const float HORIZON = 0.38;

float waterMask(vec2 uv) {
  float d = depthAt(uv);
  return (1.0 - smoothstep(HORIZON - 0.004, HORIZON + 0.002, uv.y)) * (1.0 - smoothstep(0.5, 0.56, d));
}

void main() {
  vec2 uv = vUv;
  float water = waterMask(uv);

  vec2 offset = vec2(0.0);
  float slope = 0.0;
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    vec3 ripple = uRipples[i];
    float age = uTime - ripple.z;
    if (ripple.z < 0.0 || age < 0.0 || age > 4.0) continue;
    vec2 delta = (uv - ripple.xy) * vec2(uAspect, 1.0);
    delta.y *= 2.6;
    float dist = length(delta);
    float front = age * 0.22;
    float envelope = smoothstep(front + 0.02, front - 0.06, dist) * exp(-age * 1.1) * exp(-dist * 5.0);
    float phase = dist * 110.0 - age * 16.0;
    float wave = sin(phase) * envelope;
    offset += normalize(delta + 1e-5) * wave * 0.006;
    slope += cos(phase) * envelope;
  }

  float swell = sin(uv.y * 260.0 + uTime * 1.6 + sin(uv.x * 18.0 + uTime) * 2.0) * 0.0009 * (1.0 - uReduced);
  offset.y += swell;
  vec2 suv = uv + offset * water;

  vec3 base = texture2D(uBaseTex, suv).rgb;
  vec3 lit = texture2D(uLitTex, suv).rgb;
  vec3 col = mix(base, lit, uLitAmt);

  float depthBelow = clamp((HORIZON - suv.y) / HORIZON, 0.0, 1.0);
  float columnX = 0.5 - 0.16 * depthBelow;
  float width = 0.012 + 0.07 * depthBelow;
  float column = exp(-pow((suv.x - columnX) / width, 2.0));
  float glints = smoothstep(0.35, 0.9, noise(vec2(suv.x * 180.0, suv.y * 900.0 + uTime * 2.0)));
  float reflection = uLampOn * column * (0.35 + glints) * (1.0 - depthBelow * 0.6) * water * (1.0 - uLitAmt * 0.7);
  vec3 warm = vec3(1.0, 0.78, 0.48);
  col += warm * reflection * 0.55;
  col += warm * max(slope, 0.0) * water * (0.04 + uLampOn * 0.25) * (0.4 + column);
  col += vec3(0.5, 0.6, 0.8) * max(slope, 0.0) * water * 0.05;

  vec2 lampDelta = (uv - uLamp) * vec2(uAspect, 1.0);
  col += vec3(1.0, 0.82, 0.55) * uLampOn * (0.002 / (dot(lampDelta, lampDelta) + 0.002)) * 0.8;
  gl_FragColor = vec4(col, 1.0);
}
`;

const ripples = Array.from({ length: MAX_RIPPLES }, () => [0, 0, -1] as [number, number, number]);
const data = new Float32Array(MAX_RIPPLES * 3);
const trail = { cursor: 0, lastX: -1, lastY: -1, lastTime: -10, nextDrip: 1, litFired: false };

function spawn(x: number, y: number, time: number) {
  ripples[trail.cursor] = [x, y, time];
  trail.cursor = (trail.cursor + 1) % MAX_RIPPLES;
}

function onFrame(frame: FrameContext) {
  const { gl, uniform, time, mouse, pointerInside, control } = frame;
  const onWater = mouse.y < 0.37 && mouse.x < 0.55;

  if (pointerInside && onWater) {
    const moved = Math.hypot(mouse.x - trail.lastX, mouse.y - trail.lastY);
    if (moved > 0.025 && time - trail.lastTime > 0.07) {
      spawn(mouse.x, mouse.y, time);
      trail.lastX = mouse.x;
      trail.lastY = mouse.y;
      trail.lastTime = time;
    }
  }

  if (!control.reducedMotion && time > trail.nextDrip) {
    spawn(0.05 + Math.random() * 0.45, 0.04 + Math.random() * 0.3, time);
    trail.nextDrip = time + 1.4 + Math.random() * 1.8;
  }

  if (control.phaseRef.current === "lit" && !trail.litFired) {
    trail.litFired = true;
    spawn(0.44, 0.3, time);
    spawn(0.36, 0.18, time + 0.25);
  }
  if (control.phaseRef.current !== "lit") trail.litFired = false;

  ripples.forEach((ripple, index) => data.set(ripple, index * 3));
  gl.uniform3fv(uniform("uRipples"), data);
  gl.uniform1f(uniform("uLampOn"), frame.lampOn);
}

export default function WaterRipples() {
  return <DepthScene fragment={fragment} onFrame={onFrame} />;
}
