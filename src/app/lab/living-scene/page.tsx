import Link from "next/link";

import { experiments, tiers, type ExperimentTier } from "./registry";

const tierOrder: ExperimentTier[] = ["css", "depth", "story"];

const tileTone: Record<ExperimentTier, string> = {
  css: "from-[#1b2340] to-[#3a2a2a]",
  depth: "from-[#0e1630] to-[#122a2a]",
  story: "from-[#2a2238] to-[#3b2f1e]",
};

export default function LivingSceneIndex() {
  return (
    <main className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
      <header className="mb-12 max-w-2xl">
        <p className="mb-3 text-xs font-medium tracking-[0.16em] text-white/50 uppercase">Lab</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Living Scene CTA</h1>
        <p className="mt-4 text-[15px] leading-relaxed text-white/65">
          A CTA that changes the world inside the picture, and the change matches what the copy promises.
          Every experiment shares one state machine: idle, hover (or keyboard focus), press and hold, and
          click.
        </p>
      </header>

      {tierOrder.map((tier) => (
        <section key={tier} className="mb-14">
          <div className="mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 className="text-lg font-semibold">{tiers[tier].label}</h2>
            <p className="text-sm text-white/50">{tiers[tier].note}</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {experiments
              .filter((experiment) => experiment.tier === tier)
              .map((experiment) => (
                <li key={experiment.slug}>
                  <Link
                    href={`/lab/living-scene/${experiment.slug}`}
                    className="group block overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] transition-colors hover:border-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd58a]"
                  >
                    <div className={`relative aspect-video bg-gradient-to-br ${tileTone[tier]}`}>
                      {tier !== "story" ? (
                        <img
                          src={experiment.number === 1 ? "/scenes/lighthouse/lit.jpg" : "/scenes/lighthouse/base.jpg"}
                          alt=""
                          className="absolute inset-0 h-full w-full object-cover opacity-80 transition-opacity group-hover:opacity-100"
                        />
                      ) : null}
                      <span className="absolute top-3 left-3 rounded-full bg-black/45 px-2.5 py-1 font-mono text-xs backdrop-blur">
                        {String(experiment.number).padStart(2, "0")}
                      </span>
                      {experiment.status !== "prototype" ? (
                        <span className="absolute top-3 right-3 rounded-full bg-[#ffd58a] px-2.5 py-1 text-[11px] font-semibold text-[#2a1a06]">
                          {experiment.status}
                        </span>
                      ) : null}
                    </div>
                    <div className="p-4">
                      <h3 className="font-medium">{experiment.title}</h3>
                      <p className="mt-1 text-sm leading-snug text-white/55">{experiment.summary}</p>
                    </div>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
