import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { CraftCanvas } from "@/components/craft-canvas";
import { JsonLd } from "@/components/json-ld";
import { Navbar } from "@/components/landing/navbar";
import { Workbench } from "@/components/landing/workbench";
import { SiteFooter } from "@/components/site-footer";
import { getConcept } from "@/lib/concepts";
import { getCraftContent } from "@/lib/content";
import { getComponent, getComponents } from "@/lib/library";
import { author, siteConfig, siteUrl } from "@/lib/site";
import styles from "./hero.module.css";

// The canvas shows a short, hand-picked set. New crafts stay in the lab unless added here.
const canvasCrafts = [
  "genie-minimize",
  "liquid-glass",
  "lookbook-hover",
  "bitmap-device",
  "tear-off-ticket",
  "vault-card",
  "text-to-particles",
  "pull-cord",
  "blob-morph",
  "line-landscapes",
  "weather-bitmap",
  "timezone-sky",
];

const buttonClassName =
  "font-heading group inline-flex items-center gap-2 rounded-md border px-4 py-3 text-base focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--craft-accent)";
const arrowClassName =
  "size-4 motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5";

// The workbench opens with the pairs that change the most.
const benchOrder = [
  "card-form",
  "flag-select",
  "silhouette-carousel",
  "claw-footer",
  "fold-gallery",
  "particle-text",
  "blob-carousel",
  "blob-morph-carousel",
];

export default function Home() {
  const library = getComponents();
  const allCrafts = getCraftContent();
  const exhibits = benchOrder.flatMap((slug) => {
    const component = library.find((entry) => entry.slug === slug);
    const lab = allCrafts.find((craft) => craft.slug === getComponent(slug)?.lab);
    if (!component || !lab) return [];
    return [
      {
        lab: { slug: lab.slug, title: lab.title, href: lab.href },
        component: { slug, title: component.title, href: component.href },
      },
    ];
  });
  const crafts = canvasCrafts
    .flatMap((slug) => allCrafts.find((craft) => craft.slug === slug) ?? [])
    .map((craft) => ({
      slug: craft.slug,
      title: craft.title,
      href: craft.href,
      publishedAt: craft.publishedAt,
      concept: (craft.concept && getConcept(craft.concept)?.title) ?? "",
    }));

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: siteConfig.name,
          url: siteUrl.href,
          description: siteConfig.description,
          inLanguage: "en",
          author,
          publisher: author,
        }}
      />
      <div className="min-h-dvh bg-(--craft-page) text-foreground">
        <Navbar />
        <main>
          <section className="grid lg:h-[calc(100dvh-3.5625rem)] lg:min-h-152 lg:grid-cols-2">
            <div className="self-center px-5 py-12 sm:px-8 lg:px-10">
              <h1 className={`${styles.title} hero-title font-heading text-balance max-sm:text-[min(2.5rem,9vw)]! max-sm:leading-none lg:text-[min(4.5rem,3.6vw)]!`}>
                <span className="block">Saw something cool.</span>{" "}
                <span className="block">Had to know how it worked.</span>
              </h1>
              <p className="mt-6 max-w-[46ch] text-pretty text-[15px] leading-7 text-foreground/65">
                This is my playground. When something on X or Pinterest catches my eye, I rebuild it in
                the lab to see how it works. The ones worth using again become components you can copy.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/craft"
                  className={`${buttonClassName} ${styles.button} ${styles.primary}`}
                >
                  Start here
                  <ArrowUpRight className={arrowClassName} aria-hidden="true" />
                </Link>
                <Link href="/components" className={`${buttonClassName} ${styles.button} ${styles.secondary}`}>
                  Browse components
                  <ArrowUpRight className={`${arrowClassName} text-(--craft-accent)`} aria-hidden="true" />
                </Link>
              </div>
            </div>

            <Workbench exhibits={exhibits} className="h-184 border-t lg:h-full lg:border-t-0 lg:border-l" />
          </section>

          <section aria-labelledby="canvas-title" className="border-t border-foreground/10">
            <div className="mx-auto max-w-[100rem] px-5 pt-16 pb-10 sm:px-8 sm:pt-24 lg:px-10">
              <h2 id="canvas-title" className="font-heading text-balance text-3xl leading-tight sm:text-4xl">
                A few favourites from the lab.
              </h2>
              <p className="mt-3 max-w-[52ch] text-pretty text-[15px] leading-7 text-foreground/65">
                Drag around, and open any one that catches your eye.
              </p>
            </div>
            <CraftCanvas crafts={crafts} className="h-[80dvh] max-h-240" />
          </section>
        </main>
        <SiteFooter components={library} />
      </div>
    </>
  );
}
