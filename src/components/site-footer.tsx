import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { ClawDot } from "@/components/landing/claw-dot";
import { SiteLogo } from "@/components/site-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { concepts } from "@/lib/concepts";
import { getComponents, type ComponentEntry } from "@/lib/library";
import { author, links, siteConfig } from "@/lib/site";

const footerLink = "text-sm text-foreground/70 hover:text-(--craft-accent) focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--craft-accent)";

const RECENT_COUNT = 9;

export function SiteFooter({ components = getComponents() }: { components?: ComponentEntry[] }) {
  const recent = [...components]
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "") || a.title.localeCompare(b.title))
    .slice(0, RECENT_COUNT);

  return (
    <footer role="contentinfo" data-track-area="footer" data-og-hide className="relative z-20 mt-auto overflow-clip border-t border-foreground/10 bg-(--craft-sidebar) text-foreground">
      <div className="mx-auto max-w-[100rem] px-5 sm:px-8 lg:px-10">
        <div className="space-y-5 py-10 sm:py-14">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SiteLogo />
            <div className="flex items-center gap-4">
              <a href="/feed.xml" className={footerLink}>RSS feed</a>
              <ThemeToggle className="size-9 rounded-full border border-foreground/10 text-foreground/75 hover:bg-foreground/5 hover:text-foreground" />
            </div>
          </div>
          <p className="max-w-xl text-pretty text-sm leading-6 text-foreground/70">{siteConfig.description}</p>
          <p className="text-sm text-foreground/70">
            Made by <a href={links.contact} className={`${footerLink} underline decoration-current/30 underline-offset-4`}>{author.name}</a>
          </p>
        </div>

        <div className="grid grid-cols-2 gap-x-5 gap-y-8 border-t border-foreground/10 pt-10 pb-5 sm:grid-cols-4 sm:gap-x-8 sm:pt-14 sm:pb-6">
          <nav aria-label="Component directory" className="col-span-2 min-w-0">
            <h2 className="font-heading text-base">
              <Link href="/components" className="inline-flex items-center gap-2 hover:text-(--craft-accent) focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--craft-accent)">
                New components
                <ArrowUpRight className="size-3.5 text-(--craft-accent)" aria-hidden="true" />
              </Link>
            </h2>
            <ul className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 sm:gap-x-8">
              {recent.map((component) => (
                <li key={component.slug}>
                  <Link href={component.href} prefetch={false} className={footerLink}>{component.title}</Link>
                </li>
              ))}
              <li>
                <Link href="/components" prefetch={false} className={`${footerLink} font-medium underline decoration-current/30 underline-offset-4`}>
                  View all {components.length}
                </Link>
              </li>
            </ul>
          </nav>

          <nav aria-label="Lab">
            <h2 className="font-heading text-base">
              <Link href="/craft" className="inline-flex items-center gap-2 hover:text-(--craft-accent) focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--craft-accent)">
                Lab
                <ArrowUpRight className="size-3.5 text-(--craft-accent)" aria-hidden="true" />
              </Link>
            </h2>
            <ul className="mt-4 space-y-3">
              {concepts.map((concept) => (
                <li key={concept.slug}>
                  <Link href={`/craft/${concept.slug}`} prefetch={false} className={footerLink}>{concept.title}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Contact and elsewhere">
            <h2 className="font-heading text-base">Contact</h2>
            <ul className="mt-4 space-y-3">
              <li><a href={links.contact} className={footerLink}>Personal site</a></li>
              <li><a href={links.twitter} className={footerLink}>Find me on X</a></li>
              <li><a href={links.bookCall} className={footerLink}>Book a call</a></li>
              <li><a href={links.repo} className={footerLink}>GitHub</a></li>
              <li><a href={links.studio} className={footerLink}>ReelKit</a></li>
              <li><a href={links.gradients} target="_blank" rel="noreferrer" className={footerLink}>Gradient studio</a></li>
              <li><a href={links.typeLab} target="_blank" rel="noreferrer" className={footerLink}>Type Lab</a></li>
            </ul>
          </nav>
        </div>

        <ClawDot wide />
      </div>
    </footer>
  );
}
