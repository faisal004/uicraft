// Adapted from ReelKit Studio’s Backgrounds shader, Texture Effects tool, and ASCII Transition.
export const SHADER_EFFECTS = [
  { value: "chrome", label: "Chrome wrap" },
  { value: "foil", label: "Crumpled foil" },
  { value: "noise", label: "Gradient noise" },
  { value: "glass", label: "Frosted glass" },
  { value: "prism", label: "RGB split" },
  { value: "grain", label: "Grainy noise" },
  { value: "halftone", label: "Halftone" },
  { value: "leaks", label: "Light leaks" },
  { value: "plastic", label: "Plastic wrap" },
  { value: "fractal", label: "Fractal glass" },
  { value: "ascii", label: "ASCII" },
] as const;

export const GLYPHS = " .:-=+*#%@";
export const BASIC_EFFECTS = ["mono", "sepia", "invert"] as const;

export const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const GLSL_COMMON = `
const float TAU = 6.28318530718;

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0., a = .5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = m * p; a *= .5; }
  return s;
}
// Voronoi facets: the slope of the nearest cell (a flat facet of crumpled paper) and the distance to its edge.
vec3 facets(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8., d2 = 8.;
  vec2 id = vec2(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y);
    vec2 r = g + hash22(i + g) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = i + g; } else if (d < d2) d2 = d;
  }
  return vec3(hash22(id + 17.3) * 2. - 1., sqrt(d2) - sqrt(d1));
}
vec3 spectrum(float t) { return clamp(abs(fract(t + vec3(0., 2. / 3., 1. / 3.)) * 6. - 3.) - 1., 0., 1.); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float band(float x, float c, float w) { float d = (x - c) / w; return exp(-d * d); }

// Smooth noise with only three octaves, for surfaces that should bend rather than break up.
float sfbm(vec2 p) {
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  return vnoise(p) * .55 + vnoise(m * p + 5.3) * .3 + vnoise(m * m * p + 9.1) * .15;
}

// Liquid chrome: long ridges warped into a flow; the warp travels around a circle so the clip loops.
float chromeHeight(vec2 p, vec2 flow, float detail) {
  vec2 w = vec2(sfbm(p * .7 + flow), sfbm(p * .7 + flow + vec2(5.2, 1.3))) - .5;
  p += w * 2.2 * detail;
  return sin(p.y * 3.6 + p.x * .7 + (sfbm(p * .9 - flow * .6) - .5) * 5. * detail);
}

float foilHeight(vec2 p) {
  vec2 w = vec2(sfbm(p * .8), sfbm(p * .8 + 7.)) - .5;
  p += w * .8;
  float h = sfbm(p * .7) * 1.2;
  h -= abs(sfbm(p * 1.3 + 3.) - .5) * 1.8;
  h -= abs(sfbm(p * 2.8 + 11.) - .5) * .4;
  h -= abs(vnoise(p * 7. + 2.) - .5) * .04;
  return h;
}
// A studio of strip lights reflected in a mirror surface, looked up by the surface slope: the dark base, a
// soft mid tone and bright bands, which is what makes metal read as chrome.
vec3 chromeEnv(vec2 n, float spin, vec3 a, vec3 b, vec3 c) {
  vec2 v = rot(spin) * n;
  float k = v.x * .5 + v.y;
  vec3 col = mix(a, b, smoothstep(-1., .6, k));
  col *= .55 + .45 * smoothstep(-.2, .2, abs(k - .62));
  col += c * (band(k, .32, .08) * 1.15 + band(k, -.55, .16) * .4 + band(k, 1.05, .06) * .9);
  return col;
}

// Soft light for the prism, one channel at a time.
float prismLight(vec2 p, float ph, float motion) {
  float l = 0.;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 c = vec2(cos(ph + fi * 2.1), sin(ph + fi * 1.3)) * vec2(.22, .14) * motion + vec2(cos(fi * 2.4 + 1.) * .5, sin(fi * 1.7 + .3) * .28);
    vec2 d = (p - c) / vec2(.34, .22);
    l += (1. - smoothstep(.25, 1., length(d) + (vnoise(p * 5. + fi * 7.) - .5) * .25)) * (.5 + .2 * fi);
  }
  return l;
}
// Plastic wrap: a stretched film with long soft folds and sharp creases.
float plasticHeight(vec2 p) {
  p = rot(.5) * p;
  vec2 w = vec2(sfbm(p * .5), sfbm(p * .5 + 3.7)) - .5;
  p += w * 1.4;
  vec2 st = vec2(p.x * .45, p.y * 2.2);
  float h = sfbm(st) * .6;
  h -= abs(sfbm(st * 1.3 + 5.) - .5) * 1.6;
  h -= abs(sfbm(st * 2.6 + 9.) - .5) * .4;
  return h;
}

// Fractal glass: vertical ribs of uneven width. Returns the rib's id and the position across it (-.5..5).
vec2 ribs(float x, float s) {
  float xx = x / (.045 * s) + sfbm(vec2(x * 3., 1.)) * 2.;
  return vec2(floor(xx), fract(xx) - .5);
}
`;

export const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uImage, uGlyphs;
uniform vec2 uRes, uCrop;
uniform float uPhase, uMotion;
uniform vec4 uFrame, uPeel;
uniform float uPull, uAlpha;
const float uStrength = 1.;
const float uScale = 1.;
const float uDetail = 1.;
uniform int uEffect;
out vec4 outColor;
${GLSL_COMMON}

vec2 viewShift = vec2(0.);
vec3 img(vec2 uv) {
  uv += viewShift;
  vec2 sourceUV = (vec2(uv.x, 1. - uv.y) - .5) * uCrop + .5;
  return texture(uImage, sourceUV).rgb;
}
float luma(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
vec3 screenBlend(vec3 a, vec3 b) { return 1. - (1. - a) * (1. - b); }

// A soft blur of the photo, for glass: eight taps around a circle plus the center.
vec3 blurred(vec2 uv, float r) {
  vec3 sum = img(uv);
  for (int i = 0; i < 8; i++) {
    float a = float(i) * TAU / 8. + .4;
    sum += img(uv + vec2(cos(a), sin(a)) * r * vec2(uRes.y / uRes.x, 1.));
  }
  return sum / 9.;
}

// Light and dark grains sprayed in clumps; density 0..1.
vec3 speckle(vec3 c, vec2 px, vec2 q, float u, float density) {
  vec2 cell = floor(px / (u * uScale * (1.1 + uDetail * .7)));
  float clump = smoothstep(.3, .75, fbm(q * 24. / uScale + 3.));
  float d = (.08 + .36 * clump) * density;
  float light = step(1. - d, hash12(cell + 13.17));
  float dark = step(1. - d * .7, hash12(cell * 1.31 + 11.7));
  c = mix(c, min(c * 1.25 + .4, 1.), light * .8);
  return c * (1. - dark * .4);
}

vec3 effect(vec2 px, vec2 q, vec2 uv, float u) {
  float s = uScale, k = uStrength;
  float ph = TAU * uPhase;
  vec2 loop = vec2(cos(ph), sin(ph)) * .55 * uMotion;
  vec2 flip = vec2(1., -1.); // texture space runs bottom up, the frame top down

  if (uEffect == 0) {
    vec2 p = rot(-.62) * q / s * 1.6;
    float e = .003;
    float h = chromeHeight(p, loop, uDetail);
    vec2 g = vec2(chromeHeight(p + vec2(e, 0), loop, uDetail) - h, chromeHeight(p + vec2(0, e), loop, uDetail) - h) / e;
    vec3 env = chromeEnv(g * .16, .2 + sin(ph) * .15 * uMotion, vec3(.04, .05, .1), vec3(.33, .36, .48), vec3(.95, .96, 1.));
    env *= .8 + .3 * smoothstep(-1., 1., h);
    vec3 base = img(uv + g * flip * .0025 * k);
    return clamp(base + (env - .3) * .4, 0., 1.);
  }

  if (uEffect == 1) {
    vec2 w = q / s * 1.1 * uDetail;
    float e = .002;
    float h = foilHeight(w);
    vec2 g = vec2(foilHeight(w + vec2(e, 0)) - h, foilHeight(w + vec2(0, e)) - h) / e;
    g = g * .16 + facets(w * 2.4 + 4.).xy * .22;
    vec3 env = chromeEnv(g, .5 + sin(ph) * .9 * uMotion, vec3(.22, .23, .26), vec3(.7, .71, .75), vec3(1.));
    float shine = luma(env);
    vec3 base = img(uv + g * flip * .006 * k);
    return clamp(base * (.55 + .7 * shine) + max(env - .8, 0.) * .8, 0., 1.);
  }

  if (uEffect == 2) {
    vec3 base = img(uv);
    vec3 punchy = clamp((base - .5) * 1.08 + .5, 0., 1.);
    return speckle(punchy, px, q, u, .9);
  }

  if (uEffect == 3) {
    vec2 nrm;
    float rim;
    if (uDetail < 1.5) {
      vec2 p = q * vec2(1., .62) / (.02 * s);
      vec2 i = floor(p), f = fract(p);
      float d1 = 8., d2 = 8.;
      vec2 r1 = vec2(0);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 gc = vec2(x, y);
        vec2 r = gc + .15 + hash22(i + gc) * .7 - f;
        float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; r1 = r; } else if (d < d2) d2 = d;
      }
      float edge = sqrt(d2) - sqrt(d1);
      nrm = -r1 * 1.4 * smoothstep(0., .25, edge);
      rim = 1. - smoothstep(0., .08, edge);
    } else {
      float f = fract(q.x / (.045 * s)) - .5;
      nrm = vec2(f * 4.4, 0.);
      rim = 1. - smoothstep(.0, .05, .5 - abs(f));
    }
    vec3 n = normalize(vec3(nrm, 1.));
    float spec = pow(clamp(dot(n, normalize(vec3(-.45, .55, 1.))), 0., 1.), 28.);
    vec2 bend = nrm * flip * .012 * k;
    return blurred(uv + bend * .5, .003 * k) * (.9 + .12 * n.y) * (1. - rim * .18) + spec * .3;
  }

  if (uEffect == 5) {
    // Grainy noise: the picture dithered into bright and dark grains, the way a stipple print reads.
    float l = luma(img(uv));
    float n = hash12(floor(px / (u * s * (1.2 + uDetail * .8))) + 7.);
    vec3 c = img(uv);
    vec3 grains = l * 1.05 + .02 > n ? min(c * 1.15 + vec3(.22, .25, .3), 1.) : c * .22;
    return mix(c, grains, .45);
  }

  if (uEffect == 6) {
    // Halftone: a 45° screen of dots (or lines) sized by how dark the picture is, over punchy color.
    float cellPx = u * s * 15.;
    vec2 p = rot(.785) * px / cellPx;
    vec2 cell = floor(p) + .5;
    vec2 center = rot(-.785) * cell * cellPx;
    vec3 c = img(vec2(center.x / uRes.x, 1. - center.y / uRes.y));
    float l = luma(c);
    float ink;
    if (uDetail < 1.5) {
      float r = .56 * sqrt(1. - l);
      float d = length(p - cell);
      ink = 1. - smoothstep(r - fwidth(p.x), r + fwidth(p.x), d);
    } else {
      float w = .5 * (1. - l);
      float d = abs(fract(p.y) - .5);
      ink = 1. - smoothstep(w - fwidth(p.y), w + fwidth(p.y), d);
    }
    vec3 vivid = clamp(mix(vec3(l), img(uv), 1.4) * 1.15, 0., 1.);
    return mix(vivid, vec3(.04), ink * .75);
  }

  if (uEffect == 7) {
    // Light leaks: a big warm glow behind the subject, soft colored bokeh around the edges, and film grain.
    vec2 c0 = vec2(.02, -.1) + loop * .2;
    vec2 d0 = (q - c0) / (.5 * s);
    vec3 leak = vec3(1., .48, .06) * (1. - smoothstep(.2, 1.3, length(d0))) * (uDetail < 1.5 ? 1.25 : .5);
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      vec2 c = vec2(cos(fi * 1.3 + ph * (i % 2 == 0 ? 1. : -1.) * .5), sin(fi * 2.1 + ph * .5)) * vec2(.62, .45);
      vec2 d = (q - c) / (.2 * s);
      vec3 tone = uDetail < 1.5 ? mix(vec3(1., .3, .1), vec3(1., .8, .3), fract(fi * .37)) : spectrum(fi * .19);
      leak += tone * exp(-dot(d, d) * 1.4) * .55;
    }
    float grain = (hash12(floor(px / (u * 1.4))) - .5) * .14;
    vec3 base = img(uv);
    return screenBlend(base, leak * .3) + grain * .5;
  }

  if (uEffect == 8) {
    // Plastic wrap: a clear film over the picture, bending it slightly and catching sharp white highlights.
    vec2 p = q / s * 1.3 + loop * .25;
    float e = .003;
    float h = plasticHeight(p);
    vec2 g = vec2(plasticHeight(p + vec2(e, 0)) - h, plasticHeight(p + vec2(0, e)) - h) / e;
    vec3 n = normalize(vec3(-g * .5, 1.));
    float lit = dot(n, normalize(vec3(-.4, .55, .75)));
    float gloss = smoothstep(.86, .97, lit) + smoothstep(.975, 1., lit) * .5;
    vec3 base = img(uv + g * flip * .004 * k);
    return mix(base, vec3(1.), clamp(gloss, 0., 1.) * .5);
  }

  if (uEffect == 9) {
    // Fractal glass: uneven vertical ribs that each shift, stretch and color-fringe their slice, with light bleeding down them.
    vec2 rib = ribs(q.x, s);
    vec2 shift = vec2((hash12(vec2(rib.x, 3.)) - .5) * .05 + rib.y * .05, 0.) * k;
    vec2 o = vec2(.004 * k, 0.);
    vec3 smear = vec3(0);
    for (int i = 0; i < 7; i++) {
      vec2 at = uv + shift + vec2(0., (float(i) - 3.) * .014 * k);
      smear += vec3(img(at + o).r, img(at).g, img(at - o).b);
    }
    smear /= 7.;
    vec3 glow = max(smear - .55, 0.) * 1.4;
    return mix(img(uv), smear, .5) + glow * .5;
  }

  // RGB split: the channels pulled apart, prism light thrown across, on a fine canvas tooth.
  vec2 o = vec2(.009, .004) * k;
  vec3 split = vec3(img(uv + o).r, img(uv).g, img(uv - o).b);
  vec2 lo = vec2(.1, -.05) * s;
  vec3 light = vec3(prismLight(q + lo, ph, uMotion), prismLight(q, ph, uMotion), prismLight(q - lo, ph, uMotion));
  float across = (dot(q, vec2(.8, .6)) - (.05 + sin(ph) * .25 * uMotion)) / (.13 * s);
  float beam = exp(-across * across * .7) * (.55 + .45 * fbm(q * 3. + loop));
  vec3 rainbow = spectrum(clamp(across * .32 + .4, 0., .8)) * beam;
  float tooth = .93 + .14 * fbm(q * 120. / s);
  return screenBlend(split, light * .18 + rainbow * .6) * tooth;
}

// ReelKit's ASCII glyph atlas, indexed by camera brightness instead of photo depth.
vec3 ascii(vec2 px) {
  vec2 cellSize = uRes.y * vec2(.012, .021);
  vec2 cells = px / cellSize;
  vec2 center = (floor(cells) + .5) * cellSize / uRes;
  center.y = 1. - center.y;
  vec2 sampleOffset = .24 * cellSize / uRes;
  vec3 color = (img(center - sampleOffset) + img(center + sampleOffset) +
                img(center + vec2(sampleOffset.x, -sampleOffset.y)) +
                img(center + vec2(-sampleOffset.x, sampleOffset.y))) * .25;
  float brightness = smoothstep(.04, .85, luma(color));
  float glyph = floor(brightness * (float(${GLYPHS.length}) - .001));
  vec2 local = fract(cells);
  float ink = texture(uGlyphs, vec2((glyph + local.x) / float(${GLYPHS.length}), local.y)).r;
  return mix(vec3(.025, .048, .035), vec3(.60, .96, .68) * (.72 + .28 * brightness), ink);
}

vec3 filtered(vec2 px) {
  vec2 uv = vec2(px.x / uRes.x, 1. - px.y / uRes.y);
  if (uEffect >= 11) {
    vec3 color = img(uv);
    if (uEffect == 11) return vec3((luma(color) - .5) * 1.2 + .5);
    if (uEffect == 12) {
      return vec3(dot(color, vec3(.393, .769, .189)),
                  dot(color, vec3(.349, .686, .168)),
                  dot(color, vec3(.272, .534, .131)));
    }
    return 1. - color;
  }
  vec2 q = (px - .5 * uRes) / uRes.y;
  return uEffect == 10 ? ascii(px) : effect(px, q, uv, uRes.y / 1080.);
}

bool onSheet(vec2 p) {
  return all(greaterThanEqual(p, uFrame.xy)) && all(lessThanEqual(p, uFrame.zw));
}

float sheetDistance(vec2 p) {
  vec2 center = (uFrame.xy + uFrame.zw) * .5, extent = (uFrame.zw - uFrame.xy) * .5;
  vec2 q = abs(p - center) - extent;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.);
}

vec3 seenThrough(vec2 material, vec2 view, float bend) {
  vec2 shift = (view - material + uPeel.zw * bend) * uRes.y;
  viewShift = vec2(shift.x / uRes.x, -shift.y / uRes.y);
  vec3 color = filtered(material * uRes.y);
  viewShift = vec2(0.);
  return color;
}

vec3 sheetBack(vec2 source, vec2 view, float angle) {
  float light = .86 + .1 * sin(angle * .65) + .18 * band(angle, 1.35, .35);
  return seenThrough(source, view, -.018 * sin(angle)) * light;
}

vec4 flatSheet(vec2 p) {
  if (onSheet(p)) {
    float edge = min(min(p.x - uFrame.x, uFrame.z - p.x), min(p.y - uFrame.y, uFrame.w - p.y));
    return vec4(filtered(p * uRes.y) + .14 * (1. - smoothstep(0., 2.5 / uRes.y, edge)), 1.);
  }
  return vec4(0., 0., 0., .32 * (1. - smoothstep(0., .04, sheetDistance(p - vec2(0., .01)))));
}

vec4 peeledSheet(vec2 p) {
  vec2 normal = uPeel.zw;
  float radius = min(.045, uPull * .105);
  float crease = .5 * (uPull + 3.14159265 * radius);
  float d = dot(p - uPeel.xy, normal) - crease;

  // Invert the curl's projection. The back arc is higher, so it covers the front arc and flat sheet.
  if (d >= -radius) {
    float angle = d < 0. ? 3.14159265 - asin(clamp(-d / radius, 0., 1.)) : 3.14159265;
    float arc = angle * radius + max(d, 0.);
    vec2 lifted = p - normal * (arc + d);
    if (onSheet(lifted)) return vec4(sheetBack(lifted, p, angle), 1.);

    if (d < 0.) {
      float frontAngle = 3.14159265 - angle;
      vec2 curled = p - normal * (frontAngle * radius + d);
      if (onSheet(curled)) {
        vec3 color = seenThrough(curled, p, .018 * sin(frontAngle)) * (.74 + .26 * cos(frontAngle));
        return vec4(color + .23 * band(frontAngle, .95, .27), 1.);
      }
    }
  }
  vec2 ps = p - vec2(.004, .014);
  float ds = dot(ps - uPeel.xy, normal) - crease;
  float flapShadow = ds > 0. ? .38 * (1. - smoothstep(0., .03, sheetDistance(ps - normal * (3.14159265 * radius + 2. * ds)))) : 0.;
  if (!onSheet(p)) return vec4(0., 0., 0., flapShadow);
  if (d >= 0.) {
    return vec4(filtered(p * uRes.y) * (.73 + .27 * smoothstep(0., radius * 2., d)) * (1. - flapShadow), 1.);
  }
  // A narrow contact shadow falls on the footage exposed by the moving fold.
  float shadow = (1. - smoothstep(0., radius * 2.2, -d)) * .34;
  return vec4(0., 0., 0., shadow);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes.y;
  outColor = clamp(uPull > .001 ? peeledSheet(p) : flatSheet(p), 0., 1.) * uAlpha;
}`;
