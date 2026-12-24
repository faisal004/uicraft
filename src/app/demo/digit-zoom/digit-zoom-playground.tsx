"use client";

import { useEffect, useRef, useState } from "react";
import { Pane } from "tweakpane";

import {
  DIGIT_ZOOM_DEFAULTS,
  DIGIT_ZOOM_PRESETS,
  DigitZoom,
  type DigitZoomSettings,
} from "@/components/mdx/digit-zoom";

export function DigitZoomPlayground() {
  // One mutable object shared by the pane and the render loop: Tweakpane writes, the loop reads.
  const [settings] = useState<DigitZoomSettings>(() => ({ ...DIGIT_ZOOM_DEFAULTS }));
  const paneHostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = paneHostRef.current;
    if (!container) return;
    const pane = new Pane({ container, title: "Digit zoom" });

    const applyPreset = (preset: Partial<DigitZoomSettings>) => {
      const { progress, source } = settings;
      Object.assign(settings, DIGIT_ZOOM_DEFAULTS, preset, { progress, source });
      pane.refresh();
    };

    // Presets
    const presets = pane.addFolder({ title: "Presets" });
    const presetState = { preset: "Stream" };
    presets
      .addBinding(presetState, "preset", {
        options: Object.fromEntries(Object.keys(DIGIT_ZOOM_PRESETS).map((name) => [name, name])),
      })
      .on("change", ({ value }) => applyPreset(DIGIT_ZOOM_PRESETS[value]));
    presets.addButton({ title: "Randomize" }).on("click", () => {
      const r = (a: number, b: number) => a + Math.random() * (b - a);
      const ri = (a: number, b: number) => Math.round(r(a, b));
      const hex = () =>
        `#${Math.floor(Math.random() * 0xffffff)
          .toString(16)
          .padStart(6, "0")}`;
      applyPreset({
        digits: ri(2, 10),
        digitOffset: ri(0, 9),
        twist: r(-10, 10),
        arms: ri(1, 5),
        spiralMode: Math.random() < 0.5 ? "linear" : "log",
        spiralTurns: ri(-2, 2) || 1,
        loopLevels: ri(1, 3),
        spinQuarterTurns: ri(-1, 1),
        side: ri(5, 11),
        skew: r(0, 0.25),
        segmentThickness: r(7, 16),
        lit: hex(),
        lit2: hex(),
        gradient: r(0, 1),
        bloomEnabled: Math.random() < 0.5,
        flicker: Math.random() < 0.3 ? r(0, 0.15) : 0,
      });
    });
    presets.addButton({ title: "Reset" }).on("click", () => applyPreset({}));
    presets.addButton({ title: "Copy values" }).on("click", () => {
      const { playing: _playing, progress: _progress, ...values } = settings;
      void _playing;
      void _progress;
      navigator.clipboard?.writeText(JSON.stringify(values, null, 2));
    });

    // Animation
    const anim = pane.addFolder({ title: "Animation" });
    anim.addBinding(settings, "playing");
    anim.addBinding(settings, "progress", { min: 0, max: 0.9999, step: 0.0001 });
    anim.addBinding(settings, "loopSeconds", { label: "loop (s)", min: 1, max: 20, step: 0.5 });
    anim.addBinding(settings, "loopLevels", { label: "rings / loop", min: 1, max: 5, step: 1 });
    anim.addBinding(settings, "spiralTurns", { label: "spiral turns", min: -4, max: 4, step: 1 });
    anim.addBinding(settings, "spinQuarterTurns", { label: "spin (¼ turns)", min: -4, max: 4, step: 1 });

    // Spiral
    const spiral = pane.addFolder({ title: "Spiral" });
    spiral.addBinding(settings, "spiralMode", { label: "mode", options: { Linear: "linear", Logarithmic: "log" } });
    spiral.addBinding(settings, "source", { label: "digits show", options: { Spiral: "spiral", "Live time": "clock" } });
    spiral.addBinding(settings, "digits", { min: 1, max: 10, step: 1 });
    spiral.addBinding(settings, "digitOffset", { label: "first digit", min: 0, max: 9, step: 1 });
    spiral.addBinding(settings, "twist", { min: -20, max: 20, step: 0.05 });
    spiral.addBinding(settings, "arms", { min: 0, max: 8, step: 1 });
    spiral.addBinding(settings, "flicker", { min: 0, max: 1, step: 0.01 });
    spiral.addBinding(settings, "flickerSteps", { label: "flicker / loop", min: 1, max: 120, step: 1 });

    // Rings
    const rings = pane.addFolder({ title: "Rings" });
    rings.addBinding(settings, "side", { label: "tiles / side", min: 4, max: 15, step: 1 });
    rings.addBinding(settings, "tileGap", { label: "tile gap", min: 0, max: 0.6, step: 0.01 });

    // Digit style
    const glyph = pane.addFolder({ title: "Digit style" });
    glyph.addBinding(settings, "segmentThickness", { label: "thickness", min: 3, max: 22, step: 0.5 });
    glyph.addBinding(settings, "glyphWidth", { label: "width", min: 30, max: 90, step: 1 });
    glyph.addBinding(settings, "skew", { min: -0.3, max: 0.3, step: 0.01 });

    // Colour
    const colour = pane.addFolder({ title: "Colour" });
    colour.addBinding(settings, "background");
    colour.addBinding(settings, "lit");
    colour.addBinding(settings, "lit2", { label: "lit 2" });
    colour.addBinding(settings, "gradient", { min: 0, max: 1, step: 0.01 });
    colour.addBinding(settings, "brightness", { min: 0, max: 4, step: 0.01 });
    colour.addBinding(settings, "dim", { label: "unlit" });
    colour.addBinding(settings, "dimStrength", { label: "unlit amount", min: 0, max: 3, step: 0.01 });
    colour.addBinding(settings, "centerFade", { label: "centre fade", min: 0, max: 0.5, step: 0.005 });

    // Camera
    const cam = pane.addFolder({ title: "Camera" });
    cam.addBinding(settings, "fov", { min: 10, max: 110, step: 1 });
    cam.addBinding(settings, "distance", { min: 0.3, max: 10, step: 0.05 });
    cam.addBinding(settings, "tiltX", { label: "tilt x", min: -0.6, max: 0.6, step: 0.005 });
    cam.addBinding(settings, "tiltY", { label: "tilt y", min: -0.6, max: 0.6, step: 0.005 });
    cam.addBinding(settings, "roll", { min: -180, max: 180, step: 1 });
    cam.addBinding(settings, "sway", { min: 0, max: 0.4, step: 0.005 });

    // Depth of field
    const dofFolder = pane.addFolder({ title: "Depth of field" });
    dofFolder.addBinding(settings, "dofEnabled", { label: "enabled" });
    dofFolder.addBinding(settings, "focusOffset", { label: "focus offset", min: -2, max: 2, step: 0.01 });
    dofFolder.addBinding(settings, "focalLength", { label: "focal length", min: 0.02, max: 4, step: 0.01 });
    dofFolder.addBinding(settings, "bokeh", { min: 0, max: 10, step: 0.05 });

    // Bloom
    const bloomFolder = pane.addFolder({ title: "Bloom" });
    bloomFolder.addBinding(settings, "bloomEnabled", { label: "enabled" });
    bloomFolder.addBinding(settings, "bloomStrength", { label: "strength", min: 0, max: 3, step: 0.01 });
    bloomFolder.addBinding(settings, "bloomRadius", { label: "radius", min: 0, max: 1, step: 0.01 });
    bloomFolder.addBinding(settings, "bloomThreshold", { label: "threshold", min: 0, max: 1, step: 0.01 });

    // Keep the progress slider in step with playback and dragging.
    const refresh = window.setInterval(() => pane.refresh(), 150);

    return () => {
      window.clearInterval(refresh);
      pane.dispose();
    };
  }, [settings]);

  return (
    <>
      <DigitZoom interactive className="h-screen w-full cursor-grab touch-none select-none active:cursor-grabbing" settings={settings} />
      <div
        ref={paneHostRef}
        className="fixed top-3 right-3 max-h-[calc(100vh-24px)] w-72 overflow-y-auto"
        style={{ scrollbarWidth: "thin" }}
      />
    </>
  );
}
