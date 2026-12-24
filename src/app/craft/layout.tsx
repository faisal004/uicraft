import type { CSSProperties, ReactNode } from "react";

import { ChristmasLights } from "@/components/christmas-lights";
import { ExperimentsSidebar } from "@/components/experiments-sidebar";
import { SiteFooter } from "@/components/site-footer";
import { headerBarClassName, SiteLogo } from "@/components/site-logo";
import { SiteSearch, type SearchEntry } from "@/components/site-search";
import { NavStar } from "@/components/nav-star";
import { ThemeToggle } from "@/components/theme-toggle";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { getCraftsByConcept } from "@/lib/content";
import { getComponentsByCategory } from "@/lib/library";
import { links } from "@/lib/site";

export default function CraftLayout({ children }: { children: ReactNode }) {
  const groups = getCraftsByConcept();
  const componentGroups = getComponentsByCategory();
  const entries: SearchEntry[] = [
    ...componentGroups.flatMap((group) =>
      group.components.map(({ title, href, description }) => ({
        title,
        href,
        description,
        section: "Components",
        category: group.title,
      })),
    ),
    ...groups.flatMap((group) =>
      group.crafts.map(({ title, href, description }) => ({
        title,
        href,
        description,
        section: "Lab",
        category: group.title,
      })),
    ),
  ];

  return (
    <>
      <SidebarProvider
        className="min-h-dvh bg-(--craft-sidebar)"
        style={{ "--sidebar-width": "15rem" } as CSSProperties}
      >
        <ExperimentsSidebar groups={groups} componentGroups={componentGroups} />
        <SidebarInset className="bg-(--craft-page) text-foreground">
          <header
            data-track-area="header"
            data-og-hide
            className={`${headerBarClassName} sticky top-0 z-30 flex shrink-0 items-center justify-between bg-(--craft-page) md:px-4`}
          >
            <ChristmasLights />
            <div className="md:hidden">
              <SiteLogo />
            </div>
            <div className="contents max-md:-mr-2 max-md:flex max-md:items-center">
              <SiteSearch entries={entries} />
              <div className="flex items-center md:-mr-1 md:gap-1">
                <ThemeToggle className="size-9 text-foreground/70 hover:bg-foreground/10 hover:text-foreground" />
                <a
                  href={links.repo}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Star UICraft on GitHub"
                  className="star-trigger flex h-9 items-center justify-center gap-2 px-2.5 text-[13px] text-foreground/70 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--craft-accent)"
                >
                  <NavStar />
                  <span className="max-md:hidden">Star</span>
                </a>
                <SidebarTrigger aria-label="Open navigation" className="size-9 text-foreground/70 md:hidden" />
              </div>
            </div>
          </header>
          {children}
        </SidebarInset>
      </SidebarProvider>
      {/* Outside the sidebar layout, so it only comes up once both the page and the sidebar have scrolled past. */}
      <SiteFooter components={componentGroups.flatMap((group) => group.components)} />
    </>
  );
}
