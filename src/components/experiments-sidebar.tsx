"use client";

import { Fragment, useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  Box,
  Braces,
  CalendarDays,
  ChevronDown,
  CreditCard,
  GalleryHorizontalEnd,
  Grid2x2,
  MousePointerClick,
  PanelBottom,
  PanelsTopLeft,
  PenTool,
  SlidersHorizontal,
  Sparkles,
  TextCursorInput,
  Type,
  type LucideIcon,
} from "lucide-react";

import { DotField } from "@/components/dot-field";
import { Mascot } from "@/components/mascot";
import { SpinStar } from "@/components/spin-star";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import type { ConceptGroup } from "@/lib/content";
import { ThemeToggle } from "@/components/theme-toggle";
import type { ComponentGroup } from "@/lib/library";
import { links } from "@/lib/site";
import { cn } from "@/lib/utils";

const categoryIcons: Record<string, LucideIcon> = {
  text: Type,
  buttons: MousePointerClick,
  inputs: TextCursorInput,
  cards: CreditCard,
  navigation: PanelsTopLeft,
  galleries: GalleryHorizontalEnd,
  backgrounds: Sparkles,
  sections: PanelBottom,
  "design-engineering": SlidersHorizontal,
  css: Braces,
  svg: PenTool,
  canvas: Grid2x2,
  webgl: Box,
};

const sectionLabel =
  "mb-0.5 h-6 px-2 text-[11px] font-medium text-foreground/45 [a]:hover:text-(--craft-accent)";

/** One category: an icon row that opens onto its links. The category you are in starts open. */
function SidebarCategory({
  title,
  icon: Icon,
  isActive,
  defaultOpen = false,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  isActive: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const [toggled, setToggled] = useState<boolean | null>(null);
  const isOpen = toggled ?? (defaultOpen || isActive);

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => setToggled(!isOpen)}
        className={cn(
          "h-8 gap-2.5 rounded-none px-2 text-[13px] text-foreground/70 hover:bg-foreground/5 hover:text-foreground",
          isActive && "font-medium text-foreground",
        )}
      >
        {Icon ? <Icon className="size-3.5 opacity-70" aria-hidden="true" /> : null}
        <span>{title}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "ml-auto size-3.5 opacity-50 transition-transform duration-200 ease-out motion-reduce:transition-none",
            isOpen && "rotate-180",
          )}
        />
      </SidebarMenuButton>
      <div
        id={id}
        inert={!isOpen}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
          isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="overflow-hidden">
          <div className="mb-1.5 ml-[15px] border-l border-foreground/10 pl-2">{children}</div>
        </div>
      </div>
    </SidebarMenuItem>
  );
}

function SidebarLink({
  href,
  isActive,
  onClick,
  className,
  children,
}: {
  href: string;
  isActive: boolean;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "flex h-7 items-center truncate px-2 text-[13px] text-foreground/55 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--craft-accent)",
        className,
        isActive && "bg-(--craft-accent-soft) font-medium text-(--craft-accent) hover:text-(--craft-accent)",
      )}
    >
      {children}
    </Link>
  );
}

export function ExperimentsSidebar({
  groups,
  componentGroups,
}: {
  groups: ConceptGroup[];
  componentGroups: ComponentGroup[];
}) {
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();
  const closeMobileSidebar = () => {
    if (isMobile) setOpenMobile(false);
  };
  const footerAction =
    "flex min-h-16 flex-col items-center justify-center gap-2 border border-foreground/10 bg-(--craft-surface) px-1 text-center text-[11px] font-medium text-foreground/65 transition-colors hover:border-(--craft-accent) hover:text-(--craft-accent) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--craft-accent)";

  return (
    <Sidebar collapsible="offcanvas" className="border-foreground/10 bg-(--craft-sidebar)">
      <SidebarHeader className="h-12 justify-center border-b border-foreground/10 px-3">
        <Link
          href="/"
          onClick={closeMobileSidebar}
          className="group flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--craft-accent)"
        >
          <Mascot className="shrink-0" />
          <span className="font-heading text-sm">UICraft</span>
        </Link>
      </SidebarHeader>

      <SidebarContent className="px-2 py-3">
        <SidebarGroup className="p-0">
          <SidebarGroupLabel className="mb-0.5 h-6 px-2 text-[11px] font-medium text-foreground/45">
            Start here
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/craft" />}
                  onClick={closeMobileSidebar}
                  isActive={pathname === "/craft"}
                  className="h-8 rounded-none px-2 text-[13px] hover:bg-(--craft-accent-soft) data-active:bg-(--craft-accent-soft) data-active:font-medium data-active:text-(--craft-accent)"
                >
                  <span>Introduction</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup className="mt-5 p-0">
          <SidebarGroupLabel
            render={<Link href="/components" />}
            onClick={closeMobileSidebar}
            aria-current={pathname === "/components" ? "page" : undefined}
            className={cn(sectionLabel, pathname === "/components" && "text-(--craft-accent)")}
          >
            Components
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {componentGroups.map((group) => (
                <SidebarCategory
                  key={group.slug}
                  title={group.title}
                  icon={categoryIcons[group.slug]}
                  isActive={group.components.some((component) => component.href === pathname)}
                  defaultOpen
                >
                  {group.components.map((component) => (
                    <SidebarLink
                      key={component.slug}
                      href={component.href}
                      isActive={pathname === component.href}
                      onClick={closeMobileSidebar}
                    >
                      {component.title}
                    </SidebarLink>
                  ))}
                </SidebarCategory>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup className="mt-5 p-0">
          <SidebarGroupLabel className={sectionLabel}>Lab</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {groups.map((group) => {
                const conceptHref = `/craft/${group.slug}`;

                return (
                  <SidebarCategory
                    key={group.slug}
                    title={group.title}
                    icon={categoryIcons[group.slug]}
                    isActive={pathname === conceptHref || pathname.startsWith(`${conceptHref}/`)}
                  >
                    <SidebarLink
                      href={conceptHref}
                      isActive={pathname === conceptHref}
                      onClick={closeMobileSidebar}
                    >
                      All {group.title}
                    </SidebarLink>
                    {group.crafts.map((craft) => {
                      const isActive = pathname === craft.href;
                      const isHowItWorks = pathname === craft.howItWorksHref;

                      return (
                        <Fragment key={craft.slug}>
                          <SidebarLink
                            href={craft.href}
                            isActive={isActive}
                            onClick={closeMobileSidebar}
                            className={isHowItWorks ? "font-medium text-foreground" : undefined}
                          >
                            {craft.title}
                          </SidebarLink>
                          {craft.howItWorksHref && (isActive || isHowItWorks) ? (
                            <SidebarLink
                              href={craft.howItWorksHref}
                              isActive={isHowItWorks}
                              onClick={closeMobileSidebar}
                              className="pl-6 text-[12px]"
                            >
                              How it works
                            </SidebarLink>
                          ) : null}
                        </Fragment>
                      );
                    })}
                  </SidebarCategory>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      {/* The footer sits outside the scrolling list, so ReelKit stays in view at any scroll position. */}
      <SidebarFooter className="gap-2 border-t border-foreground/10 p-2">
        <a
          href={links.studio}
          target="_blank"
          rel="noreferrer"
          onClick={closeMobileSidebar}
          className="group/studio relative isolate flex h-9 items-center gap-2 overflow-hidden rounded-full border border-[#1f2f9e] bg-[#2f4fd6] pr-3.5 pl-4 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.28),inset_0_-1px_0_rgb(0_0_40/0.2),0_1px_2px_rgb(20_30_120/0.3),0_4px_12px_-2px_rgb(47_79_214/0.4)] [text-shadow:0_1px_1px_rgb(0_0_40/0.35)] transition-[filter,transform] duration-150 ease-out hover:brightness-110 active:translate-y-px active:scale-[0.98] motion-reduce:active:transform-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2f4fd6]"
        >
          <DotField className="-z-10" cell={6} />
          {/* A soft sheen over the dots: lighter at the top, as if lit from above. */}
          <span aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-b from-white/14 via-white/0 to-black/10" />
          <span className="text-[13px] font-medium">ReelKit</span>
          <span className="truncate text-[12px] text-white/75">video templates</span>
          <ArrowUpRight
            className="ml-auto size-3.5 shrink-0 text-white/90 drop-shadow-[0_1px_1px_rgb(0_0_40/0.35)] transition-transform duration-200 ease-out group-hover/studio:translate-x-0.5 group-hover/studio:-translate-y-0.5 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </a>
        <div className="grid grid-cols-3 gap-2">
          <ThemeToggle className={footerAction} label="Theme" />
          <a
            href={links.repo}
            target="_blank"
            rel="noreferrer"
            aria-label="Star UICraft on GitHub"
            className={cn("star-trigger", footerAction)}
          >
            <SpinStar size={16} />
            <span>Star</span>
          </a>
          <a
            href={links.bookCall}
            target="_blank"
            rel="noreferrer"
            onClick={closeMobileSidebar}
            aria-label="Book a call"
            title="Book a call"
            className={footerAction}
          >
            <CalendarDays className="size-4" aria-hidden="true" />
            <span>Call</span>
          </a>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
