import type { Metadata } from "next";

import { IconGallery } from "@/components/icons-3d/icon-gallery";
import { SiteLogo } from "@/components/site-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { recipes } from "@/components/icons-3d/recipes";
import { flatStyles, solidStyles } from "@/components/icons-3d/styles";

export const metadata: Metadata = {
  title: "3D Icons",
  description: "Lucide icons remade as 3D toys, stickers, patches and pixel art.",
  alternates: { canonical: "/icons-3d" },
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <main className="mx-auto min-h-screen max-w-6xl px-5 py-6 sm:px-8">
      <header className="flex items-center justify-between">
        <SiteLogo />
        <ThemeToggle />
      </header>
      <h1 className="mt-16 font-heading text-4xl text-balance sm:text-6xl">Lucide, remixed</h1>
      <p className="mt-4 mb-8 max-w-md text-pretty text-muted-foreground">
        {recipes.length} Lucide icons remade as toys, stickers, patches and pixels, in {solidStyles.length + flatStyles.length} styles. Hover or tap to poke one, drag to spin it, and download any of them as a PNG.
      </p>
      <IconGallery />
      <p className="mt-10 text-sm text-muted-foreground">
        Shapes from{" "}
        <a href="https://lucide.dev" className="text-foreground underline underline-offset-4">
          Lucide
        </a>
        , used under the ISC License.
      </p>
    </main>
  );
}
