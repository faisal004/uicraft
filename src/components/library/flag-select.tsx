"use client";

import type { CSSProperties } from "react";
import { Select } from "@base-ui/react/select";
import { Check, ChevronsUpDown } from "lucide-react";

import { cn } from "@/lib/utils";

export type FlagOption = {
  value: string;
  label: string;
  flag: string;
  hint?: string;
};

export type FlagSelectProps = {
  options: FlagOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  label?: string;
  placeholder?: string;
  name?: string;
  disabled?: boolean;
  columns?: number;
  wave?: number;
  speed?: number;
  className?: string;
};

const FLAG_WIDTH = 24;

const css = `
.flag-select__strip {
  background-size: calc(var(--flag-columns) * 100%) 100%;
}
.flag-select__item[data-highlighted] .flag-select__strip,
.flag-select__trigger:hover .flag-select__strip,
.flag-select__trigger:focus-visible .flag-select__strip,
.flag-select__trigger[data-popup-open] .flag-select__strip {
  animation: flag-select-wave var(--flag-speed) ease-in-out infinite alternate backwards;
}
@keyframes flag-select-wave {
  from { transform: translateY(var(--flag-billow)); }
  to { transform: translateY(calc(var(--flag-billow) * -1)); }
}
@media (prefers-reduced-motion: reduce) {
  .flag-select__strip { animation: none !important; }
}
`;

function Flag({
  src,
  columns,
  wave,
  speed,
}: {
  src: string;
  columns: number;
  wave: number;
  speed: number;
}) {
  const count = Math.min(FLAG_WIDTH, Math.max(2, Math.round(columns)));
  const width = Math.round(FLAG_WIDTH / count) * count;
  const stagger = (speed * 2) / count;

  return (
    <span
      aria-hidden="true"
      className="inline-flex h-4 shrink-0"
      style={
        {
          width,
          "--flag-columns": count,
          "--flag-speed": `${speed}ms`,
        } as CSSProperties
      }
    >
      {Array.from({ length: count }, (_, index) => (
        <span
          key={index}
          className="flag-select__strip h-full flex-1"
          style={
            {
              backgroundImage: `url("${src}")`,
              backgroundPosition: `${(index / (count - 1)) * 100}% 0`,
              animationDelay: `${(index - count) * stagger}ms`,
              "--flag-billow": `${(index / (count - 1)) * wave}px`,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

export function FlagSelect({
  options,
  value,
  defaultValue,
  onValueChange,
  label = "Choose an option",
  placeholder = "Select",
  name,
  disabled,
  columns = 12,
  wave = 1.5,
  speed = 450,
  className,
}: FlagSelectProps) {
  const flagProps = { columns, wave, speed };

  return (
    <Select.Root
      items={options}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        if (next !== null) onValueChange?.(next);
      }}
      name={name}
      disabled={disabled}
    >
      <style href="flag-select" precedence="default">
        {css}
      </style>
      <Select.Trigger
        aria-label={label}
        className={cn(
          "flag-select__trigger flex h-10 w-60 items-center gap-2.5 rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none transition-colors hover:bg-accent focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
          className,
        )}
      >
        <Select.Value className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
          {(selected: string | null) => {
            const option = options.find((item) => item.value === selected);
            if (!option) {
              return <span className="text-muted-foreground">{placeholder}</span>;
            }
            return (
              <>
                <Flag src={option.flag} {...flagProps} />
                <span className="truncate">{option.label}</span>
                {option.hint ? (
                  <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                    {option.hint}
                  </span>
                ) : null}
              </>
            );
          }}
        </Select.Value>
        <Select.Icon>
          <ChevronsUpDown className="size-3.5 text-muted-foreground" />
        </Select.Icon>
      </Select.Trigger>

      <Select.Portal>
        <Select.Positioner
          sideOffset={6}
          alignItemWithTrigger={false}
          className="z-50 outline-none"
        >
          <Select.Popup className="max-h-(--available-height) w-(--anchor-width) origin-(--transform-origin) overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg outline-none transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-97 data-ending-style:opacity-0 data-starting-style:scale-97 data-starting-style:opacity-0 motion-reduce:transition-none">
            <Select.List>
              {options.map((option) => (
                <Select.Item
                  key={option.value}
                  value={option.value}
                  className="flag-select__item flex h-9 cursor-default items-center gap-2.5 rounded-md px-2 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                >
                  <Flag src={option.flag} {...flagProps} />
                  <Select.ItemText className="truncate">{option.label}</Select.ItemText>
                  <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                    {option.hint}
                  </span>
                  <span className="grid size-4 shrink-0 place-items-center">
                    <Select.ItemIndicator>
                      <Check className="size-3.5" />
                    </Select.ItemIndicator>
                  </span>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
