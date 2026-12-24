export type ComponentCategory = {
  slug: string;
  title: string;
};

/** What a component is for. The sidebar and index list them in this order and skip empty ones. */
export const componentCategories: ComponentCategory[] = [
  { slug: "text", title: "Text" },
  { slug: "buttons", title: "Buttons" },
  { slug: "inputs", title: "Inputs & Forms" },
  { slug: "cards", title: "Cards & Payments" },
  { slug: "profiles", title: "Profiles & Avatars" },
  { slug: "overlays", title: "Dialogs & Overlays" },
  { slug: "navigation", title: "Tabs & Navigation" },
  { slug: "carousels", title: "Carousels" },
  { slug: "media", title: "Media" },
  { slug: "backgrounds", title: "Backgrounds & Effects" },
  { slug: "cta", title: "Calls to Action" },
  { slug: "sections", title: "Footers & Sections" },
];
