import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { JsonLd } from "@/components/json-ld";
import { getContentBySlug, getCraftContent, getCraftsByConcept } from "@/lib/content";
import { getComponent, getComponents } from "@/lib/library";
import { author, siteConfig, siteUrl } from "@/lib/site";

const steps = [
  {
    title: "Find",
    body: "I come across a small piece of craft on X, Pinterest, or someone's site, and I can't stop looking at it.",
  },
  {
    title: "Rebuild",
    body: "I try to make it myself in the lab. Some come out close to the original, and some turn into something else.",
  },
  {
    title: "Reuse",
    body: "If it would be useful in a real interface, I build it again as a component: one file you can copy and shape with props.",
  },
];

const heading = "font-heading text-xl sm:text-2xl";
const link =
  "underline decoration-foreground/25 underline-offset-4 transition-colors hover:text-(--craft-accent) hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--craft-accent)";

const description =
  "Every UI animation and interaction rebuilt on UICraft, grouped by technique: design engineering, CSS, SVG, Canvas, and WebGL. Each one has source code and a tutorial.";

export const metadata: Metadata = {
  title: "UI Animation & Interaction Experiments",
  description,
  alternates: { canonical: "/craft" },
  openGraph: {
    type: "website",
    url: "/craft",
    siteName: siteConfig.name,
    title: "UI Animation & Interaction Experiments | UICraft",
    description,
    images: ["/opengraph-image"],
  },
  twitter: {
    card: "summary_large_image",
    title: "UI Animation & Interaction Experiments | UICraft",
    description,
    images: ["/twitter-image"],
  },
};

export default function CraftPage() {
  const document = getContentBySlug("introduction");
  const crafts = getCraftContent();
  const reused = getComponents().flatMap((entry) => {
    const craft = crafts.find((item) => item.slug === getComponent(entry.slug)?.lab);
    return craft ? [{ component: entry, craft }] : [];
  });

  if (!document) {
    throw new Error("Introduction content is missing.");
  }

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Craft",
          url: new URL("/craft", siteUrl).href,
          description: document.description,
          isPartOf: {
            "@type": "WebSite",
            name: siteConfig.name,
            url: siteUrl.href,
          },
          hasPart: crafts.map((craft) => ({
            "@type": "TechArticle",
            headline: craft.seoTitle ?? craft.title,
            description: craft.description,
            url: new URL(craft.href, siteUrl).href,
            image: new URL(`${craft.href}/opengraph-image`, siteUrl).href,
            datePublished: craft.publishedAt,
            dateModified: craft.updatedAt,
            author,
          })),
        }}
      />
      <div className="px-4 py-10 sm:px-8 sm:py-14 lg:px-12">
        <div className="mx-auto max-w-5xl">
          <h1 className="font-heading text-3xl sm:text-4xl">This is my playground</h1>
          <div className="mt-5 max-w-[62ch] space-y-4 text-pretty text-[15px] leading-7 text-foreground/75">
            <p>
              UICraft isn&apos;t really a component library. It&apos;s where I rebuild interface
              details I like, because making one is the best way I know to understand it.
            </p>
            <p>
              Not everything here starts with something I saw. Sometimes the idea is my own, and
              this is where I try it out.
            </p>
            <p>
              So there are two parts here. The lab holds the experiments, and the components are what
              I kept from them. You can take anything from either.
            </p>
          </div>

          <section className="mt-14">
            <h2 className={heading}>How things get here</h2>
            <ol className="mt-5 divide-y divide-foreground/10 border-y border-foreground/10">
              {steps.map((step) => (
                <li key={step.title} className="grid gap-1 py-4 sm:grid-cols-[9rem_1fr] sm:gap-6">
                  <h3 className="font-medium">{step.title}</h3>
                  <p className="text-pretty text-sm leading-6 text-(--craft-muted)">{step.body}</p>
                </li>
              ))}
            </ol>
          </section>

          <section className="mt-14">
            <h2 className={heading}>From experiment to component</h2>
            <ul className="mt-5 divide-y divide-foreground/10 border-y border-foreground/10 text-sm">
              {reused.map(({ component, craft }) => (
                <li
                  key={component.slug}
                  className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-3 sm:gap-6"
                >
                  <Link href={craft.href} className={`${link} justify-self-start text-foreground/65`}>
                    {craft.title}
                  </Link>
                  <ArrowRight aria-label="became" className="size-4 text-foreground/35" />
                  <Link href={component.href} className={`${link} justify-self-start font-medium`}>
                    {component.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-14">
            <h2 className={heading}>Everything in the lab</h2>
            <div className="mt-5 grid gap-x-8 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
              {getCraftsByConcept().map((group) => (
                <div key={group.slug}>
                  <h3 className="text-sm font-medium">
                    <Link href={`/craft/${group.slug}`} className="hover:text-(--craft-accent) focus-visible:outline-2 focus-visible:outline-offset-4">
                      {group.title}
                    </Link>
                  </h3>
                  <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-foreground/65">
                    {group.crafts.map((craft) => (
                      <li key={craft.slug}>
                        <Link href={craft.href} className={link}>
                          {craft.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
