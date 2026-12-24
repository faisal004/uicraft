import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { ComponentThumbnail } from "@/components/library/demos";
import { DeferredPreview } from "@/components/mdx/deferred-preview";
import { NewBadge } from "@/components/new-badge";
import { getComponentsByCategory } from "@/lib/library";
import { siteConfig } from "@/lib/site";

const title = "Animated React components";
const description =
  "Copy-paste React components grown out of UICraft experiments. One file each, with props, examples, and notes on when to use them.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/components" },
  openGraph: {
    type: "website",
    url: "/components",
    siteName: siteConfig.name,
    title: `${title} | UICraft`,
    description,
    images: ["/opengraph-image"],
  },
  twitter: {
    card: "summary_large_image",
    title: `${title} | UICraft`,
    description,
    images: ["/twitter-image"],
  },
};

export default function ComponentsPage() {
  const groups = getComponentsByCategory();
  const dates = groups.flatMap((group) => group.components.map((component) => component.publishedAt));

  return (
    <div className="px-4 py-10 sm:px-8 sm:py-14 lg:px-12">
      <div className="mx-auto max-w-7xl">
        <h1 className="font-heading text-3xl sm:text-4xl">Components</h1>
        <p className="mt-3 max-w-xl text-pretty text-[15px] leading-7 text-(--craft-muted)">
          Lab experiments rebuilt for real interfaces. Each one is a single file you copy into your
          project and shape with props.
        </p>

        <div className="mt-10 grid gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
          {groups.flatMap((group) =>
            group.components.map((component) => (
              <article key={component.slug}>
                <div className="grid aspect-[16/10] place-items-center overflow-hidden border border-foreground/10 bg-(--craft-muted-surface) p-6">
                  <DeferredPreview>
                    <ComponentThumbnail slug={component.slug} />
                  </DeferredPreview>
                </div>
                <Link
                  href={component.href}
                  className="group mt-4 block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--craft-accent)"
                >
                  <p className="text-xs text-foreground/50">{group.title}</p>
                  <h2 className="mt-1 flex items-center justify-between gap-4 font-medium group-hover:text-(--craft-accent)">
                    <span>
                      {component.title}
                      <NewBadge date={component.publishedAt} among={dates} className="ml-2.5 align-middle" />
                    </span>
                    <ArrowUpRight className="size-4 text-(--craft-accent)" aria-hidden="true" />
                  </h2>
                  <p className="mt-1 text-pretty text-sm leading-6 text-(--craft-muted)">
                    {component.description}
                  </p>
                </Link>
              </article>
            )),
          )}
        </div>
      </div>
    </div>
  );
}
