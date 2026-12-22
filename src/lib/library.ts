import "server-only";

import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

import { componentCategories, type ComponentCategory } from "@/lib/component-categories";

const contentDirectory = path.join(process.cwd(), "src/content/components");
const sourceDirectory = path.join(process.cwd(), "src/components/library");

export type ComponentProp = {
  name: string;
  type: string;
  default?: string;
  description: string;
};

export type ComponentAsset = { label: string; href: string };

export type ComponentEntry = {
  slug: string;
  title: string;
  description: string;
  category: string;
  order: number;
  href: string;
  publishedAt?: string;
};

export type ComponentDocument = ComponentEntry & {
  updatedAt?: string;
  dependencies: string[];
  assets: ComponentAsset[];
  props: ComponentProp[];
  /** Slug of the lab craft this component grew out of. */
  lab?: string;
  /** The component file itself, so the Code tab always matches the live demo. */
  source: string;
  body: string;
};

export type ComponentGroup = ComponentCategory & { components: ComponentEntry[] };

function readComponent(filename: string): ComponentDocument {
  const slug = filename.replace(/\.mdx$/, "");
  const { data, content } = matter(fs.readFileSync(path.join(contentDirectory, filename), "utf8"));

  if (!data.title || !data.description) {
    throw new Error(`${filename} is missing required frontmatter.`);
  }
  if (!componentCategories.some((category) => category.slug === data.category)) {
    throw new Error(
      `${filename} needs a \`category\` from src/lib/component-categories.ts (got ${data.category ?? "nothing"}).`,
    );
  }

  return {
    slug,
    title: String(data.title),
    description: String(data.description),
    category: String(data.category),
    order: Number(data.order ?? 999),
    href: `/components/${slug}`,
    publishedAt: data.publishedAt ? new Date(data.publishedAt).toISOString().slice(0, 10) : undefined,
    updatedAt: data.updatedAt ? new Date(data.updatedAt).toISOString().slice(0, 10) : undefined,
    dependencies: data.dependencies ?? [],
    assets: data.assets ?? [],
    props: data.props ?? [],
    lab: data.lab ? String(data.lab) : undefined,
    source: fs.readFileSync(path.join(sourceDirectory, `${slug}.tsx`), "utf8").trimEnd(),
    body: content.trim(),
  };
}

function componentFiles() {
  return fs.readdirSync(contentDirectory).filter((filename) => filename.endsWith(".mdx"));
}

export function getComponents(): ComponentEntry[] {
  return componentFiles()
    .map(readComponent)
    .map(({ slug, title, description, category, order, href, publishedAt }) => ({
      slug,
      title,
      description,
      category,
      order,
      href,
      publishedAt,
    }))
    .sort((a, b) => a.order - b.order);
}

export function getComponent(slug: string): ComponentDocument | undefined {
  const filename = `${slug}.mdx`;
  return componentFiles().includes(filename) ? readComponent(filename) : undefined;
}

export function getComponentsByCategory(): ComponentGroup[] {
  const components = getComponents();
  return componentCategories
    .map((category) => ({
      ...category,
      components: components.filter((component) => component.category === category.slug),
    }))
    .filter((group) => group.components.length > 0);
}
