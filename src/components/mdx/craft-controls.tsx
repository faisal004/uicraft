import type { ComponentProps, ReactNode } from "react";

import { TweakRange } from "@/components/tweaks";

export function CraftFrame({
  label,
  meta,
  leading,
  children,
}: {
  label: string;
  meta?: string;
  leading?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="not-prose my-6 overflow-hidden border border-(--demo-border) bg-(--demo-bg) text-(--demo-ink)">
      <div data-craft-frame-bar className="flex items-center justify-between border-b border-(--demo-border) bg-(--demo-bar) px-4 py-2.5">
        <span className="flex items-center gap-2.5">
          {leading}
          <span className="font-heading text-xs text-(--demo-ink)">{label}</span>
        </span>
        {meta ? <span className="font-mono text-[10px] text-(--demo-subtle)">{meta}</span> : null}
      </div>
      {children}
    </div>
  );
}

export function RangeControl(props: ComponentProps<typeof TweakRange>) {
  return (
    <div className="border border-(--demo-border) bg-(--demo-bg) px-3.5 pt-3.5 pb-2">
      <TweakRange {...props} />
    </div>
  );
}
