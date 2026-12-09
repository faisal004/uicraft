import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Living Scene CTA",
  robots: { index: false, follow: false },
};

export default function LivingSceneLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return <div className="min-h-dvh bg-[#07080d] text-[#ece7de] [color-scheme:dark]">{children}</div>;
}
