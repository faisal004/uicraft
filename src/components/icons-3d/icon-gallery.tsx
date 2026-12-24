"use client";

import { Check, Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { recipes } from "./recipes";
import { StylePicker } from "./style-picker";
import type { IconStyle } from "./styles";

export function IconGallery() {
  const grid = useRef<HTMLDivElement>(null);
  const stage = useRef<{ setStyle: (style: IconStyle) => void; exportIcon: (index: number) => Promise<Blob | null> } | null>(null);
  const savedTimer = useRef(0);
  const [saved, setSaved] = useState<string | null>(null);
  const selected = useRef<IconStyle>("puffy");
  const [style, setStyle] = useState<IconStyle>("puffy");

  useEffect(() => {
    let cancelled = false;
    let dispose: (() => void) | undefined;
    import("./stage")
      .then(({ mountStage }) => {
        if (cancelled || !grid.current) return;
        const mounted = mountStage(grid.current, selected.current);
        stage.current = mounted;
        dispose = mounted.dispose;
      })
      .catch((error) => console.warn("3D icons need WebGL, showing the flat icons instead.", error));
    return () => {
      cancelled = true;
      stage.current = null;
      window.clearTimeout(savedTimer.current);
      dispose?.();
    };
  }, []);

  const download = async (name: string, index: number) => {
    const blob = await stage.current?.exportIcon(index);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${name.toLowerCase()}-${selected.current}.png`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaved(name);
    window.clearTimeout(savedTimer.current);
    savedTimer.current = window.setTimeout(() => setSaved(null), 1600);
  };

  return (
    <>
      <StylePicker
        value={style}
        onChange={(next) => {
          selected.current = next;
          setStyle(next);
          stage.current?.setStyle(next);
        }}
      />

      <div ref={grid} className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {recipes.map(({ name, Icon }, index) => (
          <div key={name} className="group/card relative">
            <button
              type="button"
              data-icon={index}
              className="group peer relative block w-full cursor-grab touch-pan-y rounded-3xl bg-muted p-3 pb-4 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
            >
              <span className="relative block aspect-square">
                <Icon aria-hidden className="absolute inset-[22%] size-[56%] text-muted-foreground/50 transition-opacity duration-300 group-data-ready:opacity-0" />
                <canvas aria-hidden className="absolute inset-0 size-full" />
              </span>
              <span className="mt-2 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Icon aria-hidden className="size-4" />
                {name}
              </span>
            </button>
            <button
              type="button"
              aria-label={`Download ${name} as PNG`}
              title="Download PNG"
              onClick={() => download(name, index)}
              className="absolute right-2 bottom-2 hidden size-10 place-items-center rounded-full text-muted-foreground outline-none transition-[color,background-color,opacity] peer-data-ready:grid hover:bg-background hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring pointer-fine:opacity-0 pointer-fine:group-hover/card:opacity-100 pointer-fine:focus-visible:opacity-100"
            >
              {saved === name ? <Check aria-hidden className="size-4" /> : <Download aria-hidden className="size-4" />}
            </button>
          </div>
        ))}
      </div>
      <p role="status" className="sr-only">
        {saved ? `${saved} downloaded` : ""}
      </p>
    </>
  );
}
