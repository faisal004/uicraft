import { concepts, getConcept } from "@/lib/concepts";
import { createSocialImage, socialImageSize } from "@/lib/social-image";

export const dynamic = "force-static";

export function generateStaticParams() {
  return concepts.map(({ slug }) => ({ concept: slug }));
}

export const alt = "UICraft lab experiments";
export const size = socialImageSize;
export const contentType = "image/png";

export default async function OpenGraphImage({ params }: { params: Promise<{ concept: string }> }) {
  const concept = getConcept((await params).concept);

  return createSocialImage({
    label: "Lab",
    title: concept?.title ?? "The Lab",
    description: concept?.description ?? "Interface details rebuilt to see how they work.",
  });
}
