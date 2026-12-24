"use client";

import { DepthScene, type FrameContext } from "../webgl";

const fragment = `
uniform vec2 uPush;
uniform float uPushAmt;
uniform float uLampOn;
uniform float uFogAmt;

void main() {
  vec2 uv = vUv;
  vec3 base = texture2D(uBaseTex, uv).rgb;
  vec3 lit = texture2D(uLitTex, uv).rgb;
  vec3 scene = mix(base, lit, uLitAmt);
  float d = depthAt(uv);

  vec2 drift = vec2(uTime * 0.025, uTime * 0.006);
  float billow = fbm(uv * vec2(3.0 * uAspect, 3.0) + drift);
  float wisps = fbm(uv * vec2(7.0 * uAspect, 5.0) - drift * 1.7);
  float density = smoothstep(0.25, 0.85, billow * 0.7 + wisps * 0.45);

  float farness = pow(1.0 - d, 1.4);
  float fog = farness * (0.55 + 0.6 * density);

  vec2 pushDelta = (uv - uPush) * vec2(uAspect, 1.0);
  float pushRadius = 0.2 + 0.05 * sin(uTime * 1.3);
  float hole = smoothstep(pushRadius * 0.25, pushRadius, length(pushDelta) + (billow - 0.5) * 0.08);
  fog *= mix(1.0, hole, uPushAmt);
  fog = clamp(fog * uFogAmt, 0.0, 0.95);

  vec2 lampDelta = (uv - uLamp) * vec2(uAspect, 1.0);
  float scatter = uLampOn * (0.03 / (dot(lampDelta, lampDelta) + 0.03));
  vec3 fogColor = mix(vec3(0.36, 0.4, 0.48), vec3(1.0, 0.78, 0.5), clamp(scatter * 1.1, 0.0, 1.0));
  fogColor *= 0.8 + 0.35 * density;

  vec3 col = mix(scene, fogColor, fog);
  col += vec3(1.0, 0.8, 0.55) * scatter * (0.2 + fog * 0.8) * 0.6;
  gl_FragColor = vec4(col, 1.0);
}
`;

const fog = { x: 0.5, y: 0.5, push: 0, amount: 1 };

function onFrame(frame: FrameContext) {
  const { gl, uniform, dt, mouse, control } = frame;
  const reduced = control.reducedMotion;
  const follow = reduced ? 1 : 1 - Math.exp(-dt * 5);
  fog.x += (mouse.x - fog.x) * follow;
  fog.y += (mouse.y - fog.y) * follow;
  fog.push += ((frame.pointerInside ? 1 : 0) - fog.push) * (reduced ? 1 : 1 - Math.exp(-dt * 3));
  const amountTarget = 1 - frame.hover * 0.15 - frame.hold * 0.5 - frame.lit * 0.25;
  fog.amount += (amountTarget - fog.amount) * (reduced ? 1 : 1 - Math.exp(-dt * 2));
  gl.uniform2f(uniform("uPush"), fog.x, fog.y);
  gl.uniform1f(uniform("uPushAmt"), fog.push);
  gl.uniform1f(uniform("uFogAmt"), fog.amount);
  gl.uniform1f(uniform("uLampOn"), frame.lampOn);
}

export default function DepthFog() {
  return <DepthScene fragment={fragment} onFrame={onFrame} />;
}
