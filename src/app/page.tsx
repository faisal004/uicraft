import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { CraftCanvas } from "@/components/craft-canvas";
import { JsonLd } from "@/components/json-ld";
import { Navbar } from "@/components/landing/navbar";
import { getConcept } from "@/lib/concepts";
import { getCraftContent } from "@/lib/content";
import { author, siteConfig, siteUrl } from "@/lib/site";

const hiddenOnCanvas = new Set(["image-bitmap", "view-transition"]);

const buttonClassName =
  "font-heading group inline-flex items-center gap-2 border px-4 py-3 text-base transition-opacity duration-150 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4";
const arrowClassName =
  "size-4 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transition-none";

export default function Home() {
  const crafts = getCraftContent()
    .filter((craft) => !hiddenOnCanvas.has(craft.slug))
    .map((craft) => ({
      slug: craft.slug,
      title: craft.title,
      href: craft.href,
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
          <section className="mx-auto grid max-w-[100rem] lg:h-[calc(100dvh-3.5625rem)] lg:min-h-120 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="self-center px-5 py-12 sm:px-8 lg:px-10">
              <h1 className="hero-title font-heading text-balance max-sm:text-[min(2.5rem,9vw)]! max-sm:leading-none lg:text-[min(3.4rem,3.3vw)]!">
                <span className="block">Saw something cool.</span>{" "}
                <span className="block">Had to know how it worked.</span>
              </h1>
              <p className="mt-6 max-w-[46ch] text-pretty text-[15px] leading-7 text-foreground/65">
                This is my playground. When something on X or Pinterest catches my eye, I rebuild it in
                the lab to see how it works. The ones worth using again become components you can copy.
              </p>
              <div className="mt-8 flex flex-wrap gap-2">
                <Link
                  href="/craft"
                  className={`${buttonClassName} border-foreground bg-foreground text-background`}
                >
                  Start here
                  <ArrowUpRight className={arrowClassName} aria-hidden="true" />
                </Link>
                <Link href="/components" className={`${buttonClassName} border-foreground/20`}>
                  Browse components
                  <ArrowUpRight className={`${arrowClassName} text-(--craft-accent)`} aria-hidden="true" />
                </Link>
              </div>
            </div>

            <CraftCanvas crafts={crafts} className="h-[75dvh] lg:h-full" />
          </section>
        </main>
      </div>
    </>
  );
}
