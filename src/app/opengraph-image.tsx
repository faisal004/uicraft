import { createSiteOpenGraph, siteOpenGraphAlt, siteOpenGraphSize } from "@/lib/site-opengraph";

export const dynamic = "force-static";

export const alt = siteOpenGraphAlt;
export const size = siteOpenGraphSize;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return createSiteOpenGraph();
}
