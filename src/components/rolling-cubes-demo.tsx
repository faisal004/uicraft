"use client";

import { useState } from "react";
import RollingCubes, { ROLLING_CUBES_DEFAULTS } from "@/components/rolling-cubes";

function Control({
  id,
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-sm">
        <label htmlFor={id} className="font-medium text-zinc-800">
          {label}
        </label>
        <output htmlFor={id} className="tabular-nums text-zinc-500">
          {value.toFixed(step < 1 ? 1 : 0)}{unit}
        </output>
      </div>
      <input
        id={id}
        type="range"
        aria-valuetext={`${value.toFixed(step < 1 ? 1 : 0)}${unit}`}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-[#a81008] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a81008]"
      />
    </div>
  );
}

export default function RollingCubesDemo() {
  const [cameraAzimuth, setCameraAzimuth] = useState<number>(
    ROLLING_CUBES_DEFAULTS.cameraAzimuth,
  );
  const [cameraElevation, setCameraElevation] = useState<number>(
    ROLLING_CUBES_DEFAULTS.cameraElevation,
  );
  const [cubeSpeed, setCubeSpeed] = useState<number>(
    ROLLING_CUBES_DEFAULTS.cubeSpeed,
  );
  const [smallCubeBoost, setSmallCubeBoost] = useState<number>(
    ROLLING_CUBES_DEFAULTS.smallCubeBoost,
  );

  function reset() {
    setCameraAzimuth(ROLLING_CUBES_DEFAULTS.cameraAzimuth);
    setCameraElevation(ROLLING_CUBES_DEFAULTS.cameraElevation);
    setCubeSpeed(ROLLING_CUBES_DEFAULTS.cubeSpeed);
    setSmallCubeBoost(ROLLING_CUBES_DEFAULTS.smallCubeBoost);
  }

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-[#eeeeee]">
      <RollingCubes
        style={{ minHeight: 0 }}
        cameraAzimuth={cameraAzimuth}
        cameraElevation={cameraElevation}
        cubeSpeed={cubeSpeed}
        smallCubeBoost={smallCubeBoost}
      />
      <aside
        aria-label="Rolling cube controls"
        className="absolute inset-x-3 bottom-3 z-10 max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-2xl border border-zinc-200 bg-white/95 p-4 shadow-xl backdrop-blur sm:inset-x-auto sm:bottom-auto sm:right-5 sm:top-5 sm:w-72"
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <h1 className="text-sm font-semibold text-zinc-950">Rolling cubes</h1>
          <button
            type="button"
            onClick={reset}
            className="rounded-md px-2 py-1 text-xs font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a81008]"
          >
            Reset
          </button>
        </div>
        <div className="space-y-5">
          <Control id="cube-azimuth" label="Camera orbit" value={cameraAzimuth} min={-80} max={80} step={1} unit="°" onChange={setCameraAzimuth} />
          <Control id="cube-elevation" label="Camera tilt" value={cameraElevation} min={20} max={75} step={1} unit="°" onChange={setCameraElevation} />
          <div className="border-t border-zinc-200" />
          <Control id="cube-speed" label="Cube speed" value={cubeSpeed} min={0.5} max={2.5} step={0.1} unit="×" onChange={setCubeSpeed} />
          <Control id="cube-size-boost" label="Small cube boost" value={smallCubeBoost} min={1} max={3} step={0.1} unit="×" onChange={setSmallCubeBoost} />
        </div>
      </aside>
    </main>
  );
}
