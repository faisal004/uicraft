import type { CSSProperties, ReactNode } from "react";

import { ExperimentsSidebar } from "@/components/experiments-sidebar";
import { headerBarClassName, SiteLogo } from "@/components/site-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { getCraftsByConcept } from "@/lib/content";
import { getComponentsByCategory } from "@/lib/library";

export default function CraftLayout({ children }: { children: ReactNode }) {
  const groups = getCraftsByConcept();

  return (
    <SidebarProvider
      className="min-h-dvh bg-(--craft-sidebar)"
      style={{ "--sidebar-width": "15rem" } as CSSProperties}
    >
      <ExperimentsSidebar groups={groups} componentGroups={getComponentsByCategory()} />
      <SidebarInset className="bg-(--craft-page) text-foreground">
        <header className={`${headerBarClassName} flex shrink-0 items-center justify-between md:hidden`}>
          <SiteLogo />
          <div className="-mr-2 flex items-center">
            <ThemeToggle className="size-9 text-foreground/70 hover:bg-foreground/10 hover:text-foreground" />
            <SidebarTrigger aria-label="Open navigation" className="size-9 text-foreground/70" />
          </div>
        </header>
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
