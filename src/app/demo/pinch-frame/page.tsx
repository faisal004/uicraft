import type { Metadata } from "next";

import { PinchFrame } from "./pinch-frame";

export const metadata: Metadata = {
  title: "Pinch Frame Demo",
  description: "Draw a filter over your webcam feed with a two-handed pinch.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <PinchFrame />;
}
