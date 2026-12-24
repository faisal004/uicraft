import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

import { getMascotImage } from "@/lib/mascot-image";

export const siteOpenGraphSize = {
  width: 1200,
  height: 630,
};

export const siteOpenGraphAlt = "The UICraft mascot, a round blue cat, beside the word UICraft.";

const fontsDirectory = path.join(process.cwd(), "src/assets/fonts");

async function loadFonts() {
  const pixel = await readFile(path.join(fontsDirectory, "GeistPixel-Regular.woff"));

  return [{ name: "Geist Pixel", data: pixel, weight: 400 as const, style: "normal" as const }];
}

export async function createSiteOpenGraph() {
  const [fonts, mascot] = await Promise.all([loadFonts(), getMascotImage()]);

  return new ImageResponse(
    (
      <div
        style={{
          alignItems: "center",
          background: "#ffffff",
          color: "#0a0a0a",
          display: "flex",
          gap: 40,
          height: "100%",
          justifyContent: "center",
          width: "100%",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders this image into a PNG. */}
        <img src={mascot} width={148} height={148} alt="" />
        <div style={{ display: "flex", fontFamily: "Geist Pixel", fontSize: 128, lineHeight: 1 }}>UICraft</div>
      </div>
    ),
    {
      ...siteOpenGraphSize,
      fonts,
    },
  );
}
