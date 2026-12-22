import type { CSSProperties, ReactNode } from "react";

import { ExperimentsSidebar } from "@/components/experiments-sidebar";
import { Mascot } from "@/components/mascot";
import { ThemeToggle } from "@/components/theme-toggle";
import { CraftSidebarProvider } from "@/components/craft-sidebar-provider";
import { SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";
import { getCraftsByConcept } from "@/lib/content";
import { getComponentsByCategory } from "@/lib/library";

export default function CraftLayout({ children }: { children: ReactNode }) {
  const groups = getCraftsByConcept();

  return (
    <CraftSidebarProvider
      className="min-h-dvh bg-(--craft-sidebar)"
      style={{ "--sidebar-width": "15rem" } as CSSProperties}
    >
      <ExperimentsSidebar groups={groups} componentGroups={getComponentsByCategory()} />
      <SidebarInset className="bg-(--craft-page) text-foreground">
        <header className="flex h-12 shrink-0 items-center gap-3 border-b border-foreground/10 px-4 md:hidden">
          <SidebarTrigger aria-label="Open navigation" />
          <span className="font-heading inline-flex items-center gap-2 text-sm">
            <Mascot className="shrink-0" />
            UICraft
          </span>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </header>
        {children}
      </SidebarInset>
    </CraftSidebarProvider>
  );
}
