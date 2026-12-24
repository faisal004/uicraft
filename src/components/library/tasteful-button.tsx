"use client";

import type { ComponentProps, MouseEvent } from "react";

import { cn } from "@/lib/utils";

const variants = {
  dark: "text-white [--shade:60%] [--shine:18%] [--tone:#27272a]",
  light: "text-zinc-900 [--shade:7%] [--shine:90%] [--tone:#f4f4f5]",
  danger: "text-white [--shade:24%] [--shine:28%] [--tone:#d3272d]",
};

const sizes = {
  sm: "h-8 gap-1.5 rounded-md px-3 text-xs [&_svg]:size-3",
  md: "h-9 gap-2 rounded-lg px-4 text-sm [&_svg]:size-3.5",
  lg: "h-11 gap-2 rounded-xl px-5 text-base [&_svg]:size-4",
  icon: "size-9 rounded-lg text-sm [&_svg]:size-4",
};

export type TastefulButtonStyle = {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
};

export type TastefulButtonProps = ComponentProps<"button"> &
  TastefulButtonStyle & {
    loading?: boolean;
  };

export function tastefulButtonClass({ variant = "dark", size = "md" }: TastefulButtonStyle = {}) {
  return cn(
    "relative inline-flex shrink-0 cursor-pointer items-center justify-center border font-medium whitespace-nowrap no-underline outline-none select-none [&_svg]:shrink-0",
    "border-[color-mix(in_oklab,var(--tone),black_18%)] bg-(--tone) bg-linear-to-b from-[color-mix(in_oklab,var(--tone),white_12%)] via-(--tone) to-[color-mix(in_oklab,var(--tone),black_var(--shade))]",
    "shadow-[0_1px_1px_rgb(0_0_0/0.08),0_2px_6px_rgb(0_0_0/0.16),inset_0_1px_0_rgb(255_255_255/var(--shine))] active:shadow-[0_1px_1px_rgb(0_0_0/0.1),0_1px_2px_rgb(0_0_0/0.12),inset_0_1px_0_rgb(255_255_255/var(--shine))]",
    "transition-[filter,translate,scale,box-shadow] duration-150 ease-out hover:brightness-105 active:translate-y-px active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:translate-y-0 motion-reduce:active:scale-100",
    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "disabled:pointer-events-none disabled:opacity-50 aria-busy:pointer-events-none",
    variants[variant],
    sizes[size],
  );
}

export function TastefulButton({
  variant,
  size,
  loading = false,
  type = "button",
  className,
  children,
  onClick,
  ...props
}: TastefulButtonProps) {
  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (loading) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    onClick?.(event);
  }

  return (
    <button
      {...props}
      type={type}
      aria-busy={loading || undefined}
      aria-disabled={loading || props["aria-disabled"]}
      onClick={handleClick}
      className={cn(tastefulButtonClass({ variant, size }), className)}
    >
      <span
        className={cn(
          "inline-flex items-center justify-center gap-[inherit] transition-opacity duration-150",
          loading && "opacity-0",
        )}
      >
        {children}
      </span>
      {loading ? (
        <span aria-hidden="true" className="absolute inset-0 grid place-items-center">
          <span className="size-[1.1em] animate-spin rounded-full border-2 border-current/30 border-t-current motion-reduce:animate-[spin_3s_linear_infinite]" />
        </span>
      ) : null}
    </button>
  );
}
