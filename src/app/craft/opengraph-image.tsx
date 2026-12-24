import { createSocialImage, socialImageSize } from "@/lib/social-image";

export const dynamic = "force-static";

export const alt = "The UICraft lab";
export const size = socialImageSize;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return createSocialImage({
    title: "The Lab",
    description:
      "Where I rebuild interface details that catch my eye, to understand how they work. Open any experiment, play with it, and take what you like.",
  });
}
