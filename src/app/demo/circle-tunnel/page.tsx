import type { Metadata } from "next";

import { CircleTunnel } from "./circle-tunnel";

export const metadata: Metadata = {
  title: "Circle Tunnel Demo",
  description: "Rings of touching circles zooming forever, coloured by a field sampled per cell.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <main className="min-h-screen bg-black">
      <CircleTunnel />
    </main>
  );
}
