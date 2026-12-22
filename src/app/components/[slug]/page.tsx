import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { JsonLd } from "@/components/json-ld";
import { ComponentDemo } from "@/components/library/demos";
import { CraftBlock } from "@/components/mdx/craft-block";
import { BODY_GRID, renderMdx } from "@/components/mdx/mdx-page";
import { PageToc } from "@/components/mdx/page-toc";
import { ShareButton } from "@/components/share-button";
import { SupportCta, SupportLinks } from "@/components/support-cta";
import { componentCategories } from "@/lib/component-categories";
import { getContentBySlug } from "@/lib/content";
import { splitCraftSections, type TocItem } from "@/lib/craft-sections";
import { getComponent, getComponents, type ComponentProp } from "@/lib/library";
import { author, siteConfig, siteUrl } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return getComponents().map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const component = getComponent((await params).slug);
  if (!component) return {};

  const title = `${component.title} React component`;

  return {
    title,
    description: component.description,
    alternates: { canonical: component.href },
    openGraph: {
      type: "article",
      url: component.href,
      siteName: siteConfig.name,
      title: `${title} | UICraft`,
      description: component.description,
      images: ["/opengraph-image"],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | UICraft`,
      description: component.description,
      images: ["/twitter-image"],
    },
  };
}

export default async function ComponentPage({ params }: Props) {
  const component = getComponent((await params).slug);
  if (!component) notFound();

  const category = componentCategories.find((item) => item.slug === component.category);
  const lab = component.lab ? getContentBySlug(component.lab) : undefined;
  const url = new URL(component.href, siteUrl).href;
  const toc: TocItem[] = [
    { id: "demo", title: "Demo", depth: 2 },
    { id: "installation", title: "Installation", depth: 2 },
    ...splitCraftSections(component.body).toc,
    { id: "props", title: "Props", depth: 2 },
  ];
  const fence = (lang: string, code: string, title?: string) =>
    renderMdx(`\`\`\`${lang}${title ? ` title="${title}"` : ""}\n${code}\n\`\`\``);

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "SoftwareSourceCode",
          name: component.title,
          description: component.description,
          url,
          programmingLanguage: "TypeScript",
          runtimePlatform: "React",
          author,
        }}
      />
      <header className="border-b border-foreground/10 px-4 py-6 sm:px-8 lg:px-12">
        <div className={BODY_GRID}>
          <div className="mx-auto flex w-full max-w-5xl min-w-0 items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs text-foreground/55">
                <Link href="/components" className="hover:text-(--craft-accent)">
                  Components
                </Link>{" "}
                <span aria-hidden="true">/</span> {category?.title}
              </p>
              <h1 className="font-heading mt-2 text-balance text-2xl leading-tight tracking-tight sm:text-3xl">
                {component.title}
              </h1>
              <p className="mt-1.5 max-w-2xl text-pretty text-sm leading-6 text-(--craft-muted)">
                {component.description}
              </p>
            </div>
            <ShareButton path={component.href} />
          </div>
        </div>
      </header>

      <div className="min-w-0 px-4 py-10 sm:px-8 sm:py-12 lg:px-12">
        <div className={BODY_GRID}>
          <article className="mx-auto w-full max-w-5xl min-w-0 pb-24 [&>:first-child]:mt-0">
            <CraftBlock
              framed={false}
              preview={<ComponentDemo slug={component.slug} />}
              code={fence("tsx", component.source, `components/${component.slug}.tsx`)}
            />

            {renderMdx("## Installation")}
            {component.dependencies.length > 0 ? (
              <>
                {renderMdx("Install the packages it imports:")}
                {fence("bash", `npm install ${component.dependencies.join(" ")}`)}
              </>
            ) : null}
            {renderMdx(
              `Copy the **Code** tab into \`components/${component.slug}.tsx\`. It uses Tailwind CSS v4 with the shadcn/ui color names, and the \`cn\` helper from \`@/lib/utils\` that every shadcn/ui project has.`,
            )}
            {component.assets.length > 0 ? (
              <>
                {renderMdx("The demo uses these files. Download them, or point the props at your own:")}
                <ul className="mt-4 flex flex-wrap gap-2">
                  {component.assets.map((asset) => (
                    <li key={asset.href}>
                      <a
                        href={asset.href}
                        download
                        className="inline-flex h-8 items-center border border-foreground/10 px-2.5 font-mono text-xs text-foreground/70 hover:border-(--craft-accent) hover:text-(--craft-accent)"
                      >
                        {asset.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}

            {renderMdx(component.body)}

            {renderMdx("## Props")}
            <PropsTable props={component.props} />

            {lab
              ? renderMdx(
                  `This component started in the lab as [${lab.title}](${lab.howItWorksHref ?? lab.href}).`,
                )
              : null}
            <SupportCta />
          </article>

          <aside className="hidden xl:block">
            <div className="sticky top-24">
              <PageToc items={toc} />
              <SupportLinks />
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function PropsTable({ props }: { props: ComponentProp[] }) {
  return (
    <div className="mt-6 overflow-x-auto border border-foreground/10">
      <table className="w-full min-w-xl text-left text-sm">
        <thead className="bg-(--craft-muted-surface) text-xs text-foreground/60">
          <tr>
            <th scope="col" className="px-4 py-2.5 font-medium">Prop</th>
            <th scope="col" className="px-4 py-2.5 font-medium">Type</th>
            <th scope="col" className="px-4 py-2.5 font-medium">Default</th>
            <th scope="col" className="px-4 py-2.5 font-medium">What it does</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-foreground/10 align-top">
          {props.map((prop) => (
            <tr key={prop.name}>
              <th scope="row" className="px-4 py-3 font-mono text-xs font-medium whitespace-nowrap">
                {prop.name}
              </th>
              <td className="px-4 py-3 font-mono text-xs text-(--craft-muted)">{prop.type}</td>
              <td className="px-4 py-3 font-mono text-xs whitespace-nowrap text-(--craft-muted)">
                {prop.default ?? "–"}
              </td>
              <td className="px-4 py-3 leading-6 text-(--craft-muted)">{prop.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
