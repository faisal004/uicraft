import Link from "next/link";
import { Menu } from "lucide-react";

import { Mascot } from "@/components/mascot";
import { ThemeToggle } from "@/components/theme-toggle";
import { author, links } from "@/lib/site";

const items = [
  { label: "Made by Faisal Husain", href: author.url },
  { label: "Star on GitHub", href: links.repo },
  { label: "Video templates", href: links.studio },
  { label: "Book a call", href: links.bookCall },
];

const linkClassName =
  "text-foreground/65 transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--craft-accent)";
const iconClassName =
  "size-9 text-foreground/70 hover:bg-foreground/10 hover:text-foreground";

export function Navbar() {
  return (
    <header className="sticky top-0 z-30 border-b border-foreground/10 bg-(--craft-page)">
      <nav aria-label="Main" className="flex h-14 items-center gap-6 px-5 sm:px-8 lg:px-10">
        <Link
          href="/"
          className="font-heading mr-auto flex items-center gap-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--craft-accent)"
        >
          <Mascot size={24} className="shrink-0" />
          UICraft
        </Link>
        <ul className="hidden items-center gap-6 text-[13px] md:flex">
          {items.map((item) => (
            <li key={item.href}>
              <a href={item.href} target="_blank" rel="noreferrer" className={linkClassName}>
                {item.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="-mr-2 flex items-center">
          <ThemeToggle className={iconClassName} />
          <details className="group relative md:hidden">
            <summary
              aria-label="Links"
              className={`${iconClassName} grid cursor-pointer list-none place-items-center focus-visible:outline-2 focus-visible:outline-(--craft-accent) [&::-webkit-details-marker]:hidden`}
            >
              <Menu className="size-4" aria-hidden="true" />
            </summary>
            <ul className="absolute top-full right-0 mt-2 w-56 border border-foreground/10 bg-(--craft-surface) py-1 text-sm shadow-lg">
              {items.map((item) => (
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
