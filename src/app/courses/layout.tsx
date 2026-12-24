import type { ReactNode } from "react";

import { SiteFooter } from "@/components/site-footer";

export default function CoursesLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <SiteFooter />
    </>
  );
}
