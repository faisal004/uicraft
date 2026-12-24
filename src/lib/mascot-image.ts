import { readFile } from "node:fs/promises";
import path from "node:path";

export async function getMascotImage() {
  const svg = await readFile(path.join(process.cwd(), "public/favicon.svg"));
  return `data:image/svg+xml;base64,${svg.toString("base64")}`;
}
