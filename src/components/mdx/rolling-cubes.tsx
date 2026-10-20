import RollingCubes from "@/components/rolling-cubes";
import { CraftFrame } from "@/components/mdx/craft-controls";

export function RollingCubesCraftDemo() {
  return (
    <CraftFrame label="Rolling cubes" meta="React Three Fiber">
      <div className="mx-auto aspect-square w-full max-w-[620px]">
        <RollingCubes style={{ minHeight: 0 }} />
      </div>
    </CraftFrame>
  );
}
