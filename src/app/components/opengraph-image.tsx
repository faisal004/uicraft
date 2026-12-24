import { createSocialImage, socialImageSize } from "@/lib/social-image";

export const dynamic = "force-static";

export const alt = "UICraft components";
export const size = socialImageSize;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return createSocialImage({
    title: "Components",
    description:
      "Lab experiments rebuilt for real interfaces. Each one is a single file you copy into your project and shape with props.",
  });
}
