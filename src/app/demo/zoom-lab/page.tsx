import type { Metadata } from "next";

import { ZoomLab } from "./zoom-lab";

export const metadata: Metadata = {
  title: "Zoom Lab",
  description: "Four small experiments that explain how an infinite zoom loops.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <main className="min-h-screen bg-[#08090d]">
      <ZoomLab />
    </main>
  );
}
