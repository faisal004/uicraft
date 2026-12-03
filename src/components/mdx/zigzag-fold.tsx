"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

const scenes = [
  { file: "namib.jpg", alt: "Rust-colored dunes of the Namib Sand Sea" },
  { file: "bahamas.jpg", alt: "Turquoise tidal flats near Long Island, Bahamas" },
];
const panelCount = 6;
const duration = 1500;

function artwork(index: number) {
  return `url("/assets/paper-transitions/${scenes[index].file}")`;
}

export function ZigzagFold({ thumbnail = false }: { thumbnail?: boolean }) {
  const scene = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const running = useRef(false);
  const [index, setIndex] = useState(0);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function fold(vertical: boolean) {
    const stage = scene.current;
    if (!stage || running.current) return;

    const next = 1 - index;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setIndex(next);
      return;
    }

    const sheets = Array.from(stage.querySelectorAll<HTMLDivElement>("[data-fold-sheet]"));
    const panels = sheets.map((sheet) => Array.from(sheet.children) as HTMLDivElement[]);
    const still = stage.querySelector<HTMLElement>("[data-fold-still]")!;
    const slice = 100 / panelCount;

    for (const sheet of panels) {
      sheet.forEach((panel, i) => {
        panel.style.width = vertical ? "100%" : `${slice}%`;
        panel.style.height = vertical ? `${slice}%` : "100%";
        const art = vertical ? `100% ${panelCount * 100}%` : `${panelCount * 100}% 100%`;
        const offset = `${i / (panelCount - 1) * 100}%`;
        panel.style.backgroundSize = `100% 100%, 100% 100%, ${art}`;
        panel.style.backgroundPosition = `0 0, 0 0, ${vertical ? `center ${offset}` : `${offset} center`}`;
      });
    }

    function draw(progress: number) {
      if (!stage) return;
      const size = vertical ? stage.clientHeight : stage.clientWidth;
      const length = size / panelCount;
      const seam = vertical ? size * progress : size * (1 - progress);
      stage.style.perspective = `${stage.clientWidth * 0.95}px`;

      panels.forEach((sheet, sheetIndex) => {
        const incoming = sheetIndex === next;
        const before = vertical ? incoming : !incoming;
        const start = before ? 0 : seam;
        const span = before ? seam : size - seam;
        const step = span / panelCount;
        const depth = Math.sqrt(Math.max(0, length * length - step * step));
        const direction = vertical ? "to bottom" : "to right";

        sheet.forEach((panel, i) => {
          const near = i % 2 === 0 ? 0 : -depth;
          const far = i % 2 === 0 ? -depth : 0;
          const angle = Math.atan2(far - near, step);
          const position = start + step * i;
          const tint = Math.sin(angle) * (vertical ? -0.28 : 0.28);
          const translate = vertical ? `0, ${position}px` : `${position}px, 0`;
          const rotate = vertical ? `rotateX(${angle}rad)` : `rotateY(${-angle}rad)`;
          const shadeNear = (-near / length) * 0.5;
          const shadeFar = (-far / length) * 0.5;

          panel.style.visibility = span > 0.5 ? "visible" : "hidden";
          panel.style.transform = `translate3d(${translate}, ${near}px) ${rotate}`;
          panel.style.setProperty("--fold-crease", `linear-gradient(${direction}, rgb(0 0 0 / ${shadeNear}), rgb(0 0 0 / ${shadeFar}))`);
          panel.style.setProperty("--fold-ink", tint < 0 ? `rgb(0 0 0 / ${-tint})` : `rgb(255 255 255 / ${tint})`);
        });
      });
    }

    running.current = true;
    stage.setAttribute("aria-busy", "true");
    still.style.visibility = "hidden";
    draw(0);
    const started = performance.now();

    function tick(now: number) {
      const time = Math.max(0, Math.min(1, (now - started) / duration));
      const progress = time < 0.5 ? 4 * time ** 3 : 1 - (-2 * time + 2) ** 3 / 2;
      draw(progress);
      if (time < 1) {
        frame.current = requestAnimationFrame(tick);
        return;
      }

      still.style.backgroundImage = artwork(next);
      still.style.visibility = "";
      panels.flat().forEach((panel) => { panel.style.visibility = "hidden"; });
      stage?.removeAttribute("aria-busy");
      running.current = false;
      setIndex(next);
    }

    frame.current = requestAnimationFrame(tick);
  }

  return (
    <div className="zigzag-fold-demo">
      <div ref={scene} className="zigzag-fold-scene">
        <div
          className="zigzag-fold-image"
          data-fold-still
          role={thumbnail ? undefined : "img"}
          aria-label={thumbnail ? undefined : scenes[index].alt}
          style={{ backgroundImage: artwork(index) }}
        />
        {!thumbnail && (
          <div className="zigzag-fold-space" aria-hidden="true">
            {scenes.map((item, i) => (
              <div key={item.file} data-fold-sheet>
                {Array.from({ length: panelCount }, (_, panel) => (
                  <div
                    key={panel}
                    className="zigzag-fold-panel"
                    style={{ "--fold-art": artwork(i) } as CSSProperties}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
      {!thumbnail && (
        <>
          <div className="zigzag-fold-controls">
            <button type="button" onClick={() => fold(false)}>Fold across</button>
            <button type="button" onClick={() => fold(true)}>Fold down</button>
          </div>
          <span className="zigzag-fold-status" role="status">{scenes[index].alt}</span>
        </>
      )}
      <style>{`
        .zigzag-fold-demo { width: min(100%, 46rem); margin-inline: auto; }
        .zigzag-fold-scene {
          position: relative; aspect-ratio: 3 / 2; isolation: isolate; overflow: hidden;
          background: #0c0c0d;
        }
        .zigzag-fold-image, .zigzag-fold-panel, .zigzag-fold-space, [data-fold-sheet] { position: absolute; inset: 0 auto auto 0; }
        .zigzag-fold-space { width: 100%; height: 100%; transform-style: preserve-3d; pointer-events: none; }
        .zigzag-fold-image { width: 100%; height: 100%; background-size: 100% 100%; }
        [data-fold-sheet] { width: 100%; height: 100%; transform-style: preserve-3d; pointer-events: none; }
        .zigzag-fold-panel {
          visibility: hidden;
          transform-origin: top left;
          outline: 1px solid transparent;
          background-image:
            var(--fold-crease, linear-gradient(transparent, transparent)),
            linear-gradient(var(--fold-ink, transparent), var(--fold-ink, transparent)),
            var(--fold-art);
        }
        .zigzag-fold-controls { display: flex; justify-content: center; flex-wrap: wrap; gap: 8px; margin-top: 24px; }
        .zigzag-fold-controls button {
          padding: 8px 14px; border: 1px solid currentColor; border-radius: 7px;
          background: transparent; color: inherit; font: 500 13px/1.5 system-ui, sans-serif; cursor: pointer;
        }
        .zigzag-fold-controls button:hover { background: color-mix(in srgb, currentColor 10%, transparent); }
        .zigzag-fold-controls button:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
        .zigzag-fold-status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
      `}</style>
    </div>
  );
}
