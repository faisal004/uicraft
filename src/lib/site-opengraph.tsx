import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

import { getMascotImage } from "@/lib/mascot-image";

export const siteOpenGraphSize = {
  width: 1200,
  height: 630,
};

export const siteOpenGraphAlt =
  "UICraft, Faisal Husain's playground for rebuilding interface interactions that catch his eye.";

const fontsDirectory = path.join(process.cwd(), "src/assets/fonts");

async function loadFonts() {
  const [pixel, medium] = await Promise.all([
    readFile(path.join(fontsDirectory, "GeistPixel-Regular.woff")),
    readFile(path.join(fontsDirectory, "Geist-Medium.woff")),
  ]);

  return [
    { name: "Geist Pixel", data: pixel, weight: 400 as const, style: "normal" as const },
    { name: "Geist", data: medium, weight: 500 as const, style: "normal" as const },
  ];
}

export async function createSiteOpenGraph() {
  const [fonts, mascot] = await Promise.all([loadFonts(), getMascotImage()]);

  return new ImageResponse(
    (
      <div
        style={{
          background: "#2f59df",
          color: "#f4ff8c",
          display: "flex",
          flexDirection: "column",
          height: "100%",
          justifyContent: "space-between",
          padding: "68px 72px",
          width: "100%",
        }}
      >
        <div style={{ alignItems: "center", display: "flex", gap: 18 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders this image into a PNG. */}
          <img src={mascot} width={48} height={48} alt="" />
          <div style={{ display: "flex", fontFamily: "Geist", fontSize: 38, fontWeight: 500 }}>UICraft</div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            fontFamily: "Geist Pixel",
            fontSize: 96,
            lineHeight: 1.08,
          }}
        >
          <div style={{ display: "flex" }}>Saw something cool.</div>
          <div style={{ display: "flex" }}>Had to know</div>
          <div style={{ display: "flex" }}>how it worked.</div>
        </div>
      </div>
    ),
    {
      ...siteOpenGraphSize,
      fonts,
    },
  );
}
