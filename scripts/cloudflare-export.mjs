// Builds the site as static files for Cloudflare: `npm run build:cloudflare`.
//
// Runs `next build` with a static export, then adds what the export cannot carry itself:
//   out/_redirects  the old craft URLs
//   out/_headers    types for the image routes that have no file extension, and asset caching
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import nextEnv from "@next/env";

import { craftRedirects } from "./craft-redirects.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "out");
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const IMAGE_ROUTES = new Set(["opengraph-image", "apple-icon"]);

nextEnv.loadEnvConfig(ROOT, false);

// Both are baked into the pages at build time, so a missing one breaks the live site quietly.
for (const name of ["NEXT_PUBLIC_SITE_URL", "NEXT_PUBLIC_CLIPS_URL"]) {
  if (!process.env[name]) {
    console.error(`${name} is not set. See .env.example.`);
    process.exit(1);
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
const build = spawnSync("npx", ["next", "build"], {
  cwd: ROOT,
  stdio: "inherit",
  env: { ...process.env, STATIC_EXPORT: "1" },
});
if (build.status !== 0) process.exit(build.status ?? 1);

// Clips are served from R2; public/clips only exists on machines that capture them.
fs.rmSync(path.join(OUT, "clips"), { recursive: true, force: true });

const redirects = [{ from: "/canvas-basics", to: "/courses/canvas" }, ...craftRedirects(ROOT)];
fs.writeFileSync(
  path.join(OUT, "_redirects"),
  [
    ...redirects.map(({ from, to }) => `${from} ${to} 308`),
    ...craftRedirects(ROOT).map(({ from, to }) => `${from}/* ${to}/:splat 308`),
    "",
  ].join("\n"),
);

const files = fs
  .readdirSync(OUT, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.join(entry.parentPath, entry.name));

const imageRoutes = new Set(
  files
    .filter((file) => IMAGE_ROUTES.has(path.basename(file)))
    .map((file) => path.relative(OUT, file).split(path.sep))
    // One wildcard covers every craft or component; Cloudflare allows 100 header rules in total.
    .map((parts) => (parts.length > 2 ? `/${parts[0]}/*/${parts.at(-1)}` : `/${parts.join("/")}`)),
);
fs.writeFileSync(
  path.join(OUT, "_headers"),
  [
    "/_next/static/*\n  Cache-Control: public, max-age=31536000, immutable",
    ...[...imageRoutes].map((route) => `${route}\n  Content-Type: image/png`),
    "/feed.xml\n  Content-Type: application/rss+xml; charset=utf-8",
    "",
  ].join("\n"),
);

const tooBig = files.filter((file) => fs.statSync(file).size > MAX_FILE_BYTES);
if (tooBig.length) {
  console.error(`Over Cloudflare's 25 MiB file limit:\n${tooBig.map((file) => `  ${path.relative(OUT, file)}`).join("\n")}`);
  process.exit(1);
}
console.log(`\nout/ is ready: ${files.length} files, ${redirects.length} redirects.`);
