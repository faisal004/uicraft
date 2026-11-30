const VERTEX = `#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1., -1.), vec2(3., -1.), vec2(-1., 3.));
void main() {
  gl_Position = vec4(corners[gl_VertexID], 0., 1.);
}
`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform highp sampler2DArray portraits;
uniform vec2 size;
uniform float time;
uniform float count;
out vec4 color;

void main() {
  vec2 uv = vec2(gl_FragCoord.x / size.x, 1. - gl_FragCoord.y / size.y);
  vec2 grid = uv * vec2(20., 15.);
  vec2 tile = floor(grid);
  vec2 cell = fract(grid);
  float stagger = mod(tile.x * 41. + tile.y * 67. + tile.x * tile.y * 13., 23.) / 23.;
  float row = tile.y / 15.;
  float flow = time / count * 2.;
  // Vary when each tile changes, while sampling both portraits at the same coordinates.
  float ripple = sin((row + flow) * 6.283185) * .23
               + sin((row * 2. - flow) * 6.283185) * .065;
  float delay = tile.x / 20. * .83 + ripple + stagger * .12;
  float clock = time - delay;
  float current = mod(floor(clock), count);
  float next = mod(current + 1., count);
  float phase = fract(clock);
  float facet = step(cell.y, cell.x) * (1. - step(.5, mod(tile.x + tile.y, 3.)));
  float blend = smoothstep(.77 - facet * .085, 1. - facet * .085, phase);

  vec3 a = texture(portraits, vec3(uv, current)).rgb;
  vec3 b = texture(portraits, vec3(uv, next)).rgb;
  float edge = smoothstep(.16, .49, distance((tile + .5) / vec2(20., 15.), vec2(.5, .43)));
  float pulse = smoothstep(.38, .73, phase) * (1. - smoothstep(.76, 1., phase));
  float gridShade = (stagger - .5) * .17 * pulse * mix(.18, 1., edge);
  color = vec4(mix(a, b, blend) + gridShade, 1.);
}
`;

export function createPortraitMelt(width: number, height: number, count: number) {
  const surface = document.createElement("canvas");
  surface.width = width;
  surface.height = height;
  const gl = surface.getContext("webgl2", { alpha: false, antialias: false });
  if (!gl) return;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      gl.deleteProgram(program);
      return;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, width, height, count);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.useProgram(program);
  gl.uniform2f(gl.getUniformLocation(program, "size"), width, height);
  gl.uniform1f(gl.getUniformLocation(program, "count"), count);
  const time = gl.getUniformLocation(program, "time");

  return {
    upload(layers: HTMLCanvasElement[]) {
      if (!gl.isProgram(program)) return;
      layers.forEach((layer, index) => {
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, index, width, height, 1, gl.RGBA, gl.UNSIGNED_BYTE, layer);
      });
    },
    draw(canvas: HTMLCanvasElement, progress: number) {
      if (!gl.isProgram(program)) return false;
      const ctx = canvas.getContext("2d");
      if (!ctx) return false;
      gl.uniform1f(time, (progress % 1) * count);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      ctx.drawImage(surface, 0, 0);
      return true;
    },
    dispose() {
      gl.deleteTexture(texture);
      gl.deleteProgram(program);
    },
  };
}
