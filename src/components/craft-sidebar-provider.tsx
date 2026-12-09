"use client";

import { usePathname } from "next/navigation";
import { type ComponentProps, useState } from "react";

import { SidebarProvider } from "@/components/ui/sidebar";

export function CraftSidebarProvider(props: ComponentProps<typeof SidebarProvider>) {
  const pathname = usePathname();
  const isIndex = pathname === "/craft";
  const [state, setState] = useState({ pathname, open: !isIndex });

  if (state.pathname !== pathname) {
    setState({ pathname, open: !isIndex });
  }

  return (
    <SidebarProvider
      {...props}
      open={state.pathname === pathname ? state.open : !isIndex}
      onOpenChange={(open) => setState({ pathname, open })}
    />
  );
}
