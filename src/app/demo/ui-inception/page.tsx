import type { Metadata } from "next";

import { UiInception } from "./ui-inception";

export const metadata: Metadata = {
  title: "UI Inception Demo",
  description: "An app window whose content panel shows itself, zooming forever.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <main className="min-h-screen bg-black">
      <UiInception />
    </main>
  );
}
