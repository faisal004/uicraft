import type { Form } from "./inflate";

export const solidStyles = [
  { value: "puffy", label: "Puffy", form: "puffy" },
  { value: "glass", label: "Glass", form: "puffy" },
  { value: "chrome", label: "Chrome", form: "puffy" },
  { value: "fuzzy", label: "Fuzzy", form: "puffy" },
  { value: "pearl", label: "Pearl", form: "puffy" },
  { value: "toon", label: "Toon", form: "puffy" },
  { value: "blocks", label: "Blocks", form: "blocks" },
  { value: "tubes", label: "Tubes", form: "tubes" },
] as const satisfies { value: string; label: string; form: Form }[];

export const flatStyles = [
  { value: "sticker", label: "Sticker" },
  { value: "paper", label: "Paper" },
  { value: "sketch", label: "Sketch" },
  { value: "print", label: "Print" },
  { value: "patch", label: "Patch" },
  { value: "pixel", label: "Pixel" },
  { value: "neon", label: "Neon" },
  { value: "blueprint", label: "Blueprint" },
  { value: "paint", label: "Paint" },
  { value: "stained", label: "Stained" },
  { value: "lights", label: "Lights" },
  { value: "stamp", label: "Stamp" },
] as const;

export type FlatStyle = (typeof flatStyles)[number]["value"];
export type IconStyle = (typeof solidStyles)[number]["value"] | FlatStyle;

export const isFlat = (style: IconStyle): style is FlatStyle => flatStyles.some(({ value }) => value === style);
