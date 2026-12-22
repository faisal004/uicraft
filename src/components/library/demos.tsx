"use client";

import { useState, type ReactNode } from "react";

import { BlobCarousel } from "@/components/library/blob-carousel";
import { BlobMorphCarousel } from "@/components/library/blob-morph-carousel";
import { CardForm } from "@/components/library/card-form";
import { ClawFooter } from "@/components/library/claw-footer";
import { FlagSelect } from "@/components/library/flag-select";
import { FoldGallery } from "@/components/library/fold-gallery";
import { ParticleText } from "@/components/library/particle-text";
import { SilhouetteCarousel } from "@/components/library/silhouette-carousel";
import { RangeControl } from "@/components/mdx/craft-controls";
import { cn } from "@/lib/utils";

const countries = [
  { value: "in", label: "India", flag: "/flags/in.svg", hint: "+91" },
  { value: "jp", label: "Japan", flag: "/flags/jp.svg", hint: "+81" },
  { value: "gb", label: "United Kingdom", flag: "/flags/gb.svg", hint: "+44" },
  { value: "us", label: "United States", flag: "/flags/us.svg", hint: "+1" },
  { value: "fr", label: "France", flag: "/flags/fr.svg", hint: "+33" },
  { value: "de", label: "Germany", flag: "/flags/de.svg", hint: "+49" },
  { value: "it", label: "Italy", flag: "/flags/it.svg", hint: "+39" },
  { value: "ae", label: "United Arab Emirates", flag: "/flags/ae.svg", hint: "+971" },
];

const currencies = [
  { value: "INR", label: "Indian rupee", flag: "/flags/in.svg", hint: "₹" },
  { value: "USD", label: "US dollar", flag: "/flags/us.svg", hint: "$" },
  { value: "EUR", label: "Euro", flag: "/flags/eu.svg", hint: "€" },
  { value: "GBP", label: "Pound sterling", flag: "/flags/gb.svg", hint: "£" },
  { value: "JPY", label: "Japanese yen", flag: "/flags/jp.svg", hint: "¥" },
  { value: "AED", label: "UAE dirham", flag: "/flags/ae.svg", hint: "AED" },
];

const languages = [
  { value: "en", label: "English", flag: "/flags/gb.svg", hint: "EN" },
  { value: "hi", label: "हिन्दी", flag: "/flags/in.svg", hint: "HI" },
  { value: "fr", label: "Français", flag: "/flags/fr.svg", hint: "FR" },
  { value: "de", label: "Deutsch", flag: "/flags/de.svg", hint: "DE" },
  { value: "it", label: "Italiano", flag: "/flags/it.svg", hint: "IT" },
  { value: "ja", label: "日本語", flag: "/flags/jp.svg", hint: "JA" },
];

const photos = [
  { src: "/assets/paper-transitions/namib.jpg", alt: "Rust-colored dunes of the Namib Sand Sea" },
  { src: "/assets/paper-transitions/bahamas.jpg", alt: "Turquoise tidal flats near Long Island, Bahamas" },
  { src: "/assets/green-carousel/lime.jpg", alt: "Limes" },
];

const footerColumns = [
  {
    title: "Library",
    links: [
      { label: "Components", href: "/components" },
      { label: "Lab", href: "/craft" },
    ],
  },
  {
    title: "Elsewhere",
    links: [
      { label: "GitHub", href: "https://github.com/faisal004/uicraft" },
      { label: "RSS", href: "/feed.xml" },
    ],
  },
];

function Demo({
  children,
  controls,
  className,
}: {
  children: ReactNode;
  controls?: ReactNode;
  className?: string;
}) {
  return (
    <div className="craft-bleed not-prose">
      <div className={cn("grid min-h-80 place-items-center p-6 sm:p-10", className)}>{children}</div>
      {controls ? (
        <div className="grid gap-3 border-t border-foreground/10 p-3 sm:grid-cols-3">{controls}</div>
      ) : null}
    </div>
  );
}

function Example({ children }: { children: ReactNode }) {
  return (
    <div className="not-prose mt-6 grid min-h-56 place-items-center overflow-hidden border border-foreground/10 bg-(--craft-surface) p-6 sm:p-10">
      {children}
    </div>
  );
}

function FlagSelectDemo() {
  const [columns, setColumns] = useState(12);
  const [wave, setWave] = useState(1.5);
  const [speed, setSpeed] = useState(450);

  return (
    <Demo
      controls={
        <>
          <RangeControl label="Columns" value={columns} min={4} max={24} step={4} onChange={setColumns} />
          <RangeControl label="Wave" value={wave} min={0} max={4} step={0.5} unit="px" decimals={1} onChange={setWave} />
          <RangeControl label="Speed" value={speed} min={200} max={900} step={50} unit="ms" onChange={setSpeed} />
        </>
      }
    >
      <FlagSelect
        label="Country"
        options={countries}
        defaultValue="in"
        columns={columns}
        wave={wave}
        speed={speed}
      />
    </Demo>
  );
}

export function FlagCurrencyExample() {
  const [currency, setCurrency] = useState("INR");
  const [amount, setAmount] = useState("2500");

  return (
    <Example>
      <div className="flex w-full max-w-md gap-2">
        <input
          aria-label="Amount"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <FlagSelect
          label="Currency"
          options={currencies}
          value={currency}
          onValueChange={setCurrency}
          className="w-48"
        />
      </div>
    </Example>
  );
}

export function FlagLanguageExample() {
  return (
    <Example>
      <FlagSelect label="Language" options={languages} defaultValue="en" className="w-44" />
    </Example>
  );
}

const cardThemes = [
  { name: "Indigo", issuer: "Northwind", from: "#16205a", to: "#5a3fd0" },
  { name: "Graphite", issuer: "Harbor", from: "#0c0c0f", to: "#44444d" },
  { name: "Fern", issuer: "Fernhill", from: "#0b3d2f", to: "#3c9e78" },
  { name: "Coral", issuer: "Coralline", from: "#a8384f", to: "#e08a62" },
];

const demoToggle =
  "h-8 rounded-md px-3 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-muted aria-pressed:text-foreground";

function CardFormDemo() {
  const [theme, setTheme] = useState(cardThemes[0]);
  const [declined, setDeclined] = useState(false);
  const [run, setRun] = useState(0);

  return (
    <div className="craft-bleed not-prose">
      <div className="grid place-items-center p-5 sm:p-10">
        <CardForm
          key={run}
          submitLabel="Pay $48.00"
          successMessage="Demo payment complete. Nothing was charged."
          issuer={theme.issuer}
          from={theme.from}
          to={theme.to}
          onSubmit={async () => {
            await new Promise((resolve) => setTimeout(resolve, 2200));
            if (declined) throw new Error("Your card was declined. Try another card.");
          }}
        />
        <p className="mt-3 max-w-sm text-center text-xs leading-5 text-muted-foreground">
          Nothing you type leaves this page. Try the test number 4242 4242 4242 4242 with any
          future date.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-foreground/10 p-3">
        <div role="group" aria-label="Card color" className="flex flex-wrap gap-1">
          {cardThemes.map((item) => (
            <button
              key={item.name}
              type="button"
              aria-pressed={item === theme}
              onClick={() => setTheme(item)}
              className={demoToggle}
            >
              {item.name}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            aria-pressed={declined}
            onClick={() => setDeclined((value) => !value)}
            className={demoToggle}
          >
            Decline payment
          </button>
          <button type="button" onClick={() => setRun((value) => value + 1)} className={demoToggle}>
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}

function FoldGalleryDemo() {
  const [folds, setFolds] = useState(6);
  const [duration, setDuration] = useState(1200);
  const [shade, setShade] = useState(0.5);

  return (
    <Demo
      controls={
        <>
          <RangeControl label="Folds" value={folds} min={2} max={14} step={2} onChange={setFolds} />
          <RangeControl label="Duration" value={duration} min={500} max={2500} step={100} unit="ms" onChange={setDuration} />
          <RangeControl label="Shade" value={shade} min={0} max={1} step={0.1} decimals={1} onChange={setShade} />
        </>
      }
    >
      <FoldGallery images={photos} folds={folds} duration={duration} shade={shade} className="max-w-lg" />
    </Demo>
  );
}

export function FoldControlledExample() {
  const [index, setIndex] = useState(0);
  const names = ["Namib", "Bahamas", "Limes"];

  return (
    <Example>
      <div className="w-full max-w-md">
        <FoldGallery images={photos} index={index} onIndexChange={setIndex} direction="vertical" />
        <div className="mt-3 flex justify-center gap-1.5">
          {names.map((name, item) => (
            <button
              key={name}
              type="button"
              aria-pressed={item === index}
              onClick={() => setIndex(item)}
              className="h-8 rounded-md px-3 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-muted aria-pressed:text-foreground"
            >
              {name}
            </button>
          ))}
        </div>
      </div>
    </Example>
  );
}

const greens = [
  { src: "/assets/green-carousel/balloons.jpg", alt: "Green heart-shaped balloons floating on a white background", hue: 100, swatch: "#4f9a3e" },
  { src: "/assets/green-carousel/matcha.jpg", alt: "A heap of bright green matcha powder on white", hue: 100, swatch: "#9cc43a" },
  { src: "/assets/green-carousel/lime.jpg", alt: "A single lime against an orange background", hue: 100, swatch: "#6dbb2f" },
  { src: "/assets/green-carousel/pea-soup.jpg", alt: "A bowl of green pea soup with scattered peas and leaves", hue: 100, swatch: "#3f7f2a" },
];

const objects = [
  { src: "/assets/blob-morph/green-hat.jpg", alt: "A person in a lime green bucket hat, seen from behind", hue: 80, swatch: "#8cc43c" },
  { src: "/assets/blob-morph/red-apple.jpg", alt: "A shiny red apple floating on a white background", hue: 0, hueRange: 24, swatch: "#e0524b" },
  { src: "/assets/blob-morph/lemon.jpg", alt: "A yellow lemon hanging from a leafy branch against a pink wall", hue: 52, hueRange: 14, swatch: "#f2c81e" },
  { src: "/assets/blob-morph/blue-sneaker.jpg", alt: "A foot in a light blue running shoe on a grey background", hue: 200, swatch: "#6fb3dc" },
  { src: "/assets/blob-morph/orange.jpg", alt: "A single orange on a white background", hue: 30, hueRange: 16, swatch: "#f08a1c" },
];

const subjects = [
  { name: "street-walker", alt: "A young man in a white T-shirt walking down a sunny street" },
  { name: "wall-cat", alt: "A black and white cat lying in front of a blue and yellow wall" },
  { name: "skateboarder", alt: "A skateboarder mid-jump on a sunny street" },
  { name: "street-dog", alt: "A tan dog sitting alert on a city street" },
  { name: "guitarist", alt: "A woman playing an acoustic guitar beside a stream" },
  { name: "motorcycle", alt: "A silver sports motorcycle parked on a city street" },
].map(({ name, alt }) => ({
  src: `/assets/silhouette-morph/${name}.webp`,
  mask: `/assets/silhouette-morph/${name}-mask.png`,
  alt,
}));

const reveals = ["blob", "dots", "fade"] as const;

function BlobCarouselDemo() {
  const [reveal, setReveal] = useState<(typeof reveals)[number]>("blob");
  const [blobSize, setBlobSize] = useState(0.1);
  const [hop, setHop] = useState(0.22);

  return (
    <Demo
      className="block p-0 sm:p-0"
      controls={
        <>
          <div role="group" aria-label="Reveal" className="flex items-center gap-1">
            {reveals.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={name === reveal}
                onClick={() => setReveal(name)}
                className={cn(demoToggle, "capitalize")}
              >
                {name}
              </button>
            ))}
          </div>
          <RangeControl label="Blob size" value={blobSize} min={0.04} max={0.24} step={0.02} decimals={2} onChange={setBlobSize} />
          <RangeControl label="Hop" value={hop} min={0} max={0.5} step={0.02} decimals={2} onChange={setHop} />
        </>
      }
    >
      <BlobCarousel slides={greens} label="Green photos" reveal={reveal} blobSize={blobSize} hop={hop} />
    </Demo>
  );
}

export function BlobAnyColorExample() {
  return (
    <div className="not-prose mt-6 overflow-hidden border border-foreground/10 bg-(--craft-surface)">
      <BlobCarousel
        slides={objects.map(({ src, alt }) => ({ src, alt }))}
        label="Colorful photos"
        reveal="dots"
        className="h-[28rem]"
      />
    </div>
  );
}

function BlobMorphCarouselDemo() {
  const [hop, setHop] = useState(0.12);
  const [swirl, setSwirl] = useState(0.5);
  const [speed, setSpeed] = useState(1);

  return (
    <Demo
      className="block p-0 sm:p-0"
      controls={
        <>
          <RangeControl label="Hop" value={hop} min={0} max={0.4} step={0.02} decimals={2} onChange={setHop} />
          <RangeControl label="Swirl" value={swirl} min={-3} max={3} step={0.5} decimals={1} onChange={setSwirl} />
          <RangeControl label="Speed" value={speed} min={0.2} max={2} step={0.1} unit="×" decimals={1} onChange={setSpeed} />
        </>
      }
    >
      <BlobMorphCarousel slides={objects} label="Colorful photos" hop={hop} swirl={swirl} speed={speed} />
    </Demo>
  );
}

export function BlobMorphOneColorExample() {
  return (
    <div className="not-prose mt-6 overflow-hidden border border-foreground/10 bg-(--craft-surface)">
      <BlobMorphCarousel
        slides={objects}
        label="Colorful photos, one shape color"
        color="var(--foreground)"
        corner={0.06}
        className="h-[28rem]"
      />
    </div>
  );
}

function SilhouetteCarouselDemo() {
  const [wobble, setWobble] = useState(0.6);
  const [size, setSize] = useState(0.84);
  const [speed, setSpeed] = useState(1);

  return (
    <Demo
      className="block p-0 sm:p-0"
      controls={
        <>
          <RangeControl label="Wobble" value={wobble} min={0} max={1.5} step={0.1} decimals={1} onChange={setWobble} />
          <RangeControl label="Photo size" value={size} min={0.5} max={1} step={0.02} decimals={2} onChange={setSize} />
          <RangeControl label="Speed" value={speed} min={0.2} max={2} step={0.1} unit="×" decimals={1} onChange={setSpeed} />
        </>
      }
    >
      <SilhouetteCarousel slides={subjects} label="Street photos" wobble={wobble} size={size} speed={speed} />
    </Demo>
  );
}

export function SilhouetteTabsExample() {
  const [index, setIndex] = useState(0);
  const names = ["Walker", "Cat", "Skater"];

  return (
    <div className="not-prose mt-6 overflow-hidden border border-foreground/10 bg-(--craft-surface) pb-4">
      <SilhouetteCarousel
        slides={subjects.slice(0, 3)}
        label="Street photos with tabs"
        index={index}
        onIndexChange={setIndex}
        controls={false}
        color="#e4572e"
        className="h-96"
      />
      <div className="flex justify-center gap-1.5">
        {names.map((name, item) => (
          <button
            key={name}
            type="button"
            aria-pressed={item === index}
            onClick={() => setIndex(item)}
            className={demoToggle}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

function ClawFooterDemo() {
  const [letter, setLetter] = useState(3);
  const [speed, setSpeed] = useState(1);
  const word = "UICraft";

  return (
    <Demo
      className="block p-0 sm:p-0"
      controls={
        <>
          <RangeControl label="Letter" value={letter} min={0} max={word.length - 1} step={1} onChange={setLetter} />
          <RangeControl label="Speed" value={speed} min={0.5} max={2} step={0.1} unit="×" decimals={1} onChange={setSpeed} />
        </>
      }
    >
      <ClawFooter key={`${letter}-${speed}`} word={word} letter={letter} speed={speed} columns={footerColumns}>
        Interface experiments, turned into components you can paste.
      </ClawFooter>
    </Demo>
  );
}

export function ClawWordmarkExample() {
  return (
    <div className="not-prose mt-6 overflow-hidden border border-foreground/10">
      <ClawFooter word="goodbye" letter={4} speed={1.3} wordClassName="font-heading font-normal" />
    </div>
  );
}

function ParticleTextDemo() {
  const [gap, setGap] = useState(2);
  const [size, setSize] = useState(1.6);
  const [repel, setRepel] = useState(44);

  return (
    <Demo
      className="overflow-hidden"
      controls={
        <>
          <RangeControl label="Gap" value={gap} min={1} max={5} step={0.5} unit="px" decimals={1} onChange={setGap} />
          <RangeControl label="Dot size" value={size} min={0.8} max={4} step={0.2} unit="px" decimals={1} onChange={setSize} />
          <RangeControl label="Repel" value={repel} min={0} max={90} step={2} unit="px" onChange={setRepel} />
        </>
      }
    >
      <ParticleText
        words={["Design", "Build", "Ship"]}
        gap={gap}
        size={size}
        repel={repel}
        className="text-6xl font-bold tracking-tight sm:text-8xl"
      />
    </Demo>
  );
}

export function ParticleHeadlineExample() {
  return (
    <Example>
      <p className="w-full max-w-sm text-3xl font-semibold tracking-tight sm:text-5xl">
        Make it{" "}
        <ParticleText
          words={["fast", "playful", "yours"]}
          gap={1.5}
          size={1.3}
          scatter={50}
          className="text-(--craft-accent)"
        />
      </p>
    </Example>
  );
}

export const componentDemos: Record<string, React.ComponentType> = {
  "particle-text": ParticleTextDemo,
  "flag-select": FlagSelectDemo,
  "card-form": CardFormDemo,
  "fold-gallery": FoldGalleryDemo,
  "blob-carousel": BlobCarouselDemo,
  "blob-morph-carousel": BlobMorphCarouselDemo,
  "silhouette-carousel": SilhouetteCarouselDemo,
  "claw-footer": ClawFooterDemo,
};

export function ComponentDemo({ slug }: { slug: string }) {
  const Preview = componentDemos[slug];
  return Preview ? <Preview /> : null;
}

/** The components at the size they take on the landing page's workbench. */
export function ComponentBench({ slug }: { slug: string }) {
  switch (slug) {
    case "particle-text":
      return <ParticleText words={["Design", "Build", "Ship"]} className="text-6xl font-bold tracking-tight sm:text-8xl" />;
    case "flag-select":
      return <FlagSelect label="Country" options={countries} defaultValue="in" className="w-72 max-w-full" />;
    case "card-form":
      return (
        <CardForm
          submitLabel="Pay $48.00"
          successMessage="Demo payment complete. Nothing was charged."
          className="max-w-80"
          onSubmit={() => new Promise((resolve) => setTimeout(resolve, 2200))}
        />
      );
    case "fold-gallery":
      return <FoldGallery images={photos} className="max-w-lg" />;
    case "blob-carousel":
      return <BlobCarousel slides={greens} label="Green photos" className="h-full" />;
    case "blob-morph-carousel":
      return <BlobMorphCarousel slides={objects} label="Colorful photos" className="h-full" />;
    case "silhouette-carousel":
      return <SilhouetteCarousel slides={subjects} label="Street photos" className="h-full" />;
    case "claw-footer":
      return (
        <ClawFooter word="UICraft" letter={3} columns={footerColumns}>
          Interface experiments, turned into components you can paste.
        </ClawFooter>
      );
    default:
      return null;
  }
}

export function ComponentThumbnail({ slug }: { slug: string }) {
  if (slug === "particle-text") {
    return <ParticleText words={["Design", "Build", "Ship"]} className="text-5xl font-bold" />;
  }
  if (slug === "flag-select") {
    return <FlagSelect options={countries} defaultValue="in" label="Country" />;
  }
  if (slug === "card-form") {
    return (
      <div inert className="h-full w-64 overflow-hidden">
        <CardForm onSubmit={() => undefined} />
      </div>
    );
  }
  if (slug === "fold-gallery") {
    return <FoldGallery images={photos} className="max-w-72" />;
  }
  if (slug === "blob-carousel") {
    return (
      <div inert className="size-full">
        <BlobCarousel slides={greens} controls={false} autoplay={4000} className="h-full" />
      </div>
    );
  }
  if (slug === "blob-morph-carousel") {
    return (
      <div inert className="size-full">
        <BlobMorphCarousel slides={objects} controls={false} autoplay={3600} className="h-full" />
      </div>
    );
  }
  if (slug === "silhouette-carousel") {
    return (
      <div inert className="size-full">
        <SilhouetteCarousel slides={subjects} controls={false} autoplay={4800} className="h-full" />
      </div>
    );
  }
  if (slug === "claw-footer") {
    return <ClawFooter word="UICraft" letter={3} className="bg-transparent" />;
  }
  return null;
}
