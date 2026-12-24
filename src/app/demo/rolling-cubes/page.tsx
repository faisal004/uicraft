import type { Metadata } from "next";
import RollingCubesDemo from "@/components/rolling-cubes-demo";

export const metadata: Metadata = {
  title: "Rolling Cubes",
  description: "Control the camera and cube motion in a React Three Fiber scene.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <RollingCubesDemo />;
}
