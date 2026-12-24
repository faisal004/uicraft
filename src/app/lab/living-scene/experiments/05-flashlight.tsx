"use client";

import { DepthScene, type FrameContext } from "../webgl";

const fragment = `
uniform vec2 uTorch;
uniform float uTorchOn;
uniform float uLampOn;

void main() {
  vec2 uv = vUv;
  vec3 base = texture2D(uBaseTex, uv).rgb;
  vec3 lit = texture2D(uLitTex, uv).rgb;
  float d = depthAt(uv);

  vec2 delta = (uv - uTorch) * vec2(uAspect, 1.0);
  float r = length(delta);
  float radius = mix(0.17, 0.34, uHold) + 0.03 * uHover;
  float wobble = 0.92 + 0.08 * noise(vec2(uTime * 7.0, 1.3));
  float spot = smoothstep(radius, radius * 0.1, r) * wobble;
  float hotspot = smoothstep(radius * 0.45, 0.0, r);

  float surface = step(0.03, d);
  float reach = mix(0.04, 1.0, smoothstep(0.12, 0.95, d)) * surface;
  float torch = uTorchOn * (spot * 0.9 + hotspot * 0.6) * reach;

  vec3 warm = vec3(1.0, 0.88, 0.7);
  vec3 dark = base * 0.28;
  vec3 col = dark + base * warm * torch * 2.2 + lit * warm * torch * 0.25;

  float air = uTorchOn * smoothstep(radius * 1.4, 0.0, r) * 0.05;
  col += warm * air;

  vec2 lampDelta = (uv - uLamp) * vec2(uAspect, 1.0);
  float lampGlow = uLampOn * (0.012 / (dot(lampDelta, lampDelta) + 0.012));
  col += vec3(1.0, 0.8, 0.5) * lampGlow * 0.6;

  vec3 payoff = lit + base * warm * torch * 0.6;
  col = mix(col, payoff, uLitAmt);
  gl_FragColor = vec4(col, 1.0);
}
`;

const torch = { x: 0.3, y: 0.3, on: 0 };

function onFrame(frame: FrameContext) {
  const { gl, uniform, time, dt, mouse, mouseIn, control } = frame;
  const wanderX = control.reducedMotion ? 0.3 : 0.32 + Math.sin(time * 0.31) * 0.12 + Math.sin(time * 0.17) * 0.06;
  const wanderY = control.reducedMotion ? 0.3 : 0.3 + Math.cos(time * 0.23) * 0.1;
  const targetX = wanderX + (mouse.x - wanderX) * mouseIn;
  const targetY = wanderY + (mouse.y - wanderY) * mouseIn;
  const follow = control.reducedMotion ? 1 : 1 - Math.exp(-dt * 18);
  torch.x += (targetX - torch.x) * follow;
  torch.y += (targetY - torch.y) * follow;
  const onTarget = 0.55 + 0.45 * Math.max(mouseIn, frame.hover);
  torch.on += (onTarget - torch.on) * (1 - Math.exp(-dt * 4));
  gl.uniform2f(uniform("uTorch"), torch.x, torch.y);
  gl.uniform1f(uniform("uTorchOn"), torch.on * (1 - frame.lit * 0.6));
  gl.uniform1f(uniform("uLampOn"), frame.lampOn);
}

export default function Flashlight() {
  return <DepthScene fragment={fragment} onFrame={onFrame} />;
}
