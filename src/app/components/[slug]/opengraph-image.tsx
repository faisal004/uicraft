import { componentCategories } from "@/lib/component-categories";
import { getComponent, getComponents } from "@/lib/library";
import { createSocialImage, socialImageSize } from "@/lib/social-image";

export const dynamic = "force-static";

export function generateStaticParams() {
  return getComponents().map(({ slug }) => ({ slug }));
}

export const alt = "UICraft React component";
export const size = socialImageSize;
export const contentType = "image/png";

export default async function OpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const component = getComponent((await params).slug);
  const category = componentCategories.find((item) => item.slug === component?.category)?.title;

  return createSocialImage({
    label: category ? `Components / ${category}` : "Components",
    title: component?.title ?? "Components",
    description: component?.description ?? "Lab experiments rebuilt for real interfaces.",
  });
}
