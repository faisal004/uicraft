"use client";

import { useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type FooterColumn = {
  title: string;
  links: { label: string; href: string }[];
};

export type GiantFooterProps = Omit<ComponentProps<"footer">, "title"> & {
  title?: ReactNode;
  columns: FooterColumn[];
  images?: { asleep: string; awake: string };
};

const IMAGES = { asleep: "/assets/hill-giant/asleep.webp", awake: "/assets/hill-giant/awake.webp" };

const soft = (x: number, y: number, rx: number, ry: number): CSSProperties => {
  const mask = `radial-gradient(ellipse ${rx}% ${ry}% at ${x}% ${y}%, #000 55%, transparent 100%)`;
  return { maskImage: mask, WebkitMaskImage: mask };
};

const STYLES = `
@keyframes giant-breathe { 0%, 100% { transform: scale(1); } 45% { transform: scale(1.004, 1.034); } }
@keyframes giant-blink { 0%, 93%, 100% { opacity: 0; } 95%, 97% { opacity: 1; } }
@keyframes giant-mist { from { transform: translateX(-6%); } to { transform: translateX(6%); } }
@media (prefers-reduced-motion: reduce) {
  [data-giant] * { animation: none !important; }
}`;

export function GiantFooter({ title, columns, images = IMAGES, children, className, ...props }: GiantFooterProps) {
  const [awake, setAwake] = useState(false);

  return (
    <footer
      data-giant={awake ? "awake" : "asleep"}
      className={cn(
        "relative isolate w-full overflow-hidden bg-[linear-gradient(#fdd8c8,#e6c6e4_58%)] text-[#3b2140]",
        className,
      )}
      {...props}
    >
      <style>{STYLES}</style>

      <div className="relative z-10 flex flex-col justify-between gap-10 px-7 pt-14 sm:flex-row sm:px-[6%] sm:pt-16">
        {title ? (
          <p className="max-w-xs text-3xl leading-[1.05] font-bold tracking-tight text-balance lg:text-4xl">{title}</p>
        ) : null}
        <div
          onPointerEnter={() => setAwake(true)}
          onPointerLeave={() => setAwake(false)}
          onFocus={() => setAwake(true)}
          onBlur={() => setAwake(false)}
          className="grid grid-cols-2 gap-x-12 gap-y-8 sm:auto-cols-max sm:grid-flow-col sm:grid-cols-none lg:gap-x-16"
        >
          {columns.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <p className="text-[15px] font-semibold">{column.title}</p>
              <ul className="mt-3 space-y-1">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      className="inline-block py-1 text-sm text-[#3b2140]/80 underline-offset-4 transition-colors hover:text-[#3b2140] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3b2140]"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>

      <div
        aria-hidden="true"
        onPointerEnter={() => setAwake(true)}
        onPointerLeave={() => setAwake(false)}
        className="relative -mt-4 ml-[-100%] aspect-[1536/676] w-[200%] mask-[linear-gradient(transparent,#000_16%)] select-none sm:-mt-10 sm:ml-0 sm:w-full"
      >
        <Picture src={images.asleep} />
        <Picture src={images.awake} className={cn("transition-opacity duration-300", !awake && "opacity-0")} />
        {awake ? (
          <div className="absolute inset-0" style={soft(93, 32, 7, 15)}>
            <Picture src={images.asleep} className="animate-[giant-blink_3.4s_linear_infinite] opacity-0" />
          </div>
        ) : null}
        <div className="absolute inset-0" style={soft(52, 39, 21, 29)}>
          <div className="absolute inset-0 origin-[52%_62%] animate-[giant-breathe_6s_ease-in-out_infinite]">
            <Picture src={images.asleep} />
            <Picture src={images.awake} className={cn("transition-opacity duration-300", !awake && "opacity-0")} />
          </div>
        </div>
        <div className="absolute inset-x-[-8%] top-[62%] h-[16%] animate-[giant-mist_16s_ease-in-out_infinite_alternate] bg-[radial-gradient(ellipse_22%_46%_at_16%_50%,#ffffff70,transparent),radial-gradient(ellipse_26%_40%_at_84%_58%,#ffffff70,transparent)]" />
      </div>

      {children ? (
        <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-[#1f3310cc] to-transparent px-7 pt-10 pb-5 text-center text-sm text-white">
          {children}
        </div>
      ) : null}
    </footer>
  );
}

function Picture({ src, className }: { src: string; className?: string }) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={src}
      alt=""
      loading="lazy"
      draggable={false}
      className={cn("absolute inset-0 size-full max-w-none", className)}
    />
  );
}
