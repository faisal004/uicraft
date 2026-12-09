"use client";

import { type ReactNode, useEffect, useState } from "react";
import { FerroDial, FerroHold, FerroMercury, FerroSegmented, FerroSlider } from "./controls";
import { FerroCursor, FerroHoney, FerroLava, FerroType, FerroVisualizer } from "./showcases";
import { audio, isMuted, onMuted, setMuted } from "./sound";

const SKETCHES: { title: string; note: string; el: ReactNode }[] = [
  { title: "Ferro slider", note: "Drag. Spikes and hum rise with the value.", el: <FerroSlider /> },
  { title: "Segmented control", note: "Jump slots; flings throw droplets that get pulled home.", el: <FerroSegmented /> },
  { title: "Hold to confirm", note: "Hold. Let go early and it collapses.", el: <FerroHold /> },
  { title: "Ferro dial", note: "Drag around. Detent ticks, spikes bend with speed.", el: <FerroDial /> },
  { title: "Mercury tilt switch", note: "Heavy silver that rolls. Tilt a phone or click.", el: <FerroMercury /> },
  { title: "Honey toggle", note: "Slow springs and a strand that stretches and snaps.", el: <FerroHoney /> },
  { title: "Lava loader", note: "Blobs heat, rise, cool and sink faster as it loads.", el: <FerroLava /> },
  { title: "Ferro cursor", note: "The liquid follows you and bristles over buttons.", el: <FerroCursor /> },
  { title: "Ferro type", note: "A word made of liquid. Hover and click.", el: <FerroType /> },
  { title: "Audio visualizer", note: "A synth loop drives the spikes instead of the other way round.", el: <FerroVisualizer /> },
];

export function FerroLab() {
  const [muted, setM] = useState(isMuted);
  useEffect(() => {
    const off = onMuted(setM);
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || t?.closest("input, textarea")) return;
      if (e.key === "m" || e.key === "M") setMuted(!isMuted());
    };
    window.addEventListener("keydown", key);
    return () => { off(); window.removeEventListener("keydown", key); };
  }, []);

  return (
    <main style={{ minHeight: "100svh", background: "#1b1a18", color: "#ece8e1", padding: "48px clamp(16px, 4vw, 48px) 80px", fontFamily: "ui-sans-serif, system-ui, sans-serif" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 24, maxWidth: 1200, margin: "0 auto 32px" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>Ferro lab</h1>
          <p style={{ margin: "8px 0 0", maxWidth: 560, fontSize: 13, lineHeight: 1.55, color: "rgba(236,232,225,.6)" }}>
            Rough sketches that carry the idea of{" "}
            <a href="https://github.com/argofowl/ferro-toggle" target="_blank" rel="noreferrer" style={{ color: "inherit" }}>argofowl&apos;s Ferro Toggle</a>
            {" "}into other controls: a liquid that reacts like a material, springs instead of tweens, and sound synthesized from the same simulation. Janky on purpose; 2D shading, not raymarched.
          </p>
        </div>
        <button
          onClick={() => { audio(); setMuted(!muted); }}
          aria-pressed={!muted}
          style={{ flex: "none", padding: "8px 14px", borderRadius: 999, border: "1px solid rgba(236,232,225,.2)", background: "transparent", color: "inherit", cursor: "pointer", fontSize: 11, letterSpacing: ".16em", textTransform: "uppercase" }}
        >
          Sound {muted ? "off" : "on"}
        </button>
      </header>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 460px), 1fr))", gap: 20, maxWidth: 1200, margin: "0 auto" }}>
        {SKETCHES.map((k, i) => (
          <section key={k.title} style={{ borderRadius: 14, overflow: "hidden", background: "#2a2825" }}>
            {k.el}
            <div style={{ padding: "12px 16px 14px", display: "flex", gap: 12, alignItems: "baseline" }}>
              <span style={{ fontSize: 11, color: "rgba(236,232,225,.4)", fontVariantNumeric: "tabular-nums" }}>{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{k.title}</h2>
                <p style={{ margin: "3px 0 0", fontSize: 12, color: "rgba(236,232,225,.55)" }}>{k.note}</p>
              </div>
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
