// Uploads the canvas clips in public/clips to the reelkit-media R2 bucket, under uicraft/clips/.
//
//   npm run clips:push              upload every clip
//   npm run clips:push -- <slug>... upload only those crafts' clips
//
// Uses your wrangler login (npx wrangler login), so no keys are needed. Each upload bumps
// src/lib/clips-version.json, which the canvas adds to clip URLs as ?v= so browsers fetch the new files.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOCAL = path.join(ROOT, "public/clips");
const BUCKET = process.env.CLIPS_BUCKET ?? "reelkit-media";
const PREFIX = "uicraft/clips";
const VERSION_FILE = path.join(ROOT, "src/lib/clips-version.json");
const TYPES = { ".mp4": "video/mp4", ".jpg": "image/jpeg" };

export async function pushClips(slugs = []) {
  const files = fs
    .readdirSync(LOCAL)
    .filter((name) => name in TYPES || path.extname(name) in TYPES)
    .filter((name) => !slugs.length || slugs.some((slug) => name.startsWith(`${slug}-dark.`) || name.startsWith(`${slug}-light.`)));
  if (!files.length) {
    console.log("No clips to upload.");
    return;
  }
  let next = 0;
  let done = 0;
  const upload = async () => {
    while (next < files.length) {
      const name = files[next++];
      await run("npx", [
        "--yes", "wrangler@4", "r2", "object", "put", `${BUCKET}/${PREFIX}/${name}`,
        "--file", path.join(LOCAL, name),
        "--content-type", TYPES[path.extname(name)],
        "--cache-control", "public, max-age=31536000, immutable",
        "--remote",
      ]);
      process.stdout.write(`\rUploaded ${++done}/${files.length}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, files.length) }, upload));
  process.stdout.write("\n");
  fs.writeFileSync(VERSION_FILE, JSON.stringify({ version: Date.now().toString(36) }, null, 2) + "\n");
  console.log(`R2: ${files.length} files in ${BUCKET}/${PREFIX}. Clip version bumped.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await pushClips(process.argv.slice(2).filter((arg) => !arg.startsWith("-")));
}
