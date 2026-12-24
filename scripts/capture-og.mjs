// Captures each craft's social preview: a 1200×630 screenshot and a short looping mp4.
//
//   npm run dev            # in another terminal
//   npm run og             # every craft
//   npm run og pull-cord   # just the crafts you name
//   npm run clips          # the playground canvas loops: public/clips/<slug>-<theme>.mp4 and .jpg, then uploads them to R2 (--no-push skips that)
//
// Files land in public/og/<slug>.png and public/og/<slug>.mp4. The craft's opengraph-image route
// serves the png when it exists, and its metadata adds the mp4 as og:video.
// Needs Playwright's Chromium (`npx playwright install chromium`) and ffmpeg on the PATH.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";

const BASE = process.env.OG_BASE_URL ?? "http://localhost:3000";
const ROOT = path.resolve(import.meta.dirname, "..");
const CONTENT = path.join(ROOT, "src/content/craft");
const OUT = path.join(ROOT, "public/og");

// The craft layout has a 240px sidebar at desktop widths, so a 1440px window leaves the stage
// exactly 1200px wide.
const SIDEBAR = 240;
const WIDTH = 1200;
const HEIGHT = 630;
const CLIP_SECONDS = 4;
// Crafts whose story needs longer than that, in seconds.
const LONGER = { "umbrella-qr": 11, "sundial-qr": 7, "lily-pond-qr": 10, "shattered-qr": 6, "stadium-qr": 9, "tiny-farm-qr": 24 };

const CLIPS = process.argv.includes("--clips");
const CLIPS_OUT = path.join(ROOT, "public/clips");
const CLIP_LOOP_SECONDS = 5;
const CARDS = JSON.parse(fs.readFileSync(path.join(ROOT, "src/lib/canvas-cards.json"), "utf8"));

const smoothScroll = async (page, distance, ms) => {
  const box = await page.locator(".craft-stage").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const steps = Math.round(ms / 16);
  for (let i = 0; i < steps; i++) {
    const eased = Math.sin((Math.PI * (i + 0.5)) / steps);
    await page.mouse.wheel(0, (distance / steps) * eased * (Math.PI / 2));
    await page.waitForTimeout(16);
  }
};
const CLIP_ACTIONS = {
  "genie-video": (page) => smoothScroll(page, 900, 3200),
  "video-burst": (page) => smoothScroll(page, 2400, 3600),
  "type-tunnel": async (page) => {
    const box = await page.locator(".craft-stage").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < 40; i++) {
      await page.mouse.wheel(0, 60);
      await page.waitForTimeout(60);
    }
  },
  "hold-to-shatter": async (page) => {
    const box = await page.getByRole("button", { name: /Delete forever/ }).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(2200);
    await page.mouse.up();
  },
  "lookbook-hover": async (page) => {
    const box = await page.locator(".craft-stage").boundingBox();
    const points = [[0.3, 0.32], [0.5, 0.32], [0.7, 0.32], [0.7, 0.68], [0.5, 0.68], [0.3, 0.68]];
    for (const [px, py] of points) {
      await page.mouse.move(box.x + box.width * px, box.y + box.height * py, { steps: 12 });
      await page.waitForTimeout(550);
    }
  },
};
const clipSize = (slug) => {
  const screen = slug in CARDS.screens;
  const width = screen ? CARDS.screenClipWidth : CARDS.clipWidth;
  const cardWidth = screen ? CARDS.screenWidth : CARDS.width;
  const cardHeight = (screen ? CARDS.screens[slug] : CARDS.cards[slug]) ?? CARDS.defaultHeight;
  const height = Math.round((width * (cardHeight - CARDS.titleHeight)) / cardWidth / 2) * 2;
  return { width, height };
};

// How long to let a craft settle before the screenshot, in ms.
const SETTLE = { "stadium-qr": 3500, "tiny-farm-qr": 3500, "text-to-particles": 4500, "vault-card": 3300, "world-clock-board": 3500, "svg-claw": 3200, "word-swap-claw": 4200 };

// Small crafts get a close-up: the demo is enlarged with CSS zoom, so it renders sharp at the bigger
// size while the stage's grid stays at its usual scale.
const ZOOM = { "tasteful-button": 3, "tasteful-tabs": 2.5, "waving-flag": 2.5 };

// Crafts whose best still comes after their action: how long to wait for it, in ms.
const STILL_AFTER = { "umbrella-qr": 3000, "sundial-qr": 6000, "lily-pond-qr": 7500, "shattered-qr": 2500, "stadium-qr": 3100, "tiny-farm-qr": 8500 };

// Crafts that only move when touched get a scripted touch while the video records.
const ACTIONS = {
  "umbrella-qr": (page) => page.getByRole("button", { name: "Make it rain" }).click(),
  "sundial-qr": (page) => page.getByRole("button", { name: "Let the sun set" }).click(),
  "lily-pond-qr": (page) => page.getByRole("button", { name: "Drop a pebble" }).click(),
  "shattered-qr": (page) => page.getByRole("button", { name: "Line it up" }).click(),
  "stadium-qr": (page) => page.getByRole("button", { name: "Start the wave" }).click(),
  "tiny-farm-qr": (page) => page.getByRole("button", { name: "Plough it" }).click(),
  // Turn the ring through the afternoon's weather, pausing at each stop.
  "weather-bitmap": async (page) => {
    const box = await page.locator(".craft-stage [data-face]").boundingBox();
    const at = (degrees) => {
      const angle = (degrees * Math.PI) / 180;
      return [
        box.x + box.width / 2 + Math.cos(angle) * box.width * 0.44,
        box.y + box.height / 2 + Math.sin(angle) * box.height * 0.44,
      ];
    };
    await page.mouse.move(...at(-30));
    await page.waitForTimeout(500);
    await page.mouse.down();
    for (let stop = 0; stop < 3; stop++) {
      for (let step = 1; step <= 15; step++) {
        await page.mouse.move(...at(-30 + stop * 30 + step * 2));
        await page.waitForTimeout(16);
      }
      await page.waitForTimeout(650);
    }
    await page.mouse.up();
  },
  "bitmap-device": async (page) => {
    await page.waitForTimeout(900);
    for (let turn = 0; turn < 2; turn++) {
      await page.locator('.craft-stage [aria-label="Channel"] [data-face]').click();
      await page.waitForTimeout(1300);
    }
  },
  "timezone-sky": (page) => page.getByRole("tab", { name: "London", exact: true }).click(),
  "tear-off-ticket": async (page) => {
    const corner = page.locator("[data-ticket-corner]");
    const box = await corner.boundingBox();
    const x = box.x + box.width * 0.8;
    const y = box.y + box.height * 0.42;
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let step = 1; step <= 28; step++) {
      await page.mouse.move(x + step * 4.25, y - step * 0.4);
      await page.waitForTimeout(32);
    }
    await page.mouse.up();
    await page.waitForTimeout(1600);
  },
  // The next card in the fan overlaps this one's centre, so fire its click directly.
  "line-landscapes": (page) =>
    page.getByRole("button", { name: "Open the postcard from the Coast" }).evaluate((button) => button.click()),
  "tasteful-button": async (page) => {
    const button = page.locator(".craft-stage button").first();
    await button.hover();
    await page.waitForTimeout(700);
    await page.mouse.down();
    await page.waitForTimeout(180);
    await page.mouse.up();
  },
  "tasteful-tabs": async (page) => {
    for (const name of ["Paper atlas", "Night", "Satellite"]) {
      await page.locator(".craft-stage").getByRole("tab", { name }).click();
      await page.waitForTimeout(900);
    }
  },
  "pull-cord": async (page) => {
    const box = await page.locator('.craft-stage [role="switch"]').boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 6, y + 105, { steps: 20 });
    await page.waitForTimeout(250);
    await page.mouse.up();
  },
  "lanyard-badge": async (page) => {
    const box = await page.locator('.craft-stage [role="button"]').first().boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 140, y + 30, { steps: 12 });
    await page.mouse.move(x + 60, y - 10, { steps: 4 });
    await page.mouse.up();
  },
  "thanos-snap": (page) => page.getByRole("button", { name: "Snap" }).click(),
  "blob-carousel": (page) => page.getByRole("button", { name: "Next photo" }).click(),
  "blob-morph": (page) => page.getByRole("button", { name: "Next photo" }).click(),
  "silhouette-morph": (page) => page.getByRole("button", { name: "Next photo" }).click(),
  "view-transition": (page) => page.getByRole("button", { name: /A week of grey water/ }).click(),
  "zigzag-fold": async (page) => {
    await page.getByRole("button", { name: "Fold across" }).click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Fold down" }).click();
  },
  "genie-video": async (page) => {
    await page.mouse.move(SIDEBAR + WIDTH / 2, HEIGHT / 2);
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, 70);
      await page.waitForTimeout(90);
    }
  },
  // The window controls sit under other hit areas, so fire the button's click directly rather than
  // clicking at its coordinates.
  "genie-minimize": async (page) => {
    await page.waitForTimeout(300);
    await page.locator('button[aria-label="Minimise Player"]').evaluate((button) => button.click());
    // Let it pour into the Dock, then click its Dock thumbnail so it pours back out.
    await page.waitForTimeout(1600);
    await page.locator('button[aria-label^="Restore"]:not([disabled])').first().evaluate((button) => button.click());
  },
};

function crafts() {
  return fs
    .readdirSync(CONTENT)
    .filter((file) => file.endsWith(".mdx"))
    .map((file) => {
      const source = fs.readFileSync(path.join(CONTENT, file), "utf8");
      const field = (name) => source.match(new RegExp(`^${name}:\\s*(.+)$`, "m"))?.[1].trim();
      return { slug: file.replace(/\.mdx$/, ""), kind: field("kind"), concept: field("concept") };
    })
    .filter((craft) => craft.kind === "craft" && craft.concept);
}

async function captureClip(browser, { slug, concept }, tmp, theme) {
  const { width, height } = clipSize(slug);
  const context = await browser.newContext({
    viewport: { width: SIDEBAR + width, height },
    colorScheme: theme,
    recordVideo: { dir: tmp, size: { width: SIDEBAR + width, height } },
  });
  await context.addInitScript((value) => localStorage.setItem("theme", value), theme);
  const page = await context.newPage();
  const started = Date.now();

  await page.goto(`${BASE}/craft/${concept}/${slug}`, { waitUntil: "networkidle" });
  await page.addStyleTag({ content: "nextjs-portal, [data-og-hide], .tp-dfwv, .tp-rotv, .craft-stage > p { display: none !important; }" });
  if (ZOOM[slug]) {
    await page.addStyleTag({ content: `.craft-stage > :not(h1) { zoom: ${ZOOM[slug] * 0.75}; }` });
  }
  await page.waitForTimeout(SETTLE[slug] ?? 2000);
  const clipStart = Math.max(0, (Date.now() - started) / 1000 - 0.2);

  const action = (CLIP_ACTIONS[slug] ?? ACTIONS[slug])?.(page);
  await page.waitForTimeout(CLIP_LOOP_SECONDS * 1000);
  await action;

  const video = page.video();
  await context.close();
  const webm = await video.path();
  const base = path.join(CLIPS_OUT, `${slug}-${theme}`);
  const crop = `crop=${width}:${height}:${SIDEBAR}:0`;

  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error",
    "-ss", clipStart.toFixed(2), "-i", webm, "-t", String(CLIP_LOOP_SECONDS),
    "-vf", `${crop},fps=30`,
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "28", "-preset", "slow",
    "-movflags", "+faststart", "-an",
    `${base}.mp4`,
  ]);
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error",
    "-ss", clipStart.toFixed(2), "-i", webm,
    "-vf", crop, "-frames:v", "1", "-q:v", "4",
    `${base}.jpg`,
  ]);
}

async function capture(browser, { slug, concept }, tmp) {
  const context = await browser.newContext({
    viewport: { width: SIDEBAR + WIDTH, height: HEIGHT },
    colorScheme: "dark",
    recordVideo: { dir: tmp, size: { width: SIDEBAR + WIDTH, height: HEIGHT } },
  });
  // The site reads its theme from localStorage before the first paint.
  await context.addInitScript(() => localStorage.setItem("theme", "dark"));
  const page = await context.newPage();
  const started = Date.now();

  await page.goto(`${BASE}/craft/${concept}/${slug}`, { waitUntil: "networkidle" });
  // Hide the Next.js dev badge, and control panels a demo marks with data-og-hide.
  await page.addStyleTag({ content: "nextjs-portal, [data-og-hide] { display: none !important; }" });
  if (ZOOM[slug]) {
    await page.addStyleTag({ content: `.craft-stage > :not(h1) { zoom: ${ZOOM[slug]}; }` });
  }
  await page.waitForTimeout(SETTLE[slug] ?? 2000);

  const still = () =>
    page.screenshot({
      path: path.join(OUT, `${slug}.png`),
      clip: { x: SIDEBAR, y: 0, width: WIDTH, height: HEIGHT },
    });
  const seconds = LONGER[slug] ?? CLIP_SECONDS;
  if (!STILL_AFTER[slug]) await still();
  const clipStart = Math.max(0, (Date.now() - started) / 1000 - 0.2);

  await ACTIONS[slug]?.(page);
  if (STILL_AFTER[slug]) {
    await page.waitForTimeout(STILL_AFTER[slug]);
    await still();
  }
  await page.waitForTimeout(seconds * 1000 - (STILL_AFTER[slug] ?? 0));

  const video = page.video();
  await context.close();
  const webm = await video.path();

  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error",
    "-ss", clipStart.toFixed(2), "-i", webm, "-t", String(seconds),
    "-vf", `crop=${WIDTH}:${HEIGHT}:${SIDEBAR}:0,fps=30`,
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "30", "-preset", "slow",
    "-movflags", "+faststart", "-an",
    path.join(OUT, `${slug}.mp4`),
  ]);
}

// Use Playwright's own Chromium when it's installed. If it isn't, fall back to OG_CHROMIUM or the
// newest complete headless Chromium already in Playwright's cache, so a stalled download doesn't block.
// On a Mac it draws with the GPU: without it, heavy WebGL scenes record in slow motion.
const GPU = process.platform === "darwin" ? ["--use-angle=metal", "--enable-gpu"] : [];

async function launch() {
  if (process.env.OG_CHROMIUM) return chromium.launch({ executablePath: process.env.OG_CHROMIUM, args: GPU });
  try {
    return await chromium.launch({ args: GPU });
  } catch (error) {
    const cache = path.join(os.homedir(), "Library/Caches/ms-playwright");
    const shells = fs.existsSync(cache)
      ? fs
          .readdirSync(cache)
          .filter((dir) => dir.startsWith("chromium_headless_shell-"))
          .filter((dir) => fs.existsSync(path.join(cache, dir, "INSTALLATION_COMPLETE")))
          .sort()
          .reverse()
      : [];
    for (const dir of shells) {
      const folder = fs.readdirSync(path.join(cache, dir)).find((name) => name.startsWith("chrome-headless-shell"));
      const binary = folder && path.join(cache, dir, folder, "chrome-headless-shell");
      if (binary && fs.existsSync(binary)) {
        console.log(`Using ${dir} (Playwright's own Chromium isn't installed)`);
        return chromium.launch({ executablePath: binary, args: GPU });
      }
    }
    throw error;
  }
}

const only = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const list = crafts().filter((craft) => only.length === 0 || only.includes(craft.slug));
if (list.length === 0) {
  console.error(`No crafts match: ${only.join(", ")}`);
  process.exit(1);
}

fs.mkdirSync(CLIPS ? CLIPS_OUT : OUT, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "og-"));
const browser = await launch();
let failed = 0;

for (const craft of list) {
  try {
    if (CLIPS) {
      for (const theme of ["dark", "light"]) await captureClip(browser, craft, tmp, theme);
      const kb = (file) => Math.round(fs.statSync(path.join(CLIPS_OUT, file)).size / 1024);
      console.log(`✓ ${craft.slug}  dark ${kb(`${craft.slug}-dark.mp4`)} KB  light ${kb(`${craft.slug}-light.mp4`)} KB`);
      continue;
    }
    await capture(browser, craft, tmp);
    const kb = (file) => Math.round(fs.statSync(path.join(OUT, file)).size / 1024);
    console.log(`✓ ${craft.slug}  png ${kb(`${craft.slug}.png`)} KB  mp4 ${kb(`${craft.slug}.mp4`)} KB`);
  } catch (error) {
    failed += 1;
    console.error(`✗ ${craft.slug}: ${error.message.split("\n")[0]}`);
  }
}

await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
if (CLIPS && !process.argv.includes("--no-push")) {
  const { pushClips } = await import("./push-clips.mjs");
  await pushClips(list.map((craft) => craft.slug));
}
process.exit(failed ? 1 : 0);
