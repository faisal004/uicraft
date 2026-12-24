import { ImageResponse } from "next/og";

import { getMascotImage } from "@/lib/mascot-image";

export const dynamic = "force-static";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default async function AppleIcon() {
  const mascot = await getMascotImage();

  return new ImageResponse(
    (
      <div
        style={{
          alignItems: "center",
          background: "#ffffff",
          display: "flex",
          height: "100%",
          justifyContent: "center",
          width: "100%",
        }}
      >
        <img src={mascot} width={104} height={104} alt="" />
      </div>
    ),
    size,
  );
}
