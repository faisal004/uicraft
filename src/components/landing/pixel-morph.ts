type Grid = { columns: number; rows: number; cell: number; width: number; height: number };
type Rgb = [number, number, number];
type Picture = { colors: Uint8ClampedArray; filled: number[] };

const COVER = 420;
const TRAVEL = 1050;
const REVEAL = 520;
/** Share of each phase spent staggering, so the squares move as a wave instead of all at once. */
const SPREAD = 0.55;
const PIXELS = 5200;
const SETTLE = 220;
const LOAD_LIMIT = 2500;
const DETAIL = 4;
const LINE = 7;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const cssImages = new Map<string, HTMLImageElement>();
const COLOR = /(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)/g;
const urlIn = (value: string) => value.match(/url\("?([^")]+)"?\)/)?.[1];

/** Waits until a demo has loaded its code and pictures. */
async function ready(layer: HTMLElement, alive: () => boolean) {
  const deadline = performance.now() + LOAD_LIMIT;
  while (alive() && performance.now() < deadline) {
    // The carousels keep their canvas at opacity 0 until every photo is in.
    const drawn = [...layer.querySelectorAll("canvas")].every((canvas) => canvas.style.opacity !== "0");
    if (layer.childElementCount && drawn && [...layer.querySelectorAll("img")].every((image) => image.complete)) break;
    await wait(40);
  }
  const urls = new Set<string>();
  for (const element of layer.querySelectorAll<HTMLElement>("*")) {
    const url = urlIn(getComputedStyle(element).backgroundImage);
    if (url && !cssImages.has(url)) urls.add(url);
  }
  await Promise.all(
    [...urls].map(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode().then(() => cssImages.set(url, image), () => undefined);
    }),
  );
}

function cover(context: CanvasRenderingContext2D, source: CanvasImageSource, w: number, h: number, box: DOMRect, fit: string) {
  if (!w || !h || !box.width || !box.height) return;
  if (fit !== "cover") {
    context.drawImage(source, box.x, box.y, box.width, box.height);
    return;
  }
  const scale = Math.max(box.width / w, box.height / h);
  const sw = box.width / scale;
  const sh = box.height / scale;
  context.drawImage(source, (w - sw) / 2, (h - sh) / 2, sw, sh, box.x, box.y, box.width, box.height);
}

function paintText(context: CanvasRenderingContext2D, node: Text, style: CSSStyleDeclaration) {
  const text = node.data.trim();
  if (!text) return;
  const range = document.createRange();
  range.selectNodeContents(node);
  const box = range.getBoundingClientRect();
  context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  context.fillStyle = style.color;
  context.textBaseline = "middle";
  context.fillText(text, box.x, box.y + box.height / 2, box.width || undefined);
}

function paintShape(context: CanvasRenderingContext2D, element: SVGGraphicsElement, style: CSSStyleDeclaration) {
  const matrix = element.getScreenCTM();
  if (!matrix) return;
  context.save();
  context.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
  const path = new Path2D();
  if (element instanceof SVGPathElement) path.addPath(new Path2D(element.getAttribute("d") ?? ""));
  else if (element instanceof SVGCircleElement) {
    path.arc(element.cx.baseVal.value, element.cy.baseVal.value, element.r.baseVal.value, 0, Math.PI * 2);
  } else if (element instanceof SVGLineElement) {
    path.moveTo(element.x1.baseVal.value, element.y1.baseVal.value);
    path.lineTo(element.x2.baseVal.value, element.y2.baseVal.value);
  } else if (element instanceof SVGRectElement) {
    path.rect(element.x.baseVal.value, element.y.baseVal.value, element.width.baseVal.value, element.height.baseVal.value);
  }
  if (element instanceof SVGTextContentElement && element.getNumberOfChars()) {
    const start = element.getStartPositionOfChar(0);
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    context.fillStyle = style.fill === "none" ? "transparent" : style.fill;
    context.textBaseline = "alphabetic";
    context.fillText(element.textContent ?? "", start.x, start.y, element.getComputedTextLength());
  } else {
    if (style.fill !== "none") {
      context.fillStyle = style.fill;
      context.fill(path);
    }
    if (style.stroke !== "none") {
      context.strokeStyle = style.stroke;
      context.lineWidth = parseFloat(style.strokeWidth) || 1;
      context.stroke(path);
    }
  }
  context.restore();
}

/** Draws a rough copy of a demo. It only has to look right once it is averaged down to small squares. */
function paint(context: CanvasRenderingContext2D, element: Element) {
  const style = getComputedStyle(element);
  // A canvas may still be fading in, so what counts is where its fade ends.
  const opacity = Number(element instanceof HTMLCanvasElement ? element.style.opacity || 1 : style.opacity);
  if (style.display === "none" || opacity === 0 || element.classList.contains("sr-only")) return;
  const facesAway =
    style.backfaceVisibility === "hidden" && style.transform !== "none" && new DOMMatrix(style.transform).m33 < 0;
  if (facesAway || element.matches("defs, mask, clipPath, style, legend")) return;

  const box = element.getBoundingClientRect();
  const shown = style.visibility === "visible";
  context.save();
  context.globalAlpha *= opacity;

  if (element instanceof SVGGraphicsElement && !(element instanceof SVGSVGElement)) {
    if (element instanceof SVGGElement) for (const child of element.children) paint(context, child);
    else if (shown) paintShape(context, element, style);
    context.restore();
    return;
  }

  if (shown && box.width && box.height) {
    context.fillStyle = style.backgroundColor;
    context.fillRect(box.x, box.y, box.width, box.height);
    if (style.backgroundImage !== "none") {
      const image = cssImages.get(urlIn(style.backgroundImage) ?? "");
      if (image) context.drawImage(image, box.x, box.y, box.width, box.height);
      else {
        const colors = style.backgroundImage.match(COLOR) ?? [];
        const gradient = context.createLinearGradient(box.x, box.y, box.right, box.bottom);
        colors.forEach((color, index) => gradient.addColorStop(colors.length > 1 ? index / (colors.length - 1) : 0, color));
        context.fillStyle = gradient;
        context.fillRect(box.x, box.y, box.width, box.height);
      }
    }
    if (parseFloat(style.borderTopWidth) > 0) {
      // A hairline would average away to nothing, so it is drawn as thick as a square in soft ink.
      const alpha = context.globalAlpha;
      context.globalAlpha = alpha * 0.3;
      context.strokeStyle = style.color;
      context.lineWidth = LINE;
      context.strokeRect(box.x, box.y, box.width, box.height);
      context.globalAlpha = alpha;
    }
    if (element instanceof HTMLCanvasElement) cover(context, element, element.width, element.height, box, "fill");
    if (element instanceof HTMLImageElement && element.complete) {
      cover(context, element, element.naturalWidth, element.naturalHeight, box, style.objectFit);
    }
  }

  if (style.overflowX !== "visible") {
    context.beginPath();
    context.rect(box.x, box.y, box.width, box.height);
    context.clip();
  }
  for (const child of element.childNodes) {
    if (child instanceof Element) paint(context, child);
    else if (child instanceof Text && shown) paintText(context, child, style);
  }
  context.restore();
}

function sample(layer: HTMLElement, stage: DOMRect, grid: Grid, page: Rgb): Picture {
  const big = document.createElement("canvas");
  big.width = grid.columns * DETAIL;
  big.height = grid.rows * DETAIL;
  const ink = big.getContext("2d")!;
  ink.imageSmoothingQuality = "high";
  ink.fillStyle = `rgb(${page.join(" ")})`;
  ink.fillRect(0, 0, big.width, big.height);
  ink.scale(DETAIL / grid.cell, DETAIL / grid.cell);
  ink.translate(-stage.x, -stage.y);
  for (const child of layer.children) paint(ink, child);

  const pixels = ink.getImageData(0, 0, big.width, big.height).data;
  const colors = new Uint8ClampedArray(grid.columns * grid.rows * 3);
  const filled: number[] = [];
  // Column by column, so a square keeps its place from left to right as it travels.
  for (let column = 0; column < grid.columns; column++) {
    for (let row = 0; row < grid.rows; row++) {
      const sum = [0, 0, 0];
      for (let y = 0; y < DETAIL; y++) {
        for (let x = 0; x < DETAIL; x++) {
          const at = ((row * DETAIL + y) * big.width + column * DETAIL + x) * 4;
          for (let channel = 0; channel < 3; channel++) sum[channel] += pixels[at + channel];
        }
      }
      const cell = row * grid.columns + column;
      let difference = 0;
      for (let channel = 0; channel < 3; channel++) {
        const value = sum[channel] / DETAIL ** 2;
        colors[cell * 3 + channel] = value;
        difference += Math.abs(value - page[channel]);
      }
      if (difference > 14) filled.push(cell);
    }
  }
  return { colors, filled };
}

/** Samples both layers in one frame. Resizing makes an idle WebGL carousel draw again, and its picture can only be read right then. */
function sampleBoth(from: HTMLElement, to: HTMLElement, read: () => void) {
  return new Promise<void>((resolve, reject) => {
    const idle = [from, to].filter((layer) => layer.querySelector("[aria-roledescription=carousel]"));
    for (const layer of idle) layer.style.right = "1px";
    const observer = new ResizeObserver(() => {
      observer.disconnect();
      try {
        read();
        resolve();
      } catch (error) {
        reject(error);
      } finally {
        for (const layer of idle) layer.style.right = "";
      }
    });
    observer.observe(from);
  });
}

function pageColor(layer: HTMLElement): Rgb {
  const context = document.createElement("canvas").getContext("2d")!;
  context.fillStyle = getComputedStyle(layer).backgroundColor;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

/**
 * Turns one demo into another. The old one flips into small squares, the squares fly to where the new one
 * needs them, changing color on the way, and then flip open to show it. Returns a function that stops it.
 */
export function pixelMorph(canvas: HTMLCanvasElement, from: HTMLElement, to: HTMLElement, done: () => void) {
  let stopped = false;
  let frame = 0;
  const context = canvas.getContext("2d")!;
  const finish = () => {
    if (stopped) return;
    stopped = true;
    to.style.opacity = "";
    done();
  };

  async function run() {
    to.style.opacity = "0";
    await ready(to, () => !stopped);
    await ready(from, () => !stopped);
    await wait(SETTLE);
    if (stopped) return;

    const stage = canvas.getBoundingClientRect();
    const cell = Math.max(7, Math.ceil(Math.sqrt((stage.width * stage.height) / PIXELS)));
    const grid: Grid = {
      cell,
      columns: Math.ceil(stage.width / cell),
      rows: Math.ceil(stage.height / cell),
      width: stage.width,
      height: stage.height,
    };
    const page = pageColor(from);
    let a!: Picture;
    let b!: Picture;
    await sampleBoth(from, to, () => {
      const box = canvas.getBoundingClientRect();
      a = sample(from, box, grid, page);
      b = sample(to, box, grid, page);
    });
    if (stopped) return;
    if (!a.filled.length || !b.filled.length) return finish();

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(stage.width * dpr);
    canvas.height = Math.round(stage.height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    const paper = `rgb(${page.join(" ")})`;
    const total = grid.columns * grid.rows;
    const wave = Float32Array.from({ length: total }, (_, index) => {
      const column = index % grid.columns;
      const row = Math.floor(index / grid.columns);
      return clamp((column / grid.columns) * 0.72 + (row / grid.rows) * 0.18 + Math.random() * 0.1);
    });
    const count = Math.max(a.filled.length, b.filled.length);
    const squares = Array.from({ length: count }, (_, index) => {
      const start = a.filled[Math.floor((index * a.filled.length) / count)];
      const end = b.filled[Math.floor((index * b.filled.length) / count)];
      return { start, end, delay: clamp(wave[start] * 0.75 + Math.random() * 0.25), bend: (Math.random() - 0.5) * cell * 14 };
    });

    const flipped = (index: number, elapsed: number, length: number) =>
      easeOut(clamp((elapsed / length - wave[index] * SPREAD) / (1 - SPREAD)));

    /** One picture as squares, each turned open by `turn` around its own middle. */
    const drawTiles = (picture: Picture, turn: (index: number) => number) => {
      for (let index = 0; index < total; index++) {
        const open = turn(index);
        if (open <= 0) continue;
        const x = (index % grid.columns) * cell;
        const y = Math.floor(index / grid.columns) * cell;
        const width = cell * open;
        const left = x + (cell - width) / 2;
        const at = index * 3;
        context.fillStyle = paper;
        context.fillRect(left, y, width + (open === 1 ? 0.5 : 0), cell + 0.5);
        context.fillStyle = `rgb(${picture.colors[at]},${picture.colors[at + 1]},${picture.colors[at + 2]})`;
        context.fillRect(left, y, width * 0.92, cell * 0.92);
      }
    };

    const drawTravel = (elapsed: number) => {
      context.fillStyle = paper;
      context.fillRect(0, 0, grid.width, grid.height);
      for (const square of squares) {
        const t = easeInOut(clamp((elapsed / TRAVEL - square.delay * SPREAD) / (1 - SPREAD)));
        const arc = Math.sin(Math.PI * t);
        const x1 = square.start % grid.columns;
        const y1 = Math.floor(square.start / grid.columns);
        const x2 = square.end % grid.columns;
        const y2 = Math.floor(square.end / grid.columns);
        const size = cell * (0.92 - 0.42 * arc);
        const x = (x1 + (x2 - x1) * t) * cell + (cell * 0.92 - size) / 2 + arc * square.bend * 0.5;
        const y = (y1 + (y2 - y1) * t) * cell + (cell * 0.92 - size) / 2 - arc * Math.abs(square.bend);
        const p = square.start * 3;
        const q = square.end * 3;
        const mix = (channel: number) =>
          Math.round(a.colors[p + channel] + (b.colors[q + channel] - a.colors[p + channel]) * t);
        context.fillStyle = `rgb(${mix(0)},${mix(1)},${mix(2)})`;
        context.fillRect(x, y, size, size);
      }
    };

    let began = 0;
    const draw = (now: number) => {
      if (stopped) return;
      began ||= now;
      const elapsed = now - began;
      if (elapsed < COVER) {
        context.clearRect(0, 0, grid.width, grid.height);
        drawTiles(a, (index) => flipped(index, elapsed, COVER));
      } else if (elapsed < COVER + TRAVEL) {
        drawTravel(elapsed - COVER);
      } else if (elapsed < COVER + TRAVEL + REVEAL) {
        to.style.opacity = "";
        context.clearRect(0, 0, grid.width, grid.height);
        drawTiles(b, (index) => 1 - flipped(index, elapsed - COVER - TRAVEL, REVEAL));
      } else return finish();
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
  }

  run().catch(finish);

  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    to.style.opacity = "";
  };
}
