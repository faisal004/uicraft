import type { Metadata } from "next";
import RollingCubes from "@/components/rolling-cubes";

export const metadata: Metadata = {
  title: "Rolling Cubes",
  description: "A rolling cube field in React Three Fiber.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <main style={{ width: "100vw", height: "100vh", overflow: "hidden" }}>
      <RollingCubes />
    </main>
  );
}
