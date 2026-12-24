export type ExperimentTier = "css" | "depth" | "story";

export type Experiment = {
  slug: string;
  number: number;
  title: string;
  tier: ExperimentTier;
  summary: string;
  status: "reference" | "polished" | "prototype";
};

export const tiers: Record<ExperimentTier, { label: string; note: string }> = {
  css: { label: "A · CSS", note: "Layer effects in CSS. JS only runs the shared state machine." },
  depth: { label: "B · Depth map", note: "WebGL shaders reading depth.png. Lazy-loaded, CSS fallback." },
  story: { label: "C · Story", note: "The scene acts out what the CTA does." },
};

export const experiments: Experiment[] = [
  {
    slug: "lighthouse-beacon",
    number: 1,
    title: "Lighthouse beacon",
    tier: "css",
    summary: "Lamp flickers on, a conic beam sweeps the sky, the scene crossfades to lit.",
    status: "reference",
  },
  {
    slug: "day-to-night",
    number: 2,
    title: "Day to night",
    tier: "css",
    summary: "The sky drifts to dusk, windows light one by one, stars fade in.",
    status: "prototype",
  },
  {
    slug: "weather-clear",
    number: 3,
    title: "Weather clear",
    tier: "css",
    summary: "The CTA clears the fog, stops the rain and parts the clouds.",
    status: "prototype",
  },
  {
    slug: "seasons",
    number: 4,
    title: "Seasons",
    tier: "css",
    summary: "Hold to press: a bare tree blooms as long as you hold.",
    status: "prototype",
  },
  {
    slug: "flashlight",
    number: 5,
    title: "Flashlight",
    tier: "depth",
    summary: "The cursor is a torch. Near objects catch the light, the background stays dark.",
    status: "polished",
  },
  {
    slug: "lamp-relight",
    number: 6,
    title: "Lamp relighting",
    tier: "depth",
    summary: "A point light at the lamp. The beam lands on the cliff and the grass.",
    status: "polished",
  },
  {
    slug: "focus-pull",
    number: 7,
    title: "Focus pull",
    tier: "depth",
    summary: "Hover racks focus to the lighthouse and blurs every other depth plane.",
    status: "prototype",
  },
  {
    slug: "depth-fog",
    number: 8,
    title: "Depth fog",
    tier: "depth",
    summary: "Fog fills the far layers. The cursor pushes it back.",
    status: "prototype",
  },
  {
    slug: "parallax-relight",
    number: 9,
    title: "Parallax + relight",
    tier: "depth",
    summary: "Depth-displaced 3D tilt with the light pinned inside the scene.",
    status: "prototype",
  },
  {
    slug: "water-ripples",
    number: 10,
    title: "Water ripples",
    tier: "depth",
    summary: "Ripples spread from the cursor across the sea, and the reflections follow.",
    status: "prototype",
  },
  {
    slug: "download",
    number: 11,
    title: "Download",
    tier: "story",
    summary: "A cargo ship sounds its horn and sails out of frame.",
    status: "prototype",
  },
  {
    slug: "subscribe",
    number: 12,
    title: "Subscribe",
    tier: "story",
    summary: "The mailbox flag goes up and a bird flies off with the news.",
    status: "prototype",
  },
  {
    slug: "book-a-call",
    number: 13,
    title: "Book a call",
    tier: "story",
    summary: "A phone booth lights up and rings.",
    status: "prototype",
  },
  {
    slug: "plant",
    number: 14,
    title: "Plant / donate",
    tier: "story",
    summary: "A sapling pushes up on hover and grows into a tree.",
    status: "prototype",
  },
  {
    slug: "deploy",
    number: 15,
    title: "Deploy",
    tier: "story",
    summary: "Exhaust builds on hover, the rocket lifts off on click.",
    status: "prototype",
  },
];

export function findExperiment(slug: string) {
  return experiments.find((experiment) => experiment.slug === slug);
}
