import { getCraftsByConcept } from "@/lib/content";
import { getComponents } from "@/lib/library";
import { author, siteConfig, siteUrl } from "@/lib/site";

export const dynamic = "force-static";

export function GET() {
  const groups = getCraftsByConcept();

  const text = [
    `# ${siteConfig.name}`,
    "",
    `> ${siteConfig.description}`,
    "",
    `Made by ${author.name} (${author.url}). Each craft page has a live demo, one copy/paste component, and a beginner tutorial.`,
    "",
    "## Components",
    "",
    "Self-contained React components with props. Each page has the full source, a props table, and usage examples.",
    "",
    ...getComponents().map(
      (component) =>
        `- [${component.title}](${new URL(component.href, siteUrl).href}): ${component.description}`,
    ),
    "",
    "Lab crafts are grouped by concept, the main technique each one is built with.",
    "",
    ...groups.flatMap((group) => [
      `## ${group.title}`,
      "",
      `${group.description} All ${group.title} crafts: ${new URL(`/craft/${group.slug}`, siteUrl).href}`,
      "",
      ...group.crafts.map(
        (craft) =>
          `- [${craft.seoTitle ?? craft.title}](${new URL(craft.href, siteUrl).href}): ${craft.description}`,
      ),
      "",
    ]),
    "",
    "## Optional",
    "",
    `- [RSS feed](${new URL("/feed.xml", siteUrl).href})`,
    `- [Sitemap](${new URL("/sitemap.xml", siteUrl).href})`,
    "",
  ].join("\n");

  return new Response(text, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
