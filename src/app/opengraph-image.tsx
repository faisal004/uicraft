import { createSocialImage, socialImageSize } from "@/lib/social-image";

export const dynamic = "force-static";

export const alt = "UICraft: saw something cool, had to know how it worked";
export const size = socialImageSize;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return createSocialImage({
    title: "Saw something cool. Had to know how it worked.",
    description:
      "My playground for rebuilding interface details I like. The ones worth using again become components you can copy.",
  });
}
