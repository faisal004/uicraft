"use client";

import { useEffect, useRef } from "react";

const LIGHTS = [
  { hue: 210, x: -1, phase: 0 },
  { hue: 140, x: 0, phase: 2.1 },
  { hue: 10, x: 1, phase: 4.2 },
];

const CSS = `
.metal-stage {
  --l0x: 0px; --l1x: 0px; --l2x: 0px; --ly: 0px;
  position: relative;
  overflow: hidden;
  container-type: size;
  touch-action: none;
}
.metal-glow {
  position: absolute;
  inset: 0;
  pointer-events: none;
  filter: blur(20px);
  background:
    radial-gradient(ellipse 300px 108px at var(--l0x) var(--ly), hsl(210 90% 50% / .4), #0000 50%),
    radial-gradient(ellipse 300px 108px at var(--l1x) var(--ly), hsl(140 90% 50% / .4), #0000 50%),
    radial-gradient(ellipse 300px 108px at var(--l2x) var(--ly), hsl(10 90% 50% / .4), #0000 50%);
}
.metal-stack {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6rem;
}
.metal-field {
  position: relative;
}
.metal-field input {
  width: 300px;
  height: calc(44px + 1rem);
  padding: 0 calc(44px + 1.25rem) 0 1.25rem;
  font: inherit;
  font-size: 15px;
  color: light-dark(hsl(0 0% 12%), hsl(0 0% 92%));
  background: light-dark(white, black);
  border: 0;
  border-radius: 100px;
  outline: none;
  box-shadow: 0 10px 18px -12px hsl(0 0% 0% / .35);
}
.metal-field input:focus-visible {
  box-shadow: 0 0 0 2px light-dark(hsl(0 0% 70%), hsl(0 0% 40%)), 0 10px 18px -12px hsl(0 0% 0% / .35);
}
.metal-field .metal {
  position: absolute;
  right: .5rem;
  top: .5rem;
}
.metal {
  --mx: 0px; --my: 0px;
  --s1: light-dark(hsl(0 0% 10%), hsl(0 0% 78%));
  --s2: hsl(0 0% 70%);
  --s3: hsl(0 0% 68%);
  --s4: hsl(0 0% 98%);
  --s5: hsl(0 0% 48%);
  --s6: light-dark(hsl(0 0% 26%), hsl(0 0% 68%));
  --s7: hsl(0 0% 50%);
  --reflect:
    radial-gradient(ellipse 600px 110px at calc(var(--l0x) - var(--mx)) calc(var(--ly) - var(--my)), hsl(210 90% 70%) 25%, #0000 45%),
    radial-gradient(ellipse 600px 110px at calc(var(--l1x) - var(--mx)) calc(var(--ly) - var(--my)), hsl(140 90% 70%) 25%, #0000 45%),
    radial-gradient(ellipse 600px 110px at calc(var(--l2x) - var(--mx)) calc(var(--ly) - var(--my)), hsl(10 90% 70%) 25%, #0000 45%);
  position: relative;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 3px solid #0000;
  border-radius: 100px;
  cursor: grab;
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
  box-shadow: 0 0 1px hsl(0 0% 98% / .5) inset, 0 10px 14px -10px gray;
  background:
    radial-gradient(160% 110% at 50% 100%, var(--s7), #0000 60%) padding-box,
    linear-gradient(var(--s3), var(--s3)) padding-box,
    var(--reflect) border-box,
    linear-gradient(var(--s4) 5%, var(--s5) 35%, var(--s6) 50%, var(--s5) 65%, var(--s4) 95%) border-box;
  transition: scale .15s, box-shadow .15s;
}
.metal::after {
  content: "";
  position: absolute;
  inset: -3px;
  border: 1px solid #0000;
  border-radius: inherit;
  background: linear-gradient(var(--s1) 50%, var(--s2)) border-box;
  mask: linear-gradient(#000, #000) padding-box, linear-gradient(#000, #000) border-box;
  mask-composite: subtract;
  pointer-events: none;
}
.metal[data-dragging] {
  cursor: grabbing;
  z-index: 2;
  box-shadow: 0 0 1px hsl(0 0% 98% / .5) inset, 0 22px 22px -14px hsl(0 0% 0% / .45);
}
.metal:active:not([data-dragging]) {
  scale: .97;
  box-shadow: 0 0 1px hsl(0 0% 98% / .5) inset, 0 4px 8px -6px gray;
}
.metal:focus-visible {
  outline: 2px solid light-dark(hsl(0 0% 30%), hsl(0 0% 80%));
  outline-offset: 4px;
}
.metal-pill {
  width: 300px;
  height: calc(44px + 1rem);
}
.metal svg {
  width: 20px;
  height: 20px;
  color: hsl(0 0% 94%);
  translate: 0 8%;
  filter: drop-shadow(0 -1px 0 hsl(0 0% 48%));
}
.metal-thumb .metal-stack {
  gap: 2.25rem;
  scale: .62;
}
@media (prefers-reduced-motion: reduce) {
  .metal { transition: none; }
}
`;

export function MetalControls({ thumbnail = false }: { thumbnail?: boolean }) {
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = stage.current;
    if (!root) return;
    const pieces = Array.from(root.querySelectorAll<HTMLElement>(".metal"));
    const offsets = new Map(pieces.map((piece) => [piece, { x: 0, y: 0 }]));
    const still = thumbnail || matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let drag: { piece: HTMLElement; id: number; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null = null;

    const paint = (time: number) => {
      const box = root.getBoundingClientRect();
      const spread = Math.min(300, box.width * 0.36);
      const t = still ? 0 : time / 1000;
      LIGHTS.forEach((light, i) => {
        const x = box.width / 2 + light.x * spread + Math.sin(t * 0.35 + light.phase) * spread * 0.35;
        root.style.setProperty(`--l${i}x`, `${x}px`);
      });
      root.style.setProperty("--ly", `${box.height * 0.48 + Math.sin(t * 0.27) * box.height * 0.04}px`);
      pieces.forEach((piece) => {
        const rect = piece.getBoundingClientRect();
        const scale = rect.width / piece.offsetWidth || 1;
        piece.style.setProperty("--mx", `${(rect.left - box.left) / scale}px`);
        piece.style.setProperty("--my", `${(rect.top - box.top) / scale}px`);
      });
      if (!still) frame = requestAnimationFrame(paint);
    };

    const down = (event: PointerEvent) => {
      if (thumbnail || event.button !== 0) return;
      const piece = (event.target as Element).closest<HTMLElement>(".metal");
      if (!piece) return;
      const offset = offsets.get(piece)!;
      drag = { piece, id: event.pointerId, sx: event.clientX, sy: event.clientY, ox: offset.x, oy: offset.y, moved: false };
    };

    const move = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.sx;
      const dy = event.clientY - drag.sy;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      if (!drag.moved) {
        drag.moved = true;
        drag.piece.setPointerCapture(event.pointerId);
        drag.piece.dataset.dragging = "";
      }
      const offset = offsets.get(drag.piece)!;
      offset.x = drag.ox + dx;
      offset.y = drag.oy + dy;
      drag.piece.style.translate = `${offset.x}px ${offset.y}px`;
      if (still) paint(0);
    };

    const up = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return;
      if (drag.moved) {
        const piece = drag.piece;
        delete piece.dataset.dragging;
        piece.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); }, { capture: true, once: true });
      }
      drag = null;
    };

    const observer = new ResizeObserver(() => still && paint(0));
    observer.observe(root);
    root.addEventListener("pointerdown", down);
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerup", up);
    root.addEventListener("pointercancel", up);
    frame = requestAnimationFrame(paint);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      root.removeEventListener("pointerdown", down);
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerup", up);
      root.removeEventListener("pointercancel", up);
    };
  }, [thumbnail]);

  return (
    <div
      ref={stage}
      className={thumbnail ? "metal-stage metal-thumb" : "metal-stage craft-fill"}
      style={thumbnail ? { width: "100%", aspectRatio: "4 / 3" } : { minHeight: 520 }}
    >
      <style>{CSS}</style>
      <div className="metal-glow" />
      <div className="metal-stack">
        <button type="button" className="metal metal-pill" aria-label="Continue" tabIndex={thumbnail ? -1 : 0} />
        <form className="metal-field" onSubmit={(event) => event.preventDefault()}>
          <input aria-label="Message" placeholder="Ask anything" tabIndex={thumbnail ? -1 : 0} />
          <button type="submit" className="metal" aria-label="Send" tabIndex={thumbnail ? -1 : 0}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M4.5 10.5 12 3m0 0 7.5 7.5M12 3v18" />
            </svg>
          </button>
        </form>
      </div>
    </div>
  );
}
