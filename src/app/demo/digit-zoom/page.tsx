import type { Metadata } from "next";

import { DigitZoomPlayground } from "./digit-zoom-playground";

export const metadata: Metadata = {
  title: "Digit Zoom Demo",
  description: "Rings of seven-segment digits zooming forever while a spiral turns through them.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <main className="min-h-screen bg-black">
      <DigitZoomPlayground />
    </main>
  );
}
