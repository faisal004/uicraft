export type SceneLight = {
  x: number;
  y: number;
  color: string;
  radius: number;
};

export type SceneImages = {
  base: string;
  lit: string;
  depth?: string;
};

export type SceneConfig = {
  images?: SceneImages;
  lights: SceneLight[];
  eyebrow: string;
  headline: string;
  body: string;
  cta: string;
  doneLabel: string;
  toast: string;
  sky: string;
};

const lighthouseCopy = {
  eyebrow: "Night watch fund",
  headline: "Every case starts with someone asking.",
  body: "Your gift keeps a light on for them.",
  cta: "Give now",
  doneLabel: "Light's on",
  toast: "Light's on. Thank you.",
};

export type SceneId =
  | "lighthouse"
  | "town"
  | "valley"
  | "orchard"
  | "harbor"
  | "mailbox"
  | "booth"
  | "sapling"
  | "launchpad";

export const scenes: Record<SceneId, SceneConfig> = {
  lighthouse: {
    ...lighthouseCopy,
    images: {
      base: "/scenes/lighthouse/base.jpg",
      lit: "/scenes/lighthouse/lit.jpg",
      depth: "/scenes/lighthouse/depth.png",
    },
    lights: [
      { x: 0.74, y: 0.205, color: "#ffd58a", radius: 0.34 },
      { x: 0.823, y: 0.512, color: "#ffb860", radius: 0.05 },
      { x: 0.863, y: 0.512, color: "#ffb860", radius: 0.05 },
    ],
    sky: "#0b1026",
  },
  town: {
    ...lighthouseCopy,
    lights: [],
    sky: "#1b2a4a",
  },
  valley: {
    ...lighthouseCopy,
    headline: "Every case starts in the fog.",
    body: "Your gift helps someone see the way through.",
    doneLabel: "Skies clear",
    toast: "The fog's lifting. Thank you.",
    lights: [],
    sky: "#8aa0b4",
  },
  orchard: {
    ...lighthouseCopy,
    headline: "Every case starts in winter.",
    body: "Hold to give, and watch what grows from it.",
    cta: "Hold to give",
    doneLabel: "In bloom",
    toast: "It's in bloom. Thank you.",
    lights: [],
    sky: "#c9d6e2",
  },
  harbor: {
    eyebrow: "Desktop app",
    headline: "Ship it to every device.",
    body: "The desktop app is ready when you are.",
    cta: "Download",
    doneLabel: "Downloading",
    toast: "Cargo's away. Check your downloads.",
    lights: [],
    sky: "#f3c9a0",
  },
  mailbox: {
    eyebrow: "Newsletter",
    headline: "One letter a month. Nothing else.",
    body: "Notes on craft, sent when there's something worth sending.",
    cta: "Subscribe",
    doneLabel: "Subscribed",
    toast: "You're on the list.",
    lights: [],
    sky: "#cfe3ef",
  },
  booth: {
    eyebrow: "Office hours",
    headline: "Talk it through with a human.",
    body: "Twenty minutes, no slides.",
    cta: "Book a call",
    doneLabel: "Booked",
    toast: "Ring ring. See you soon.",
    lights: [],
    sky: "#1a1730",
  },
  sapling: {
    eyebrow: "One tree fund",
    headline: "Plant one. Watch it grow.",
    body: "Every gift plants a tree where it's needed most.",
    cta: "Plant a tree",
    doneLabel: "Planted",
    toast: "Your tree is in the ground.",
    lights: [],
    sky: "#dfeccf",
  },
  launchpad: {
    eyebrow: "Deploys",
    headline: "From main to the world.",
    body: "Push once. We handle the rest.",
    cta: "Deploy",
    doneLabel: "Live",
    toast: "Lift-off. You're live.",
    lights: [],
    sky: "#0d1424",
  },
};
