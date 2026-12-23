import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

/**
 * Crafts used to live at `/craft/<slug>`. They now live at
 * `/craft/<concept>/<slug>`. Built from each craft's frontmatter so a new craft
 * never needs a manual entry. `from` and `to` each cover the page and everything
 * under it. Used by next.config.ts (Vercel) and cloudflare-export.mjs (Cloudflare).
 */
export function craftRedirects(root = process.cwd()) {
  const directory = path.join(root, "src/content/craft");

  const legacy = fs
    .readdirSync(directory)
    .filter((filename) => filename.endsWith(".mdx"))
    .flatMap((filename) => {
      const { data } = matter(fs.readFileSync(path.join(directory, filename), "utf8"));
      if (data.kind !== "craft" || !data.concept) return [];
      const slug = filename.replace(/\.mdx$/, "");
      return [{ from: `/craft/${slug}`, to: `/craft/${data.concept}/${slug}` }];
    });

  return [...legacy, { from: "/craft/canvas/portrait-morph", to: "/craft/webgl/portrait-morph" }];
}
