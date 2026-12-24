import type { Metadata } from "next";
import Link from "next/link";

import { NotFoundDots } from "@/components/not-found-dots";
import { headerBarClassName, SiteLogo } from "@/components/site-logo";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = {
  title: "Page not found",
  description: "This page doesn't exist.",
  alternates: { canonical: null },
  robots: { index: false, follow: true },
};

const action =
  "inline-flex h-10 items-center rounded-full px-5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--craft-accent)";

export default function NotFound() {
  return (
    <div className="relative isolate flex min-h-[max(100dvh,31rem)] flex-col overflow-hidden bg-(--craft-page) text-foreground">
      <NotFoundDots />
      <header className={`${headerBarClassName} relative flex shrink-0 items-center justify-between bg-(--craft-page)`}>
        <SiteLogo />
        <ThemeToggle className="-mr-2 size-9 text-foreground/70 hover:bg-foreground/10 hover:text-foreground" />
      </header>
      <main className="relative flex flex-1 items-end justify-center px-5 pb-[max(2rem,11vh)]">
        <div className="rounded-3xl bg-(--craft-page) px-6 py-5 text-center">
          <h1 className="font-heading text-xl text-balance">There&apos;s nothing at this address</h1>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Link href="/" className={`${action} bg-foreground text-background hover:bg-foreground/85`}>
              Go home
            </Link>
            <Link href="/components" className={`${action} border border-foreground/15 hover:bg-foreground/5`}>
              See components
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
