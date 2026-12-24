"use client";

import { useState, useSyncExternalStore } from "react";

import { SpinStar } from "@/components/spin-star";
import { cn } from "@/lib/utils";

// The Star from Icon Remix in every style that still reads as a star this small.
const STYLES = [
  "puffy", "glass", "chrome", "fuzzy", "pearl", "toon", "blocks", "tubes", "sticker",
  "paper", "sketch", "print", "patch", "pixel", "paint", "stained", "stamp",
];
// These are drawn in different colours on a dark page.
const THEMED = new Set(["sketch", "print", "pixel", "paint", "stamp"]);
const LAST_KEY = "uicraft-nav-star";

let picked: string | undefined;

/** One style per page load, never the same as the load before. */
function pick() {
  if (picked) return picked;
  let last: string | null = null;
  try {
    last = localStorage.getItem(LAST_KEY);
  } catch {}
  const choices = STYLES.filter((style) => style !== last);
  picked = choices[Math.floor(Math.random() * choices.length)];
  try {
    localStorage.setItem(LAST_KEY, picked);
  } catch {}
  return picked;
}

const noChanges = () => () => {};

export function NavStar({ size = 22 }: { size?: number }) {
  const style = useSyncExternalStore(noChanges, pick, () => null);
  const [loaded, setLoaded] = useState(false);

  const image = (file: string, className?: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/assets/nav-stars/${file}.webp`}
      alt=""
      width={96}
      height={96}
      loading="lazy"
      draggable={false}
      onLoad={() => setLoaded(true)}
      className={cn("size-full", className)}
    />
  );

  return (
    <SpinStar
      size={size}
      art={
        style ? (
          <span className={cn("spin-star__art", loaded && "spin-star__art--ready")}>
            {THEMED.has(style) ? (
              <>
                {image(style, "dark:hidden")}
                {image(`${style}-dark`, "hidden dark:block")}
              </>
            ) : (
              image(style)
            )}
          </span>
        ) : null
      }
      hideIcon={loaded}
    />
  );
}
