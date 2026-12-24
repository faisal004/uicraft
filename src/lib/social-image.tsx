import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

import { getMascotImage } from "@/lib/mascot-image";

type SocialImageProps = {
  title: string;
  description: string;
  /** Where the page sits, e.g. "Lab / WebGL". */
  label?: string;
};

export const socialImageSize = {
  width: 1200,
  height: 630,
};

const font = (file: string) => readFile(path.join(process.cwd(), "src/assets/fonts", file));

/** The one social preview every page uses: the mascot and UICraft top right, then what the page is. */
export async function createSocialImage({ title, description, label }: SocialImageProps) {
  const [pixel, regular, mascot] = await Promise.all([
    font("GeistPixel-Regular.woff"),
    font("Geist-Regular.woff"),
    getMascotImage(),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          background: "#ffffff",
          color: "#0a0a0a",
          display: "flex",
          flexDirection: "column",
          fontFamily: "Geist",
          height: "100%",
          justifyContent: "space-between",
          padding: "60px 72px 68px",
          width: "100%",
        }}
      >
        <div style={{ alignItems: "center", display: "flex", justifyContent: "space-between" }}>
          <div style={{ color: "#737373", display: "flex", fontSize: 28 }}>{label ?? ""}</div>
          <div style={{ alignItems: "center", display: "flex", gap: 18 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders this image into a PNG. */}
            <img src={mascot} width={64} height={64} alt="" />
            <div style={{ display: "flex", fontFamily: "Geist Pixel", fontSize: 40, lineHeight: 1 }}>UICraft</div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              fontFamily: "Geist Pixel",
              fontSize: title.length > 22 ? 76 : 96,
              lineHeight: 1.05,
              maxWidth: 1040,
            }}
          >
            {title}
          </div>
          <div
            style={{
              color: "#525252",
              display: "block",
              fontSize: 32,
              lineClamp: 3,
              lineHeight: 1.4,
              marginTop: 28,
              maxWidth: 960,
            }}
          >
            {description}
          </div>
        </div>
      </div>
    ),
    {
      ...socialImageSize,
      fonts: [
        { name: "Geist Pixel", data: pixel, weight: 400, style: "normal" },
        { name: "Geist", data: regular, weight: 400, style: "normal" },
      ],
    },
  );
}
