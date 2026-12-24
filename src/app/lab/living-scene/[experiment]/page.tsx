import Link from "next/link";
import { notFound } from "next/navigation";

import { ExperimentLoader } from "../experiment-loader";
import { experiments, findExperiment, tiers } from "../registry";

export function generateStaticParams() {
  return experiments.map((experiment) => ({ experiment: experiment.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ experiment: string }> }) {
  const { experiment: slug } = await params;
  const experiment = findExperiment(slug);
  return { title: experiment ? `${experiment.title} · Living Scene CTA` : "Living Scene CTA" };
}

export default async function ExperimentPage({ params }: { params: Promise<{ experiment: string }> }) {
  const { experiment: slug } = await params;
  const experiment = findExperiment(slug);
  if (!experiment) notFound();

  const index = experiments.indexOf(experiment);
  const previous = experiments[index - 1];
  const next = experiments[index + 1];

  return (
    <main className="mx-auto max-w-6xl px-5 pt-6 pb-16 sm:px-8">
      <nav aria-label="Experiments" className="-mx-5 mb-8 overflow-x-auto px-5 sm:-mx-8 sm:px-8">
        <ol className="flex min-w-max items-center gap-1.5 text-sm">
          <li>
            <Link href="/lab/living-scene" className="mr-2 rounded-full px-3 py-1.5 text-white/60 hover:text-white">
              All
            </Link>
          </li>
          {experiments.map((item) => (
            <li key={item.slug}>
              <Link
                href={`/lab/living-scene/${item.slug}`}
                aria-current={item.slug === slug ? "page" : undefined}
                title={item.title}
                className="block rounded-full border border-white/10 px-3 py-1.5 font-mono text-xs text-white/60 transition-colors hover:border-white/30 hover:text-white aria-[current=page]:border-[#ffd58a] aria-[current=page]:bg-[#ffd58a] aria-[current=page]:text-[#2a1a06]"
              >
                {String(item.number).padStart(2, "0")}
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-medium tracking-[0.16em] text-white/45 uppercase">
            {tiers[experiment.tier].label} · {String(experiment.number).padStart(2, "0")}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{experiment.title}</h1>
          <p className="mt-2 max-w-xl text-[15px] text-white/60">{experiment.summary}</p>
        </div>
        <p className="text-xs text-white/40">Hover or focus the CTA · press and hold to charge · release to fire</p>
      </header>

      <ExperimentLoader slug={experiment.slug} />

      <footer className="mt-8 flex justify-between gap-4 text-sm">
        {previous ? (
          <Link href={`/lab/living-scene/${previous.slug}`} className="text-white/60 hover:text-white">
            ← {previous.title}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={`/lab/living-scene/${next.slug}`} className="text-white/60 hover:text-white">
            {next.title} →
          </Link>
        ) : null}
      </footer>
    </main>
  );
}
