import type { Metadata } from "next";

import { GlyphField } from "./glyph-field";

export const metadata: Metadata = {
  title: "Glyph Field Demo",
  description: "A grid of glyphs where a moving field decides what each cell shows.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <main className="min-h-screen bg-black">
      <GlyphField />
    </main>
  );
}
