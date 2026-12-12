import type { Frame, Peel } from "./pinch-frame-peel";
import { BASIC_EFFECTS, FRAGMENT, GLYPHS, SHADER_EFFECTS, VERTEX } from "./pinch-frame-shaders";

type Source = HTMLImageElement | HTMLVideoElement;
export type ShaderEffect = (typeof SHADER_EFFECTS)[number]["value"] | (typeof BASIC_EFFECTS)[number];
export type Layer = { frame: Frame; effect: ShaderEffect; peel: Peel | null };
const shaderOrder = [...SHADER_EFFECTS.map(({ value }) => value), ...BASIC_EFFECTS];
const movingEffects = new Set<ShaderEffect>(["chrome", "foil", "prism", "leaks", "plastic"]);

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Couldn’t allocate a frame shader.");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(message || "Couldn’t compile a frame shader.");
  }
  return shader;
}

function makeTexture(gl: WebGL2RenderingContext) {
  const texture = gl.createTexture();
  if (!texture) throw new Error("Couldn’t allocate a frame texture.");
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

function glyphAtlas() {
  const atlas = document.createElement("canvas");
  const width = 32;
  const height = 56;
  atlas.width = width * GLYPHS.length;
  atlas.height = height;
  const context = atlas.getContext("2d");
  if (!context) throw new Error("Couldn’t draw the ASCII glyphs.");
  context.fillStyle = "#000";
  context.fillRect(0, 0, atlas.width, atlas.height);
  context.fillStyle = "#fff";
  context.font = "600 46px monospace";
  context.textAlign = "center";
  context.textBaseline = "middle";
  Array.from(GLYPHS).forEach((glyph, index) => {
    context.fillText(glyph, (index + 0.5) * width, height * 0.54);
  });
  return atlas;
}

export function createFrameRenderer(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("webgl2", { antialias: false, depth: false });
  if (!context) throw new Error("Frame shaders need WebGL2.");
  const gl = context;

  const program = gl.createProgram();
  if (!program) throw new Error("Couldn’t allocate the frame program.");
  let vertex: WebGLShader | undefined;
  let fragment: WebGLShader | undefined;
  let image: WebGLTexture | undefined;
  let glyphs: WebGLTexture | undefined;
  const dispose = () => {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    if (image) gl.deleteTexture(image);
    if (glyphs) gl.deleteTexture(glyphs);
    gl.deleteProgram(program);
  };

  try {
    vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || "Couldn’t link the frame shaders.");
    }
    gl.detachShader(program, vertex);
    gl.detachShader(program, fragment);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    vertex = fragment = undefined;
    gl.useProgram(program);

    gl.activeTexture(gl.TEXTURE0);
    image = makeTexture(gl);
    gl.uniform1i(gl.getUniformLocation(program, "uImage"), 0);
    gl.activeTexture(gl.TEXTURE1);
    glyphs = makeTexture(gl);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, glyphAtlas());
    gl.uniform1i(gl.getUniformLocation(program, "uGlyphs"), 1);
    gl.activeTexture(gl.TEXTURE0);
  } catch (error) {
    dispose();
    throw error;
  }

  const resolution = gl.getUniformLocation(program, "uRes");
  const crop = gl.getUniformLocation(program, "uCrop");
  const phase = gl.getUniformLocation(program, "uPhase");
  const motion = gl.getUniformLocation(program, "uMotion");
  const effect = gl.getUniformLocation(program, "uEffect");
  const frameBounds = gl.getUniformLocation(program, "uFrame");
  const peelLine = gl.getUniformLocation(program, "uPeel");
  const pull = gl.getUniformLocation(program, "uPull");
  const alpha = gl.getUniformLocation(program, "uAlpha");
  let lastSource: Source | null = null;
  let lastFrame: number | string | null = null;

  function draw(source: Source, layers: Layer[], seconds: number, animate: boolean) {
    if (gl.isContextLost()) throw new Error("The WebGL context was lost.");
    const video = source instanceof HTMLVideoElement;
    const sourceWidth = video ? source.videoWidth : source.naturalWidth;
    const sourceHeight = video ? source.videoHeight : source.naturalHeight;
    if (!sourceWidth || !sourceHeight || (video ? source.readyState < 2 : !source.complete)) return;

    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const ratio = Math.min(window.devicePixelRatio, 1280 / clientWidth);
    const width = Math.round(clientWidth * ratio);
    const height = Math.round(clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const frameId = video ? source.currentTime : source.currentSrc;
    if (source !== lastSource || frameId !== lastFrame) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      lastSource = source;
      lastFrame = frameId;
    }

    const scale = Math.max(clientWidth / sourceWidth, clientHeight / sourceHeight);
    const aspect = width / height;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!layers.length) return;

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(resolution, width, height);
    gl.uniform2f(crop, (video ? -1 : 1) * clientWidth / (sourceWidth * scale), clientHeight / (sourceHeight * scale));

    for (const { frame, effect: shader, peel } of layers) {
      const moves = animate && movingEffects.has(shader);
      gl.uniform1f(phase, moves ? (seconds / 6) % 1 : 0);
      gl.uniform1f(motion, moves ? 0.65 : 0);
      gl.uniform1i(effect, shaderOrder.indexOf(shader));
      gl.uniform4f(frameBounds, frame.left * aspect, frame.top, (frame.left + frame.width) * aspect, frame.top + frame.height);
      const peeling = peel && peel.amount > 0.001;
      gl.uniform1f(pull, peeling ? peel.amount : 0);
      gl.uniform1f(alpha, peeling ? peel.alpha : 1);
      if (peeling) gl.uniform4f(peelLine, peel.origin.x, peel.origin.y, peel.direction.x, peel.direction.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  return { draw, dispose };
}
