"use client";

import { useEffect, useRef, useState, type ComponentProps, type CSSProperties } from "react";

import { cn } from "@/lib/utils";

export type FooterColumn = {
  title: string;
  links: { label: string; href: string }[];
};

export type BurrowFooterProps = ComponentProps<"footer"> & {
  columns: FooterColumn[];
  tour?: boolean;
  images?: { dark: string; lit: string };
};

const IMAGES = { dark: "/assets/burrow/dark.webp", lit: "/assets/burrow/lit.webp" };
const WALLS = [0, 24.4, 49.6, 74.6, 100];
const TOUR_MS = 2200;

const glow = (x: number): CSSProperties => {
  const mask = `radial-gradient(ellipse 13% 47% at ${x}% 51%, #000 86%, transparent 100%)`;
  return { maskImage: mask, WebkitMaskImage: mask };
};

const STYLES = `
@keyframes burrow-lamp { 0%, 100% { filter: brightness(1.04); } 38% { filter: brightness(1.12); } 44% { filter: brightness(1.02); } 70% { filter: brightness(1.09); } }
@media (prefers-reduced-motion: reduce) {
  [data-burrow] * { animation: none !important; }
}`;

export function BurrowFooter({
  columns,
  tour = true,
  images = IMAGES,
  children,
  className,
  ...props
}: BurrowFooterProps) {
  const ref = useRef<HTMLElement>(null);
  const [visited, setVisited] = useState<number | null>(null);
  const [stop, setStop] = useState(-1);
  const rooms = columns.slice(0, 4);
  const room = visited ?? stop;

  useEffect(() => {
    const footer = ref.current;
    if (!footer || !tour || visited !== null) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = 0;

    const observer = new IntersectionObserver(
      ([entry]) => {
        window.clearInterval(timer);
        if (!entry?.isIntersecting) return;
        timer = window.setInterval(() => setStop((current) => (current + 1) % 4), TOUR_MS);
      },
      { threshold: 0.35 },
    );
    observer.observe(footer);

    return () => {
      observer.disconnect();
      window.clearInterval(timer);
    };
  }, [tour, visited]);

  return (
    <footer
      ref={ref}
      data-burrow
      className={cn("relative isolate w-full overflow-hidden bg-[#321b15] text-[#f7e6d0]", className)}
      {...props}
    >
      <style>{STYLES}</style>

      <div className="grid grid-cols-2 gap-x-6 gap-y-9 px-7 pt-14 pb-8 sm:grid-cols-4 sm:gap-0 sm:px-0 sm:pt-20 sm:pb-4">
        {rooms.map((column, index) => (
          <nav
            key={column.title}
            aria-label={column.title}
            onPointerEnter={() => setVisited(index)}
            onPointerLeave={() => setVisited(null)}
            onFocus={() => setVisited(index)}
            onBlur={() => setVisited(null)}
            className="sm:px-[18%]"
          >
            <p
              className={cn(
                "text-[15px] font-semibold transition-colors duration-300",
                room === index ? "text-[#ffc56b]" : "text-[#f7e6d0]",
              )}
            >
              {column.title}
            </p>
            <ul className="mt-3 space-y-1">
              {column.links.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    className="inline-block py-1 text-sm text-[#f7e6d0]/70 transition-colors hover:text-[#ffc56b] focus-visible:text-[#ffc56b] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ffc56b]"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div
        aria-hidden="true"
        className={cn(
          "relative aspect-[1536/543] w-[200%] mask-[linear-gradient(transparent,#000_12%)] transition-transform duration-700 ease-out select-none motion-reduce:transition-none sm:w-full sm:translate-x-0",
          room > 1 && "-translate-x-1/2",
        )}
      >
        <Picture src={images.dark} />
        {WALLS.slice(0, 4).map((left, index) => (
          <div
            key={left}
            onPointerEnter={() => setVisited(index)}
            onPointerLeave={() => setVisited(null)}
            className={cn(
              "absolute inset-0 transition-opacity motion-reduce:opacity-100",
              room === index
                ? "animate-[burrow-lamp_1.9s_ease-in-out_infinite] opacity-100 duration-200"
                : "opacity-0 duration-700",
            )}
            style={{ clipPath: `inset(0 ${100 - WALLS[index + 1]}% 0 ${left}%)`, ...glow((left + WALLS[index + 1]) / 2) }}
          >
            <Picture src={images.lit} />
          </div>
        ))}
      </div>

      {children ? <div className="px-7 pt-2 pb-7 text-center text-sm text-[#f7e6d0]/65">{children}</div> : null}
    </footer>
  );
}

function Picture({ src }: { src: string }) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img src={src} alt="" loading="lazy" draggable={false} className="absolute inset-0 size-full max-w-none" />
  );
}
