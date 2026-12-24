"use client";

import { Tabs } from "@base-ui/react/tabs";
import { useState } from "react";

import { pillTrack, TastefulTab, TastefulTabsList } from "@/components/tasteful-tabs";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

import { flatStyles, type IconStyle, isFlat, solidStyles } from "./styles";

const groups = [
  { value: "solid", label: "3D", styles: solidStyles },
  { value: "flat", label: "Flat", styles: flatStyles },
] as const;

type Group = (typeof groups)[number]["value"];

const allStyles = groups.flatMap(({ styles }) => [...styles]);

export function StylePicker({ value, onChange }: { value: IconStyle; onChange: (style: IconStyle) => void }) {
  const [last, setLast] = useState<Record<Group, IconStyle>>({ solid: "puffy", flat: "sticker" });
  const group = groups[isFlat(value) ? 1 : 0];

  const pick = (style: IconStyle) => {
    setLast((previous) => ({ ...previous, [isFlat(style) ? "flat" : "solid"]: style }));
    onChange(style);
  };

  return (
    <div className="@container">
      <div className={cn("hidden w-fit items-center gap-1.5 @min-[58rem]:flex", pillTrack)}>
        <Tabs.Root value={group.value} onValueChange={(next: Group) => pick(last[next])}>
          <TastefulTabsList activateOnFocus aria-label="Kind of style" className="bg-black/5 p-0 shadow-none dark:bg-white/8 dark:shadow-none">
            {groups.map(({ value: kind, label }) => (
              <TastefulTab key={kind} value={kind}>
                {label}
              </TastefulTab>
            ))}
          </TastefulTabsList>
        </Tabs.Root>
        <span aria-hidden className="h-4 w-px bg-foreground/15" />
        <Tabs.Root key={group.value} value={value} onValueChange={(next: IconStyle) => pick(next)}>
          <TastefulTabsList activateOnFocus aria-label={`${group.label} styles`} className="bg-transparent p-0 shadow-none dark:bg-transparent dark:shadow-none">
            {group.styles.map(({ value: style, label }) => (
              <TastefulTab key={style} value={style} className="px-3">
                {label}
              </TastefulTab>
            ))}
          </TastefulTabsList>
        </Tabs.Root>
      </div>

      <div className="@min-[58rem]:hidden">
        <Select items={allStyles} value={value} onValueChange={(next) => next && pick(next as IconStyle)}>
          <SelectTrigger aria-label="Icon style" className="h-11! w-full rounded-full px-4 text-base sm:w-56 sm:text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {groups.map(({ value: kind, label, styles }) => (
              <SelectGroup key={kind}>
                <SelectLabel>{label}</SelectLabel>
                {styles.map(({ value: style, label: name }) => (
                  <SelectItem key={style} value={style} className="py-2.5 sm:py-1.5">
                    {name}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
