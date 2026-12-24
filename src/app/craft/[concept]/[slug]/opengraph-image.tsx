import { getConcept } from "@/lib/concepts";
import { getContentBySlug, getCraftContent } from "@/lib/content";
import { createSocialImage, socialImageSize } from "@/lib/social-image";

export const dynamic = "force-static";

export function generateStaticParams() {
  return getCraftContent().map(({ concept, slug }) => ({ concept: concept!, slug }));
}

export const alt = "UICraft lab experiment";
export const size = socialImageSize;
export const contentType = "image/png";

export default async function OpenGraphImage({
  params,
}: {
  params: Promise<{ concept: string; slug: string }>;
}) {
  const { concept, slug } = await params;
  const document = getContentBySlug(slug);
  const conceptTitle = getConcept(concept)?.title;

  return createSocialImage({
    label: conceptTitle ? `Lab / ${conceptTitle}` : "Lab",
    title: document?.title ?? "The Lab",
    description: document?.description ?? "Interface details rebuilt to see how they work.",
  });
}
