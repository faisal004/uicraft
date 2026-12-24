import RollingCubes from "@/components/rolling-cubes";

export function RollingCubesCraftDemo() {
  return (
    <div className="craft-fill not-prose relative min-h-[420px] w-full overflow-hidden bg-[#eeeeee]">
      <RollingCubes className="absolute inset-0" style={{ minHeight: 0 }} />
    </div>
  );
}
