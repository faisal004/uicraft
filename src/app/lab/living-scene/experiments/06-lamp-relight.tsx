"use client";

import { DepthScene, type FrameContext } from "../webgl";

const fragment = `
uniform float uBeamAngle;
uniform float uLampOn;

const float CONE_OUTER = 0.945;
const float CONE_INNER = 0.988;

vec3 beamDir() {
  return normalize(vec3(cos(uBeamAngle), -0.3, sin(uBeamAngle) * 0.85));
}

float cone(vec3 lampW, vec3 p) {
  vec3 dir = normalize(p - lampW);
  return smoothstep(CONE_OUTER, CONE_INNER, dot(dir, beamDir()));
}

void main() {
  vec2 uv = vUv;
  vec2 px = 1.5 / uRes;
  vec3 base = texture2D(uBaseTex, uv).rgb;
  vec3 lit = texture2D(uLitTex, uv).rgb;
  float d = depthAt(uv);
  float surface = step(0.04, d);

  vec3 p = worldAt(uv, d);
  vec3 lampW = worldAt(uLamp, depthAt(uLamp));
  lampW.z -= 0.02;

  float dl = depthAt(uv - vec2(px.x, 0.0));
  float dr = depthAt(uv + vec2(px.x, 0.0));
  float dd = depthAt(uv - vec2(0.0, px.y));
  float du = depthAt(uv + vec2(0.0, px.y));
  float stepX = 2.0 * px.x * uAspect;
  float stepY = 2.0 * px.y;
  vec3 n = normalize(vec3(-(dr - dl) / stepX, -(du - dd) / stepY, -1.0) * vec3(0.35, 0.35, 1.0));

  vec3 toLamp = lampW - p;
  float dist = length(toLamp);
  vec3 l = toLamp / max(dist, 1e-4);
  float lambert = max(dot(n, l), 0.0);
  float wrap = max(dot(n, l) * 0.5 + 0.5, 0.0);

  float point = uLampOn * surface * mix(wrap, lambert, 0.6) / (1.0 + 14.0 * dist * dist);
  float beamHit = uLampOn * surface * cone(lampW, p) * (0.35 + 0.65 * lambert) / (1.0 + 0.8 * dist * dist);

  float vol = 0.0;
  float far = surface > 0.5 ? p.z : 1.2;
  float jitter = hash(uv * uRes + fract(uTime));
  for (int i = 0; i < 14; i++) {
    float t = (float(i) + jitter) / 14.0;
    vec3 q = vec3(p.xy, t * far);
    float qd = length(q - lampW);
    vol += cone(lampW, q) / (1.0 + 5.0 * qd * qd);
  }
  vol *= far / 14.0 * uLampOn * 2.4 * (1.0 - uReduced * 0.5);

  vec2 lampDelta = (uv - uLamp) * vec2(uAspect, 1.0);
  float halo = uLampOn * (0.0009 / (dot(lampDelta, lampDelta) + 0.0009));
  float bloom = uLampOn * (0.02 / (dot(lampDelta, lampDelta) + 0.02)) * 0.35;

  vec3 warm = vec3(1.0, 0.8, 0.55);
  vec3 albedo = mix(base * 2.6, lit * 1.6, 0.5);
  vec3 col = base * mix(1.0, 0.85, uLampOn);
  col += albedo * warm * (point * 3.4 + beamHit * 4.2);
  col += warm * (vol + bloom);
  col += vec3(1.0, 0.95, 0.85) * halo;

  vec3 payoff = lit + albedo * warm * (beamHit * 1.6 + point * 0.8) + warm * vol * 0.8 + vec3(1.0, 0.95, 0.85) * halo;
  col = mix(col, payoff, uLitAmt);
  col = col / (1.0 + col * 0.18);
  gl_FragColor = vec4(col, 1.0);
}
`;

let angle = Math.PI * 0.85;

function onFrame(frame: FrameContext) {
  const { gl, uniform, dt, control } = frame;
  if (control.reducedMotion) {
    angle = Math.PI * 0.92;
  } else {
    const speed = 0.35 + frame.hover * 0.35 + frame.hold * 1.4 + frame.lit * 0.25;
    angle += dt * speed;
  }
  gl.uniform1f(uniform("uBeamAngle"), angle);
  gl.uniform1f(uniform("uLampOn"), frame.lampOn);
}

export default function LampRelight() {
  return <DepthScene fragment={fragment} onFrame={onFrame} />;
}
