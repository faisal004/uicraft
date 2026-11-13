import type { Metadata } from "next";

import { MultiWindowParticlesDemo } from "@/components/mdx/multi-window-particles";

export const metadata: Metadata = {
  title: "Multi-Window Particles Demo",
  description: "Open two browser windows and watch particles stream between them as if they shared one canvas.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <MultiWindowParticlesDemo />;
}
