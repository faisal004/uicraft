import { ArrowUpRight, Menu } from "lucide-react";

import { ChristmasLights } from "@/components/christmas-lights";
import { NavStar } from "@/components/nav-star";
import { headerBarClassName, SiteLogo } from "@/components/site-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { author, links } from "@/lib/site";

const items = [
  { label: "Made by Faisal Husain", href: author.url },
  { label: "Book a call", href: links.bookCall },
];
const menuItems = [
  ...items,
  { label: "Star on GitHub", href: links.repo },
  { label: "Video templates", href: links.studio },
];

const linkClassName =
  "text-foreground/65 transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--craft-accent)";
const iconClassName =
  "size-9 rounded-full text-foreground/70 hover:bg-foreground/10 hover:text-foreground focus-visible:-outline-offset-4 focus-visible:outline-foreground/40";

export function Navbar() {
  return (
    <header data-track-area="header" className="sticky top-0 z-30 bg-(--craft-page)">
      <ChristmasLights />
      <nav aria-label="Main" className={`${headerBarClassName} flex items-center gap-2 lg:gap-6`}>
        <div className="mr-auto">
          <SiteLogo />
        </div>
        <ul className="hidden items-center gap-6 text-[13px] lg:flex">
          {items.map((item) => (
            <li key={item.href}>
              <a href={item.href} target="_blank" rel="noreferrer" className={linkClassName}>
                {item.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-1 sm:gap-5 lg:gap-6">
          <a
            href={links.repo}
            target="_blank"
            rel="noreferrer"
            aria-label="Star UICraft on GitHub"
            className={`star-trigger flex h-9 items-center gap-1.5 text-[13px] whitespace-nowrap max-sm:px-2 ${linkClassName}`}
          >
            <NavStar size={18} />
            <span className="max-sm:hidden">Star on GitHub</span>
          </a>
          <a
            href={links.studio}
            target="_blank"
            rel="noreferrer"
            className="group/studio flex h-8 items-center gap-1.5 rounded-full border border-foreground/12 pr-2.5 pl-3 text-[13px] whitespace-nowrap text-foreground/80 transition-colors duration-150 hover:border-(--craft-accent)/40 hover:bg-(--craft-accent-soft) hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--craft-accent) max-[359px]:hidden"
          >
            <span className="max-sm:hidden">Video templates</span>
            <span className="sm:hidden">Templates</span>
            <ArrowUpRight
              className="size-3.5 text-(--craft-accent) transition-transform duration-200 ease-out group-hover/studio:translate-x-0.5 group-hover/studio:-translate-y-0.5 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </a>
        </div>
        <div className="-mr-2 flex items-center">
          <ThemeToggle className={iconClassName} />
          <details className="group relative lg:hidden">
            <summary
              aria-label="Links"
              className={`${iconClassName} grid cursor-pointer list-none place-items-center focus-visible:outline-2 [&::-webkit-details-marker]:hidden`}
            >
              <Menu className="size-4" aria-hidden="true" />
            </summary>
            <ul className="absolute top-full right-0 mt-2 w-56 border border-foreground/10 bg-(--craft-surface) py-1 text-sm shadow-lg">
              {menuItems.map((item) => (
                <li key={item.href}>
                  <a href={item.href} target="_blank" rel="noreferrer" className={`${linkClassName} block px-4 py-3`}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        </div>
      </nav>
    </header>
  );
}
