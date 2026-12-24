"use client";

import { Tabs } from "@base-ui/react/tabs";

import { cn } from "@/lib/utils";

export const pillTrack =
  "rounded-full bg-zinc-100 p-1 shadow-[inset_0_1px_2px_rgb(0_0_0/0.06)] dark:bg-zinc-900 dark:shadow-[inset_0_1px_2px_rgb(0_0_0/0.5)]";

export const pillThumb =
  "rounded-full bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.06),0_1px_2px_rgb(0_0_0/0.1),0_2px_6px_-2px_rgb(0_0_0/0.08)] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none dark:bg-zinc-700 dark:shadow-[0_0_0_1px_rgb(255_255_255/0.08),inset_0_1px_0_rgb(255_255_255/0.08),0_2px_6px_-1px_rgb(0_0_0/0.5)]";

/** The lab's Tasteful tabs, for use inside any Base UI `Tabs.Root`. */
export function TastefulTabsList({ className, children, ...props }: Tabs.List.Props) {
  return (
    <Tabs.List className={cn("relative z-0 flex w-fit items-center", pillTrack, className)} {...props}>
      {children}
      <Tabs.Indicator
        className={cn(
          "absolute top-(--active-tab-top) left-0 -z-10 h-(--active-tab-height) w-(--active-tab-width) translate-x-(--active-tab-left) transition-[translate,width]",
          pillThumb,
        )}
      />
    </Tabs.List>
  );
}

export function TastefulTab({ className, ...props }: Tabs.Tab.Props) {
  return (
    <Tabs.Tab
      className={cn(
        "flex h-8 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium whitespace-nowrap text-zinc-500 outline-none select-none transition-[color,scale] duration-200 ease-out hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-(--craft-accent) active:scale-[0.97] data-[active]:text-zinc-950 motion-reduce:active:scale-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:data-[active]:text-white [&_svg]:size-3.5",
        className,
      )}
      {...props}
    />
  );
}
