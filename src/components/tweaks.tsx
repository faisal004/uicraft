"use client";

import { useId, type ReactNode } from "react";
import { Switch } from "@base-ui/react/switch";
import { SlidersHorizontal } from "lucide-react";

import { Slider } from "@/components/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { pillThumb, pillTrack } from "@/components/tasteful-tabs";
import { cn } from "@/lib/utils";

/** A panel of settings a visitor can change. It stands on its own, so place it next to any demo. */
export function Tweaks({ action, children }: { action?: ReactNode; children: ReactNode }) {
  return (
    <section
      aria-label="Tweak the demo"
      className="not-prose border border-foreground/10 bg-(--craft-surface) px-5 pt-3.5 pb-5"
    >
      <div className="flex min-h-7 items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-xs font-medium text-foreground/60">
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          Tweak
        </p>
        {action}
      </div>
      <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-x-10 gap-y-5">
        {children}
      </div>
    </section>
  );
}

const tweakLabel = "text-[13px] text-foreground/70";

export function TweakRange({
  label,
  value,
  min,
  max,
  step,
  unit = "",
  decimals,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  decimals?: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const text = `${decimals === undefined ? value : value.toFixed(decimals)}${unit}`;

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span id={id} className={tweakLabel}>
          {label}
        </span>
        <span aria-hidden="true" className="font-mono text-xs tabular-nums">
          {text}
        </span>
      </div>
      <Slider
        labelledBy={id}
        value={value}
        min={min}
        max={max}
        step={step}
        valueText={text}
        onChange={onChange}
        className="mt-2"
      />
    </div>
  );
}

export function TweakChoice<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: Value;
  options: readonly Value[];
  onChange: (value: Value) => void;
}) {
  const name = useId();

  return (
    <fieldset className="min-w-0">
      <legend className={tweakLabel}>{label}</legend>
      <div className={cn("relative mt-2 grid auto-cols-fr grid-flow-col", pillTrack)}>
        <span
          aria-hidden="true"
          className={cn("absolute inset-y-1 left-1 transition-[translate]", pillThumb)}
          style={{
            width: `calc((100% - 0.5rem) / ${options.length})`,
            translate: `${options.indexOf(value) * 100}%`,
          }}
        />
        {options.map((option) => (
          <label
            key={option}
            className="relative flex h-7 cursor-pointer items-center justify-center rounded-full px-2 text-xs font-medium whitespace-nowrap text-foreground/60 capitalize transition-colors duration-200 hover:text-foreground has-checked:text-foreground has-focus-visible:ring-2 has-focus-visible:ring-(--craft-accent)"
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={option === value}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The same choice as a dropdown, for more options than fit in a row. */
export function TweakSelect<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: Value;
  options: readonly Value[];
  onChange: (value: Value) => void;
}) {
  const id = useId();

  return (
    <div className="min-w-0">
      <span id={id} className={cn("block", tweakLabel)}>
        {label}
      </span>
      <Select value={value} onValueChange={(next) => next && onChange(next as Value)}>
        <SelectTrigger
          aria-labelledby={id}
          className={cn(
            pillTrack,
            "mt-2 w-full border-0 py-1 pr-3 pl-3.5 text-xs font-medium capitalize focus-visible:ring-2 focus-visible:ring-(--craft-accent) data-[size=default]:h-9 dark:hover:bg-zinc-900",
          )}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {options.map((option) => (
            <SelectItem key={option} value={option} className="py-1.5 pl-2.5 text-[13px] capitalize">
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function TweakSwitch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex w-fit cursor-pointer flex-col gap-2">
      <span className={tweakLabel}>{label}</span>
      <span className="flex h-9 items-center">
        <Switch.Root
          checked={checked}
          onCheckedChange={onChange}
          className="flex h-5.5 w-9.5 rounded-full bg-foreground/20 p-0.5 outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-(--craft-accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--craft-surface) data-checked:bg-(--craft-accent)"
        >
          <Switch.Thumb className="size-4.5 rounded-full bg-white shadow-sm transition-[translate] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] data-checked:translate-x-4 motion-reduce:transition-none" />
        </Switch.Root>
      </span>
    </label>
  );
}

export function TweakAction({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-mr-2 flex h-7 items-center rounded-full px-2.5 text-xs font-medium text-foreground/60 transition-[color,background-color,scale] duration-150 hover:bg-foreground/5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-(--craft-accent) active:scale-[0.97] motion-reduce:active:scale-100"
    >
      {children}
    </button>
  );
}
