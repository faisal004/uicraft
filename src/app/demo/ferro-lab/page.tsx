import type { Metadata } from "next";

import { FerroLab } from "@/components/lab/ferro/lab";

export const metadata: Metadata = {
  title: "Ferro Lab",
  description: "Rough sketches of liquid controls with synthesized sound, inspired by argofowl's Ferro Toggle.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <FerroLab />;
}
