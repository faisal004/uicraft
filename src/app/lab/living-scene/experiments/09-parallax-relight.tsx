"use client";

import { DepthScene, type FrameContext } from "../webgl";

const fragment = `
uniform vec2 uTilt;
uniform float uLampOn;

const float STRENGTH = 0.05;
const float ZOOM = 0.93;

vec2 displaced(vec2 uv) {
  vec2 zoomed = (uv - 0.5) * ZOOM + 0.5;
  vec2 sampleUv = zoomed;
  for (int i = 0; i < 4; i++) {
    float d = depthAt(sampleUv);
    sampleUv = zoomed - uTilt * (d - 0.45) * STRENGTH;
  }
  return sampleUv;
}

void main() {
  vec2 suv = displaced(vUv);
  vec3 base = texture2D(uBaseTex, suv).rgb;
  vec3 lit = texture2D(uLitTex, suv).rgb;
  float d = depthAt(suv);
  float surface = step(0.04, d);

  vec2 px = 1.5 / uRes;
  float stepX = 2.0 * px.x * uAspect;
  float stepY = 2.0 * px.y;
  float dzdx = -(depthAt(suv + vec2(px.x, 0.0)) - depthAt(suv - vec2(px.x, 0.0))) / stepX;
  float dzdy = -(depthAt(suv + vec2(0.0, px.y)) - depthAt(suv - vec2(0.0, px.y))) / stepY;
  vec3 n = normalize(vec3(dzdx * 0.35, dzdy * 0.35, -1.0));

  vec3 p = worldAt(suv, d);
  vec3 lampW = worldAt(uLamp, depthAt(uLamp));
  lampW.z -= 0.02;
  vec3 toLamp = lampW - p;
  float dist = length(toLamp);
  float lambert = max(dot(n, toLamp / max(dist, 1e-4)) * 0.6 + 0.4, 0.0);
  float point = uLampOn * surface * lambert / (1.0 + 12.0 * dist * dist);

  vec2 lampDelta = (suv - uLamp) * vec2(uAspect, 1.0);
  float halo = uLampOn * (0.0012 / (dot(lampDelta, lampDelta) + 0.0012));
  float bloom = uLampOn * (0.025 / (dot(lampDelta, lampDelta) + 0.025)) * 0.3;

  vec3 warm = vec3(1.0, 0.8, 0.55);
  vec3 albedo = mix(base, lit, 0.3);
  vec3 col = base + albedo * warm * point * 2.4 + warm * bloom + vec3(1.0, 0.95, 0.85) * halo;
  col = mix(col, lit + warm * halo + albedo * warm * point, uLitAmt);
  col = col / (1.0 + col * 0.15);
  gl_FragColor = vec4(col, 1.0);
}
`;

const tilt = { x: 0, y: 0 };

function onFrame(frame: FrameContext) {
  const { gl, uniform, time, dt, mouse, mouseIn, control } = frame;
  const reduced = control.reducedMotion;
  const idleX = reduced ? 0 : Math.sin(time * 0.4) * 0.25;
  const idleY = reduced ? 0 : Math.cos(time * 0.3) * 0.15;
  const pointerX = (mouse.x - 0.5) * 2;
  const pointerY = (mouse.y - 0.5) * 2;
  const amount = reduced ? 0 : 1;
  const targetX = (idleX + (pointerX - idleX) * mouseIn) * amount;
  const targetY = (idleY + (pointerY - idleY) * mouseIn) * amount;
  const follow = 1 - Math.exp(-dt * 6);
  tilt.x += (targetX - tilt.x) * follow;
  tilt.y += (targetY - tilt.y) * follow;
  gl.uniform2f(uniform("uTilt"), tilt.x, tilt.y);
  gl.uniform1f(uniform("uLampOn"), frame.lampOn);
}

export default function ParallaxRelight() {
  return <DepthScene fragment={fragment} onFrame={onFrame} />;
}
