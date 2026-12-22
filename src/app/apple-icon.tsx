import { ImageResponse } from "next/og";

import { getMascotImage } from "@/lib/mascot-image";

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
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders this image into a PNG. */}
        <img src={mascot} width="104" height="104" alt="" />
      </div>
    ),
    size,
  );
}
