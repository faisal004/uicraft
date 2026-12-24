"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowRight, ArrowUpRight, CalendarDays, Check, ImageIcon, ListTodo, Mail, NotebookPen, PhoneCall, Play, Plus, Rocket, Shapes, SkipBack, SkipForward, Trash2 } from "lucide-react";

import { AddToCart, CartButton } from "@/components/library/add-to-cart";
import { AvatarGroup } from "@/components/library/avatar-group";
import { BlobCarousel } from "@/components/library/blob-carousel";
import { BlobMorphCarousel } from "@/components/library/blob-morph-carousel";
import { CardForm } from "@/components/library/card-form";
import { CheckoutForm } from "@/components/library/checkout-form";
import { BurrowFooter } from "@/components/library/burrow-footer";
import { ClawFooter } from "@/components/library/claw-footer";
import { GiantFooter } from "@/components/library/giant-footer";
import { LighthouseCta } from "@/components/library/lighthouse-cta";
import { OctopusCta } from "@/components/library/octopus-cta";
import { SleepyDogCta } from "@/components/library/sleepy-dog-cta";
import { CouponTicket } from "@/components/library/coupon-ticket";
import { FilmBurnCarousel } from "@/components/library/film-burn-carousel";
import { PageTurnCarousel } from "@/components/library/page-turn-carousel";
import { GlassWipeCarousel } from "@/components/library/glass-wipe-carousel";
import { CardFlipCarousel } from "@/components/library/card-flip-carousel";
import { InkCarousel } from "@/components/library/ink-carousel";
import { DepthCarousel } from "@/components/library/depth-carousel";
import { DigitTunnel } from "@/components/library/digit-tunnel";
import { FlagSelect } from "@/components/library/flag-select";
import { FoldGallery } from "@/components/library/fold-gallery";
import { GenieDialog } from "@/components/library/genie-dialog";
import { GenieDock } from "@/components/library/genie-dock";
import { GenieGallery } from "@/components/library/genie-gallery";
import { GeniePlayer } from "@/components/library/genie-player";
import { HoldButton } from "@/components/library/hold-button";
import { LockButton } from "@/components/library/lock-button";
import { MetalButton, MetalField, MetalLight } from "@/components/library/metal-button";
import { ParticleText } from "@/components/library/particle-text";
import { GradientAvatar, ProfileCard, type Profile } from "@/components/library/profile-card";
import { RevealButton } from "@/components/library/reveal-button";
import { RollButton } from "@/components/library/roll-button";
import { SignupForm } from "@/components/library/signup-form";
import { SilhouetteCarousel } from "@/components/library/silhouette-carousel";
import { SlideButton } from "@/components/library/slide-button";
import { SplitFlap, SplitFlapBoard, SplitFlapClock, type SplitFlapColumn } from "@/components/library/split-flap";
import { TastefulButton, tastefulButtonClass } from "@/components/library/tasteful-button";
import { TastefulSwitch } from "@/components/library/tasteful-switch";
import { TimezonePicker, timezoneCities } from "@/components/library/timezone-picker";
import { LatteButton } from "@/components/library/latte-button";
import { TubeButton } from "@/components/library/tube-button";
import { TableButton } from "@/components/library/table-button";
import { PressButton } from "@/components/library/press-button";
import { FishingButton } from "@/components/library/fishing-button";
import { TweakAction, TweakChoice, TweakRange, TweakSelect, Tweaks, TweakSwitch } from "@/components/tweaks";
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
  tweaks,
  action,
  className,
}: {
  children: ReactNode;
  tweaks?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className="not-prose grid gap-4">
      <div
        className={cn(
          "grid min-h-80 min-w-0 place-items-center overflow-hidden border border-foreground/10 bg-(--craft-surface) p-6 sm:p-10",
          className,
        )}
      >
        {children}
      </div>
      {tweaks ? <Tweaks action={action}>{tweaks}</Tweaks> : null}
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
      tweaks={
        <>
          <TweakRange label="Columns" value={columns} min={4} max={24} step={4} onChange={setColumns} />
          <TweakRange label="Wave" value={wave} min={0} max={4} step={0.5} unit="px" decimals={1} onChange={setWave} />
          <TweakRange label="Speed" value={speed} min={200} max={900} step={50} unit="ms" onChange={setSpeed} />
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
    <Demo
      className="block p-5 sm:p-10"
      action={<TweakAction onClick={() => setRun((value) => value + 1)}>Reset form</TweakAction>}
      tweaks={
        <>
          <TweakChoice
            label="Card color"
            value={theme.name}
            options={cardThemes.map(({ name }) => name)}
            onChange={(name) => setTheme(cardThemes.find((item) => item.name === name) ?? cardThemes[0])}
          />
          <TweakSwitch label="Decline payment" checked={declined} onChange={setDeclined} />
        </>
      }
    >
      <div className="grid place-items-center">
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
    </Demo>
  );
}

function FoldGalleryDemo() {
  const [folds, setFolds] = useState(6);
  const [duration, setDuration] = useState(1200);
  const [shade, setShade] = useState(0.5);

  return (
    <Demo
      tweaks={
        <>
          <TweakRange label="Folds" value={folds} min={2} max={14} step={2} onChange={setFolds} />
          <TweakRange label="Duration" value={duration} min={500} max={2500} step={100} unit="ms" onChange={setDuration} />
          <TweakRange label="Shade" value={shade} min={0} max={1} step={0.1} decimals={1} onChange={setShade} />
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
      tweaks={
        <>
          <TweakChoice label="Reveal" value={reveal} options={reveals} onChange={setReveal} />
          <TweakRange label="Blob size" value={blobSize} min={0.04} max={0.24} step={0.02} decimals={2} onChange={setBlobSize} />
          <TweakRange label="Hop" value={hop} min={0} max={0.5} step={0.02} decimals={2} onChange={setHop} />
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
      tweaks={
        <>
          <TweakRange label="Hop" value={hop} min={0} max={0.4} step={0.02} decimals={2} onChange={setHop} />
          <TweakRange label="Swirl" value={swirl} min={-3} max={3} step={0.5} decimals={1} onChange={setSwirl} />
          <TweakRange label="Speed" value={speed} min={0.2} max={2} step={0.1} unit="×" decimals={1} onChange={setSpeed} />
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
      tweaks={
        <>
          <TweakRange label="Wobble" value={wobble} min={0} max={1.5} step={0.1} decimals={1} onChange={setWobble} />
          <TweakRange label="Photo size" value={size} min={0.5} max={1} step={0.02} decimals={2} onChange={setSize} />
          <TweakRange label="Speed" value={speed} min={0.2} max={2} step={0.1} unit="×" decimals={1} onChange={setSpeed} />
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

const sceneryAlt: Record<string, string> = {
  "vintage-car": "A cream vintage car parked in front of red desert mountains",
  "misty-forest": "Tall pine trees fading into thick mist",
  "concert-lights": "A concert crowd in front of a stage lit in gold",
  "desert-highway": "An empty highway running straight through a desert",
  "lighthouse-wave": "A huge wave breaking beside a lighthouse",
  "harbour-boats": "A wooden sailing boat moored in a harbour",
  "coast-railway": "A railway line running beside the sea",
  "alpine-peaks": "Snowy mountain peaks under a blue sky",
  "mountain-road": "A road through the mountains",
  "tokyo-neon": "A wet city street at night under neon signs",
  "neon-portrait": "A woman lit in red in front of green lights",
  "sunset-surfer": "A surfer on a wave at sunset",
  "snow-cabin": "A wooden cabin surrounded by deep snow",
  "alpine-lake": "A dark lake below a rocky mountain",
  "sea-cliffs": "Sea cliffs dropping into the ocean",
};

const scenery = (names: string[]) =>
  names.map((name) => ({ src: `/assets/carousel-photos/${name}.webp`, alt: sceneryAlt[name] }));

const film = scenery(["vintage-car", "misty-forest", "concert-lights", "desert-highway", "lighthouse-wave"]);
const album = scenery(["harbour-boats", "coast-railway", "alpine-peaks", "mountain-road"]);
const nights = scenery(["tokyo-neon", "neon-portrait", "concert-lights", "sunset-surfer"]);
const seasons = scenery(["sunset-surfer", "snow-cabin", "desert-highway", "alpine-lake"]);
const weather = scenery(["lighthouse-wave", "misty-forest", "snow-cabin", "sea-cliffs"]);
const scenes = ["neon-portrait", "vintage-car", "tokyo-neon", "coast-railway", "lighthouse-wave"].map((name) => ({
  src: `/assets/carousel-photos/${name}.webp`,
  depth: `/assets/carousel-photos/depth/${name}.png`,
  alt: sceneryAlt[name],
}));

const flipPatterns = ["ripple", "sweep", "random"] as const;
const depthLooks = ["relief", "depth", "thermal", "ascii", "points", "wireframe", "contour"] as const;

function FilmBurnCarouselDemo() {
  const [ragged, setRagged] = useState(0.5);
  const [scorch, setScorch] = useState(0.2);
  const [speed, setSpeed] = useState(1);

  return (
    <Demo
      className="block p-0 sm:p-0"
      tweaks={
        <>
          <TweakRange label="Ragged" value={ragged} min={0} max={1} step={0.05} decimals={2} onChange={setRagged} />
          <TweakRange label="Scorch" value={scorch} min={0.02} max={0.5} step={0.02} decimals={2} onChange={setScorch} />
          <TweakRange label="Speed" value={speed} min={0.2} max={2} step={0.1} unit="×" decimals={1} onChange={setSpeed} />
        </>
      }
    >
      <FilmBurnCarousel slides={film} label="Road trip photos" ragged={ragged} scorch={scorch} speed={speed} />
    </Demo>
  );
}

export function FilmBurnColorExample() {
  return (
    <div className="not-prose mt-6 overflow-hidden border border-foreground/10 bg-(--craft-surface)">
      <FilmBurnCarousel
        slides={film.slice(1, 4)}
        label="Photos with a blue flame"
        glow="#3b82f6"
        ragged={0.9}
        scorch={0.1}
        className="h-[28rem]"
      />
    </div>
  );
}

function PageTurnCarouselDemo() {
  const [curl, setCurl] = useState(0.13);
  const [lean, setLean] = useState(28);
  const [speed, setSpeed] = useState(1);

  return (
    <Demo
      className="block p-0 sm:p-0"
      tweaks={
        <>
          <TweakRange label="Curl" value={curl} min={0.03} max={0.3} step={0.01} decimals={2} onChange={setCurl} />
          <TweakRange label="Lean" value={lean} min={0} max={60} step={2} unit="°" decimals={0} onChange={setLean} />
          <TweakRange label="Speed" value={speed} min={0.2} max={2} step={0.1} unit="×" decimals={1} onChange={setSpeed} />
        </>
      }
    >
      <PageTurnCarousel slides={album} label="Travel album" curl={curl} lean={lean} speed={speed} />
    </Demo>
  );
}

export function PageTurnPaperExample() {
  return (
    <div className="not-prose mt-6 overflow-hidden border border-foreground/10 bg-(--craft-surface)">
      <PageTurnCarousel slides={album} label="Travel album with dark paper" paper="#26221f" curl={0.07} lean={0} className="h-[28rem]" />
    </div>
  );
}

function GlassWipeCarouselDemo() {
  const [ribs, setRibs] = useState(14);
  const [width, setWidth] = useState(0.5);
  const [bend, setBend] = useState(1);
  const [angle, setAngle] = useState(12);

  return (
    <Demo
      className="block p-0 sm:p-0"
      tweaks={
        <>
          <TweakRange label="Ribs" value={ribs} min={3} max={40} step={1} decimals={0} onChange={setRibs} />
          <TweakRange label="Width" value={width} min={0.2} max={1} step={0.05} decimals={2} onChange={setWidth} />
          <TweakRange label="Bend" value={bend} min={0} max={2} step={0.1} decimals={1} onChange={setBend} />
          <TweakRange label="Angle" value={angle} min={-45} max={45} step={1} unit="°" decimals={0} onChange={setAngle} />
        </>
      }
    >
      <GlassWipeCarousel slides={nights} label="Night photos" ribs={ribs} width={width} bend={bend} angle={angle} />
    </Demo>
  );
}

export function GlassWipeBlocksExample() {
  return (
    <div className="not-prose mt-6 overflow-hidden border border-foreground/10 bg-(--craft-surface)">
      <GlassWipeCarousel slides={nights} label="Night photos behind wide glass" ribs={5} width={0.8} angle={0} className="h-[28rem]" />
    </div>
  );
}

function CardFlipCarouselDemo() {
  const [pattern, setPattern] = useState<(typeof flipPatterns)[number]>("ripple");
  const [columns, setColumns] = useState(8);
  const [spread, setSpread] = useState(0.55);

  return (
    <Demo
      className="block p-0 sm:p-0"
      tweaks={
        <>
          <TweakChoice label="Pattern" value={pattern} options={flipPatterns} onChange={setPattern} />
          <TweakRange label="Columns" value={columns} min={1} max={20} step={1} decimals={0} onChange={setColumns} />
          <TweakRange label="Spread" value={spread} min={0} max={0.9} step={0.05} decimals={2} onChange={setSpread} />
        </>
      }
    >
      <CardFlipCarousel slides={seasons} label="Outdoor photos" pattern={pattern} columns={columns} spread={spread} />
    </Demo>
  );
}

export function CardFlipSingleExample() {
  return (
    <div className="not-prose mt-6 overflow-hidden border border-foreground/10 bg-(--craft-surface)">
      <CardFlipCarousel slides={seasons} label="Outdoor photos as one card" columns={1} spread={0} className="h-[28rem]" />
    </div>
  );
}

function InkCarouselDemo() {
  const [drops, setDrops] = useState(3);
  const [feather, setFeather] = useState(0.6);
  const [soak, setSoak] = useState(0.45);

  return (
    <Demo
      className="block p-0 sm:p-0"
      tweaks={
        <>
          <TweakRange label="Drops" value={drops} min={1} max={6} step={1} decimals={0} onChange={setDrops} />
          <TweakRange label="Feather" value={feather} min={0} max={1} step={0.05} decimals={2} onChange={setFeather} />
          <TweakRange label="Soak" value={soak} min={0} max={1} step={0.05} decimals={2} onChange={setSoak} />
        </>
      }
    >
      <InkCarousel slides={weather} label="Weather photos" drops={drops} feather={feather} soak={soak} />
    </Demo>
  );
}

export function InkColorExample() {
  return (
    <div className="not-prose mt-6 overflow-hidden border border-foreground/10 bg-(--craft-surface)">
      <InkCarousel slides={weather} label="Weather photos with blue ink" color="#1f3fbf" drops={1} className="h-[28rem]" />
    </div>
  );
}

function DepthCarouselDemo() {
  const [look, setLook] = useState<(typeof depthLooks)[number]>("relief");
  const [depth, setDepth] = useState(0.7);
  const [detail, setDetail] = useState(0.5);

  return (
    <Demo
      className="block p-0 sm:p-0"
      tweaks={
        <>
          <TweakSelect label="Look" value={look} options={depthLooks} onChange={setLook} />
          <TweakRange label="Depth" value={depth} min={0} max={1} step={0.05} decimals={2} onChange={setDepth} />
          <TweakRange label="Detail" value={detail} min={0} max={1} step={0.05} decimals={2} onChange={setDetail} />
        </>
      }
    >
      <DepthCarousel slides={scenes} label="Film scenes" look={look} depth={depth} detail={detail} />
    </Demo>
  );
}

export function DepthPlainExample() {
  return (
    <div className="not-prose mt-6 overflow-hidden border border-foreground/10 bg-(--craft-surface)">
      <DepthCarousel slides={album} label="Travel photos as dots" look="points" className="h-[28rem]" />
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
      tweaks={
        <>
          <TweakRange label="Letter" value={letter} min={0} max={word.length - 1} step={1} onChange={setLetter} />
          <TweakRange label="Speed" value={speed} min={0.5} max={2} step={0.1} unit="×" decimals={1} onChange={setSpeed} />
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

const characterCtas = {
  "sleepy-dog-cta": {
    Cta: SleepyDogCta,
    title: "Let your website take a nap",
    body: "We watch your site overnight and only wake you when it matters.",
    action: "Start free",
    done: "Good choice",
  },
  "octopus-cta": {
    Cta: OctopusCta,
    title: "Eight arms. No hold music.",
    body: "Book a call and talk to a real person within a minute.",
    action: "Book a call",
    done: "Connected",
  },
  "lighthouse-cta": {
    Cta: LighthouseCta,
    title: "Keep a light on for someone",
    body: "Your gift helps a small crew bring boats home every night.",
    action: "Give now",
    done: "The light is on",
  },
} as const;

type CharacterCtaSlug = keyof typeof characterCtas;

function CharacterCtaDemo({ slug }: { slug: CharacterCtaSlug }) {
  const { Cta, title, body, action, done } = characterCtas[slug];
  const [result, setResult] = useState<(typeof sceneResults)[number]>("Works");
  const [wait, setWait] = useState(0.6);
  const [run, setRun] = useState(0);

  return (
    <Demo
      className="block p-0 sm:p-0"
      action={<TweakAction onClick={() => setRun((current) => current + 1)}>Reset</TweakAction>}
      tweaks={
        <>
          <TweakChoice label="Request" value={result} options={sceneResults} onChange={setResult} />
          <TweakRange label="Wait" value={wait} min={0} max={4} step={0.2} unit="s" decimals={1} onChange={setWait} />
        </>
      }
    >
      <Cta
        key={run}
        title={title}
        action={action}
        doneLabel={done}
        onAction={async () => {
          await new Promise((resolve) => setTimeout(resolve, wait * 1000));
          if (result === "Fails") throw new Error("Request failed");
        }}
      >
        {body}
      </Cta>
    </Demo>
  );
}

const burrowColumns = [
  {
    title: "Workshop",
    links: [
      { label: "Components", href: "/components" },
      { label: "Lab", href: "/craft" },
    ],
  },
  {
    title: "Library",
    links: [
      { label: "CSS", href: "/craft/css" },
      { label: "WebGL", href: "/craft/webgl" },
    ],
  },
  {
    title: "Kitchen",
    links: [
      { label: "Canvas", href: "/craft/canvas" },
      { label: "SVG", href: "/craft/svg" },
    ],
  },
  {
    title: "Family",
    links: [
      { label: "GitHub", href: "https://github.com/faisal004/uicraft" },
      { label: "RSS", href: "/feed.xml" },
    ],
  },
];

function BurrowFooterDemo() {
  const [tour, setTour] = useState(true);

  return (
    <Demo
      className="block p-0 sm:p-0"
      tweaks={<TweakSwitch label="Tour the rooms when idle" checked={tour} onChange={setTour} />}
    >
      <BurrowFooter columns={burrowColumns} tour={tour}>
        Made underground, with the lamps on.
      </BurrowFooter>
    </Demo>
  );
}

function GiantFooterDemo() {
  return (
    <Demo className="block p-0 sm:p-0">
      <GiantFooter title="Thanks for walking all the way down." columns={burrowColumns.slice(0, 3)}>
        Please keep your voice down.
      </GiantFooter>
    </Demo>
  );
}

function Miniature({ children }: { children: ReactNode }) {
  return (
    <div inert className="grid size-full place-items-center overflow-hidden">
      <div className="w-full [zoom:0.42]">{children}</div>
    </div>
  );
}

function ParticleTextDemo() {
  const [gap, setGap] = useState(1.25);
  const [size, setSize] = useState(1.2);
  const [repel, setRepel] = useState(44);

  return (
    <Demo
      className="overflow-hidden"
      tweaks={
        <>
          <TweakRange label="Gap" value={gap} min={1} max={5} step={0.25} unit="px" decimals={2} onChange={setGap} />
          <TweakRange label="Dot size" value={size} min={0.8} max={4} step={0.2} unit="px" decimals={1} onChange={setSize} />
          <TweakRange label="Repel" value={repel} min={0} max={90} step={2} unit="px" onChange={setRepel} />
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
          scatter={50}
          className="text-(--craft-accent)"
        />
      </p>
    </Example>
  );
}

const utcHour = (hour: number) => new Date(Date.UTC(2026, 5, 15, Math.floor(hour), Math.round((hour % 1) * 60)));

function TimezonePickerDemo() {
  const [live, setLive] = useState(true);
  const [hour, setHour] = useState(18);
  const [speed, setSpeed] = useState(1);
  const [hour12, setHour12] = useState(false);

  return (
    <Demo
      tweaks={
        <>
          <TweakSwitch label="Real time" checked={live} onChange={setLive} />
          <TweakRange
            label="Time in UTC"
            value={hour}
            min={0}
            max={23.75}
            step={0.25}
            unit="h"
            decimals={2}
            onChange={(next) => {
              setHour(next);
              setLive(false);
            }}
          />
          <TweakRange label="Speed" value={speed} min={0.3} max={2} step={0.1} unit="×" decimals={1} onChange={setSpeed} />
          <TweakSwitch label="12-hour clock" checked={hour12} onChange={setHour12} />
        </>
      }
    >
      <TimezonePicker time={live ? undefined : utcHour(hour)} speed={speed} hour12={hour12} />
    </Demo>
  );
}

const launch = utcHour(16);

export function TimezoneEventExample() {
  const [zone, setZone] = useState("America/New_York");
  const local = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(launch);

  return (
    <Example>
      <div className="grid w-full max-w-md justify-items-center gap-5">
        <TimezonePicker time={launch} value={zone} onValueChange={setZone} label="Show the launch time in" />
        <p className="text-sm text-muted-foreground">
          We launch on <span className="font-medium text-foreground">{local}</span>
        </p>
      </div>
    </Example>
  );
}

const tokyo = timezoneCities.filter(({ zone }) => zone === "Asia/Tokyo");

export function TimezoneClockExample() {
  return (
    <Example>
      <TimezonePicker cities={tokyo} hour12 className="max-w-xs" />
    </Example>
  );
}

function HoldButtonDemo() {
  const [duration, setDuration] = useState(1200);
  const [cracks, setCracks] = useState(10);
  const [force, setForce] = useState(1);

  return (
    <Demo
      tweaks={
        <>
          <TweakRange label="Hold time" value={duration} min={400} max={3000} step={100} unit="ms" onChange={setDuration} />
          <TweakRange label="Cracks" value={cracks} min={5} max={16} step={1} onChange={setCracks} />
          <TweakRange label="Force" value={force} min={0} max={2} step={0.1} unit="×" decimals={1} onChange={setForce} />
        </>
      }
    >
      <HoldButton duration={duration} cracks={cracks} force={force} doneMessage="Deleted" onConfirm={() => undefined}>
        <Trash2 aria-hidden="true" />
        Hold to delete
      </HoldButton>
    </Demo>
  );
}

const projects = ["Portfolio", "Old landing page", "Untitled draft"];

export function HoldListExample() {
  const [items, setItems] = useState(projects);

  return (
    <Example>
      <div className="w-full max-w-md">
        <ul className="divide-y divide-border">
          {items.map((name) => (
            <li key={name} className="flex items-center justify-between gap-4 py-3 text-sm">
              {name}
              <HoldButton
                aria-label={`Hold to delete ${name}`}
                duration={800}
                className="h-8 px-3 text-xs"
                onConfirm={() => setItems((current) => current.filter((item) => item !== name))}
              >
                Hold to delete
              </HoldButton>
            </li>
          ))}
        </ul>
        {items.length === 0 ? (
          <div className="grid justify-items-center gap-3 text-sm text-muted-foreground">
            Nothing left to delete.
            <button type="button" onClick={() => setItems(projects)} className={demoToggle}>
              Bring them back
            </button>
          </div>
        ) : null}
      </div>
    </Example>
  );
}

export function HoldPublishExample() {
  return (
    <Example>
      <HoldButton
        duration={1600}
        cracks={14}
        doneMessage="Published"
        onConfirm={() => new Promise((resolve) => setTimeout(resolve, 1000))}
        className="h-12 rounded-full bg-foreground px-7 text-background hover:bg-foreground/90 dark:bg-foreground dark:hover:bg-foreground/90"
      >
        <Rocket aria-hidden="true" />
        Hold to publish
      </HoldButton>
    </Example>
  );
}

function HoldButtonThumbnail() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const button = ref.current?.querySelector("button");
    if (!button || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let release: ReturnType<typeof setTimeout> | undefined;
    const send = (type: string) => button.dispatchEvent(new KeyboardEvent(type, { key: " " }));
    const loop = setInterval(() => {
      if (document.hidden) return;
      send("keydown");
      release = setTimeout(() => send("keyup"), 1900);
    }, 3200);
    return () => {
      clearInterval(loop);
      clearTimeout(release);
    };
  }, []);

  return (
    <div ref={ref} inert>
      <HoldButton duration={2600} onConfirm={() => undefined}>
        <Trash2 aria-hidden="true" />
        Hold to delete
      </HoldButton>
    </div>
  );
}

const tastefulVariants = ["dark", "light", "danger"] as const;
const tastefulSizes = ["sm", "md", "lg"] as const;

function TastefulButtonDemo() {
  const [variant, setVariant] = useState<(typeof tastefulVariants)[number]>("dark");
  const [size, setSize] = useState<(typeof tastefulSizes)[number]>("md");
  const [loading, setLoading] = useState(false);

  return (
    <Demo
      tweaks={
        <>
          <TweakChoice label="Variant" value={variant} options={tastefulVariants} onChange={setVariant} />
          <TweakChoice label="Size" value={size} options={tastefulSizes} onChange={setSize} />
          <TweakSwitch label="Loading" checked={loading} onChange={setLoading} />
        </>
      }
    >
      <TastefulButton variant={variant} size={size} loading={loading}>
        View project
        <ArrowUpRight aria-hidden="true" />
      </TastefulButton>
    </Demo>
  );
}

export function TastefulSaveExample() {
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState(state === "saving" ? "saved" : "idle"), 1600);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <Example>
      <div>
        <TastefulButton loading={state === "saving"} onClick={() => setState("saving")} className="min-w-32">
          {state === "saved" ? (
            <>
              <Check aria-hidden="true" />
              Saved
            </>
          ) : (
            "Save changes"
          )}
        </TastefulButton>
        <span role="status" className="sr-only">
          {state === "saving" ? "Saving" : state === "saved" ? "Saved" : ""}
        </span>
      </div>
    </Example>
  );
}

export function TastefulColorsExample() {
  return (
    <Example>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <TastefulButton className="[--shade:24%] [--shine:28%] [--tone:#2563eb]">Upgrade</TastefulButton>
        <TastefulButton className="[--shade:24%] [--shine:28%] [--tone:#7c3aed]">Invite team</TastefulButton>
        <TastefulButton className="[--shade:24%] [--shine:28%] [--tone:#0b7a4b]">Approve</TastefulButton>
        <TastefulButton variant="light" size="icon" aria-label="Add item">
          <Plus aria-hidden="true" />
        </TastefulButton>
      </div>
    </Example>
  );
}

export function TastefulLinkExample() {
  return (
    <Example>
      <Link href="/craft/design-engineering/tasteful-button" className={tastefulButtonClass({ variant: "light" })}>
        Open the lab craft
        <ArrowUpRight aria-hidden="true" />
      </Link>
    </Example>
  );
}

const pillThemes = {
  Lime: "",
  Orange: "[--from:#ffb03a] [--ink:#2b1200] [--to:#ff7a4d]",
  Sky: "[--from:#6fd3ff] [--ink:#04192b] [--to:#8fa8ff]",
};
const pillThemeNames = ["Lime", "Orange", "Sky"] as const;

function RevealButtonDemo() {
  const [size, setSize] = useState<(typeof tastefulSizes)[number]>("lg");
  const [theme, setTheme] = useState<(typeof pillThemeNames)[number]>("Lime");

  return (
    <Demo
      tweaks={
        <>
          <TweakChoice label="Size" value={size} options={tastefulSizes} onChange={setSize} />
          <TweakChoice label="Color" value={theme} options={pillThemeNames} onChange={setTheme} />
        </>
      }
    >
      <RevealButton size={size} reveal={<PhoneCall />} className={pillThemes[theme]}>
        Book a call
      </RevealButton>
    </Demo>
  );
}

export function RevealLinkExample() {
  return (
    <Example>
      <RevealButton render={<Link href="/components" />} reveal={<ArrowRight />}>
        See the components
      </RevealButton>
    </Example>
  );
}

export function RevealColorsExample() {
  return (
    <Example>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <RevealButton
          reveal={
            <>
              <Mail /> Say hello
            </>
          }
          className={pillThemes.Orange}
        >
          Get in touch
        </RevealButton>
        <RevealButton
          reveal={<Rocket />}
          className="[--from:#27272a] [--ink:#ffffff] [--label:#18181b] [--to:#52525b] [--track:#f4f4f5]"
        >
          Start building
        </RevealButton>
      </div>
    </Example>
  );
}

const ballTones = {
  Red: "[--tone:#d6293a]",
  Blue: "[--tone:#1f5fd6]",
  Green: "[--tone:#0b7a4b]",
};
const ballToneNames = ["Red", "Blue", "Green"] as const;

const metalNames = ["silver", "graphite", "gold"] as const;
const metalOrbs = [
  { name: "Blue", color: "#2f8dff", x: 24, y: 28 },
  { name: "Green", color: "#25d07a", x: 50, y: 84 },
  { name: "Orange", color: "#ff5a36", x: 88, y: 20 },
];

function MetalOrb({ name, color, x, y }: (typeof metalOrbs)[number]) {
  const [place, setPlace] = useState({ x, y });
  const grab = useRef<{ x: number; y: number } | null>(null);

  const moveTo = (nextX: number, nextY: number) =>
    setPlace({ x: Math.min(96, Math.max(4, nextX)), y: Math.min(94, Math.max(6, nextY)) });

  return (
    <MetalLight
      color={color}
      className="absolute z-10 size-14 -translate-1/2"
      style={{ left: `${place.x}%`, top: `${place.y}%` }}
    >
      <button
        type="button"
        aria-label={`${name} light. Drag it, or move it with the arrow keys.`}
        className="size-full cursor-grab touch-none rounded-full outline-offset-4 focus-visible:outline-2 focus-visible:outline-foreground active:cursor-grabbing"
        style={{
          background: `radial-gradient(circle at 35% 30%, color-mix(in srgb, ${color} 45%, white), ${color} 65%)`,
          boxShadow: `0 0 44px 8px color-mix(in srgb, ${color} 55%, transparent)`,
        }}
        onPointerDown={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          event.currentTarget.setPointerCapture(event.pointerId);
          grab.current = {
            x: event.clientX - box.left - box.width / 2,
            y: event.clientY - box.top - box.height / 2,
          };
        }}
        onPointerMove={(event) => {
          const stage = event.currentTarget.closest("[data-metal-stage]")?.getBoundingClientRect();
          if (!grab.current || !stage) return;
          moveTo(
            ((event.clientX - grab.current.x - stage.left) / stage.width) * 100,
            ((event.clientY - grab.current.y - stage.top) / stage.height) * 100,
          );
        }}
        onPointerUp={() => (grab.current = null)}
        onPointerCancel={() => (grab.current = null)}
        onKeyDown={(event) => {
          const step = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[event.key];
          if (!step) return;
          event.preventDefault();
          moveTo(place.x + step[0], place.y + step[1]);
        }}
      />
    </MetalLight>
  );
}

function MetalButtonDemo() {
  const [metal, setMetal] = useState<(typeof metalNames)[number]>("silver");
  const [size, setSize] = useState<(typeof tastefulSizes)[number]>("lg");

  return (
    <Demo
      className="block p-0 sm:p-0"
      tweaks={
        <>
          <TweakChoice label="Metal" value={metal} options={metalNames} onChange={setMetal} />
          <TweakChoice label="Size" value={size} options={tastefulSizes} onChange={setSize} />
        </>
      }
    >
      <div data-metal-stage className="relative grid h-[26rem] w-full place-items-center overflow-hidden">
        <div className="flex items-center justify-center gap-5">
          <MetalButton metal={metal} size={size}>
            Continue
          </MetalButton>
          <MetalButton metal={metal} size={size} round aria-label="Play">
            <Play fill="currentColor" className="translate-x-[6%]" />
          </MetalButton>
        </div>
        {metalOrbs.map((orb) => (
          <MetalOrb key={orb.name} {...orb} />
        ))}
        <p className="pointer-events-none absolute bottom-4 left-5 text-xs text-foreground/60">Drag a color to the metal</p>
      </div>
    </Demo>
  );
}

const metalAlbums = [
  { title: "Deep Water", color: "#1f7bff", art: "linear-gradient(145deg,#7cc4ff,#1f7bff 45%,#0a1f7a)" },
  { title: "Hot Pavement", color: "#ff5a36", art: "linear-gradient(145deg,#ffd08a,#ff5a36 50%,#7a1230)" },
  { title: "Night Garden", color: "#1fc777", art: "linear-gradient(145deg,#c8ff9a,#1fc777 45%,#064436)" },
];

export function MetalPlayerExample() {
  const [index, setIndex] = useState(0);
  const album = metalAlbums[index];
  const step = (by: number) => setIndex((index + by + metalAlbums.length) % metalAlbums.length);

  return (
    <Example>
      <div className="grid justify-items-center gap-5">
        <MetalLight color={album.color} className="size-48 rounded-3xl" style={{ background: album.art }} />
        <p aria-live="polite" className="text-sm font-medium">
          {album.title}
        </p>
        <div className="-mt-1 flex items-center gap-3">
          <MetalButton metal="graphite" round aria-label="Previous album" onClick={() => step(-1)}>
            <SkipBack fill="currentColor" />
          </MetalButton>
          <MetalButton metal="graphite" round aria-label="Next album" onClick={() => step(1)}>
            <SkipForward fill="currentColor" />
          </MetalButton>
        </div>
      </div>
    </Example>
  );
}

export function MetalFieldExample() {
  const [sent, setSent] = useState("");

  return (
    <Example>
      <div className="grid w-full max-w-sm gap-4">
        <MetalField
          onSend={async (message) => {
            await new Promise((resolve) => setTimeout(resolve, 1200));
            setSent(message);
          }}
        />
        <p role="status" className="min-h-5 truncate px-6 text-sm text-muted-foreground">
          {sent ? `Sent: ${sent}` : ""}
        </p>
      </div>
    </Example>
  );
}

export function MetalKindsExample() {
  return (
    <Example>
      <div className="flex flex-wrap items-center justify-center gap-5">
        <MetalButton>Preview</MetalButton>
        <MetalButton metal="graphite">Listen</MetalButton>
        <MetalButton metal="gold">Upgrade</MetalButton>
      </div>
    </Example>
  );
}

function RollButtonDemo() {
  const [size, setSize] = useState<(typeof tastefulSizes)[number]>("lg");
  const [tone, setTone] = useState<(typeof ballToneNames)[number]>("Red");

  return (
    <Demo
      tweaks={
        <>
          <TweakChoice label="Size" value={size} options={tastefulSizes} onChange={setSize} />
          <TweakChoice label="Color" value={tone} options={ballToneNames} onChange={setTone} />
        </>
      }
    >
      <RollButton size={size} reveal={<PhoneCall />} className={ballTones[tone]}>
        Book a call
      </RollButton>
    </Demo>
  );
}

export function RollLinkExample() {
  return (
    <Example>
      <RollButton render={<Link href="/components" />} reveal={<Shapes />}>
        See the components
      </RollButton>
    </Example>
  );
}

export function RollColorsExample() {
  return (
    <Example>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <RollButton reveal={<Mail />} className="[--tone:#0b7a4b]">
          Say hello
        </RollButton>
        <RollButton reveal={<Rocket />} className="[--label:#3b2600] [--on-tone:#2b1c00] [--tone:#f5b81f] [--track:#fff1c9]">
          Start building
        </RollButton>
      </div>
    </Example>
  );
}

function useAlternate(delay: number) {
  const [on, setOn] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const loop = setInterval(() => {
      if (!document.hidden) setOn((current) => !current);
    }, delay);
    return () => clearInterval(loop);
  }, [delay]);

  return on;
}

function RevealButtonThumbnail() {
  const open = useAlternate(1800);

  return (
    <div inert>
      <RevealButton reveal={<PhoneCall />} className={open ? "[--open:1]" : undefined}>
        Book a call
      </RevealButton>
    </div>
  );
}

function RollButtonThumbnail() {
  const open = useAlternate(2200);

  return (
    <div inert>
      <RollButton
        reveal={<PhoneCall />}
        className={cn("transition-[--roll-open] duration-1000 ease-in-out", open && "[--roll-open:1]")}
      >
        Book a call
      </RollButton>
    </div>
  );
}

function SlideButtonDemo() {
  const [size, setSize] = useState<(typeof tastefulSizes)[number]>("lg");
  const [tone, setTone] = useState<(typeof ballToneNames)[number]>("Blue");
  const [run, setRun] = useState(0);

  return (
    <Demo
      action={<TweakAction onClick={() => setRun((current) => current + 1)}>Reset</TweakAction>}
      tweaks={
        <>
          <TweakChoice label="Size" value={size} options={tastefulSizes} onChange={setSize} />
          <TweakChoice label="Color" value={tone} options={ballToneNames} onChange={setTone} />
        </>
      }
    >
      <SlideButton
        key={run}
        size={size}
        pendingLabel="Booking"
        doneLabel="Booked"
        className={ballTones[tone]}
        onConfirm={() => new Promise((resolve) => setTimeout(resolve, 1400))}
      >
        Slide to book
      </SlideButton>
    </Demo>
  );
}

export function SlideRetryExample() {
  const failed = useRef(false);

  return (
    <Example>
      <SlideButton
        pendingLabel="Sending"
        doneLabel="Sent"
        failedLabel="Slide to retry"
        onConfirm={async () => {
          await new Promise((resolve) => setTimeout(resolve, 1100));
          if (failed.current) return;
          failed.current = true;
          throw new Error("Could not send");
        }}
      >
        Slide to send
      </SlideButton>
    </Example>
  );
}

const lockTones = {
  Plum: "",
  Forest: "[--tone:#17513d]",
  Ink: "[--tone:#23304f]",
};
const lockToneNames = ["Plum", "Forest", "Ink"] as const;
const lockKeys = ["Right", "Wrong"] as const;

function LockButtonDemo() {
  const [size, setSize] = useState<(typeof tastefulSizes)[number]>("lg");
  const [tone, setTone] = useState<(typeof lockToneNames)[number]>("Plum");
  const [fit, setFit] = useState<(typeof lockKeys)[number]>("Right");
  const [wait, setWait] = useState(1.8);
  const [run, setRun] = useState(0);

  return (
    <Demo
      action={<TweakAction onClick={() => setRun((current) => current + 1)}>Reset</TweakAction>}
      tweaks={
        <>
          <TweakChoice label="Key" value={fit} options={lockKeys} onChange={setFit} />
          <TweakRange label="Wait" value={wait} min={0} max={5} step={0.2} unit="s" decimals={1} onChange={setWait} />
          <TweakChoice label="Size" value={size} options={tastefulSizes} onChange={setSize} />
          <TweakChoice label="Color" value={tone} options={lockToneNames} onChange={setTone} />
        </>
      }
    >
      <LockButton
        key={run}
        size={size}
        className={lockTones[tone]}
        pendingLabel="Signing in"
        doneLabel="Welcome back"
        onUnlock={async () => {
          await new Promise((resolve) => setTimeout(resolve, wait * 1000));
          if (fit === "Wrong") throw new Error("Wrong key");
        }}
      >
        Sign in
      </LockButton>
    </Demo>
  );
}

export function LockFormExample() {
  const [word, setWord] = useState("");
  const [wrong, setWrong] = useState(false);

  return (
    <Example>
      <form className="grid w-full max-w-xs gap-3">
        <label className="grid gap-2 text-sm font-medium">
          Secret word
          <input
            required
            value={word}
            autoComplete="off"
            aria-invalid={wrong || undefined}
            aria-describedby="lock-hint"
            onChange={(event) => {
              setWord(event.target.value);
              setWrong(false);
            }}
            className="h-11 rounded-xl border border-input bg-background px-3.5 text-base font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
          />
        </label>
        <p id="lock-hint" className="text-sm text-muted-foreground">
          {wrong ? "That key does not fit. The word is “sesame”." : "Try a wrong word first, then “sesame”."}
        </p>
        <LockButton
          type="submit"
          pendingLabel="Checking"
          doneLabel="Come in"
          className="mt-2 w-full"
          onUnlock={async () => {
            await new Promise((resolve) => setTimeout(resolve, 1200));
            if (word.trim().toLowerCase() === "sesame") return;
            setWrong(true);
            throw new Error("Wrong word");
          }}
        >
          Open
        </LockButton>
      </form>
    </Example>
  );
}

function LockButtonThumbnail() {
  const ref = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const press = setTimeout(() => ref.current?.querySelector("button")?.click(), 1200);
    const again = setTimeout(() => setRun((current) => current + 1), 6000);
    return () => {
      clearTimeout(press);
      clearTimeout(again);
    };
  }, [run]);

  return (
    <div ref={ref} inert>
      <LockButton
        key={run}
        doneLabel="Welcome back"
        onUnlock={() => new Promise((resolve) => setTimeout(resolve, 2000))}
      >
        Sign in
      </LockButton>
    </div>
  );
}

const sceneButtons = {
  "latte-button": {
    Button: LatteButton,
    label: "Place order",
    pending: "Placing order",
    done: "Order placed",
    tones: { Espresso: "", Rose: "[--tone:#a8475a]", Matcha: "[--tone:#4c6b35]" },
  },
  "tube-button": {
    Button: TubeButton,
    label: "Send invite",
    pending: "Sending",
    done: "Invite sent",
    tones: { Teal: "", Navy: "[--tone:#233a7a]", Rust: "[--tone:#a04426]" },
  },
  "table-button": {
    Button: TableButton,
    label: "Reserve a table",
    pending: "Reserving",
    done: "Table for 2",
    tones: { Red: "", Blue: "[--tone:#1f5a94]", Olive: "[--tone:#5d6b26]" },
  },
  "press-button": {
    Button: PressButton,
    label: "Publish post",
    pending: "Publishing",
    done: "Published",
    tones: { Ink: "", Oxblood: "[--tone:#7a2230]", Moss: "[--tone:#35573a]" },
  },
  "fishing-button": {
    Button: FishingButton,
    label: "Download file",
    pending: "Downloading",
    done: "Downloaded",
    tones: { Lake: "", Lagoon: "[--tone:#0c7a70]", Dusk: "[--tone:#4b4390]" },
  },
};
type SceneSlug = keyof typeof sceneButtons;
const sceneResults = ["Works", "Fails"] as const;

function SceneButtonDemo({ slug }: { slug: SceneSlug }) {
  const { Button, label, pending, done } = sceneButtons[slug];
  const tones: Record<string, string> = sceneButtons[slug].tones;
  const names = Object.keys(tones);
  const [size, setSize] = useState<(typeof tastefulSizes)[number]>("lg");
  const [tone, setTone] = useState(names[0]);
  const [result, setResult] = useState<(typeof sceneResults)[number]>("Works");
  const [wait, setWait] = useState(2);
  const [run, setRun] = useState(0);

  return (
    <Demo
      action={<TweakAction onClick={() => setRun((current) => current + 1)}>Reset</TweakAction>}
      tweaks={
        <>
          <TweakChoice label="Request" value={result} options={sceneResults} onChange={setResult} />
          <TweakRange label="Wait" value={wait} min={0} max={5} step={0.2} unit="s" decimals={1} onChange={setWait} />
          <TweakChoice label="Size" value={size} options={tastefulSizes} onChange={setSize} />
          <TweakChoice label="Color" value={tone} options={names} onChange={setTone} />
        </>
      }
    >
      <Button
        key={run}
        size={size}
        className={tones[tone]}
        pendingLabel={pending}
        doneLabel={done}
        onConfirm={async () => {
          await new Promise((resolve) => setTimeout(resolve, wait * 1000));
          if (result === "Fails") throw new Error("Request failed");
        }}
      >
        {label}
      </Button>
    </Demo>
  );
}

function SceneButtonThumbnail({ slug }: { slug: SceneSlug }) {
  const { Button, label, done } = sceneButtons[slug];
  const ref = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const press = setTimeout(() => ref.current?.querySelector("button")?.click(), 1200);
    const again = setTimeout(() => setRun((current) => current + 1), 7000);
    return () => {
      clearTimeout(press);
      clearTimeout(again);
    };
  }, [run]);

  return (
    <div ref={ref} inert>
      <Button key={run} doneLabel={done} onConfirm={() => new Promise((resolve) => setTimeout(resolve, 2600))}>
        {label}
      </Button>
    </div>
  );
}

function TastefulSwitchDemo() {
  const [size, setSize] = useState<(typeof tastefulSizes)[number]>("lg");
  const [disabled, setDisabled] = useState(false);

  return (
    <Demo
      tweaks={
        <>
          <TweakChoice label="Size" value={size} options={tastefulSizes} onChange={setSize} />
          <TweakSwitch label="Disabled" checked={disabled} onChange={setDisabled} />
        </>
      }
    >
      <TastefulSwitch defaultChecked size={size} disabled={disabled} aria-label="Notifications" />
    </Demo>
  );
}

const switchSettings = [
  { id: "digest", label: "Weekly digest", hint: "A summary every Monday morning", on: true },
  { id: "mentions", label: "Mentions", hint: "When someone uses your name", on: true },
  { id: "sounds", label: "Sounds", hint: "Play a sound for new messages", on: false },
];

export function SwitchSettingsExample() {
  return (
    <Example>
      <div className="w-full max-w-sm divide-y divide-border">
        {switchSettings.map(({ id, label, hint, on }) => (
          <label key={id} className="flex cursor-pointer items-center justify-between gap-6 py-4">
            <span className="grid gap-0.5">
              <span className="text-sm font-medium">{label}</span>
              <span className="text-sm text-muted-foreground">{hint}</span>
            </span>
            <TastefulSwitch defaultChecked={on} />
          </label>
        ))}
      </div>
    </Example>
  );
}

export function SwitchColorsExample() {
  return (
    <Example>
      <div className="flex flex-wrap items-center justify-center gap-6">
        <TastefulSwitch defaultChecked aria-label="Green" className="[--knob:white] [--tone:#16a34a]" />
        <TastefulSwitch defaultChecked aria-label="Blue" className="[--knob:white] [--tone:#2563eb]" />
        <TastefulSwitch defaultChecked aria-label="Violet" className="[--knob:white] [--tone:#7c3aed]" />
        <TastefulSwitch defaultChecked aria-label="Orange" className="[--knob:white] [--tone:#ea580c]" />
      </div>
    </Example>
  );
}

const maya: Profile = {
  name: "Maya Okafor",
  handle: "maya",
  bio: "Design engineer. I make small interfaces feel alive, then write down how.",
  location: "Lagos",
  website: "example.com",
};

const mayaStats = [
  { label: "Projects", value: 24 },
  { label: "Followers", value: "1.2k" },
  { label: "Following", value: 180 },
];

const profileViews = ["Your profile", "Someone else's"] as const;

function ProfileCardDemo() {
  const [profile, setProfile] = useState(maya);
  const [view, setView] = useState<(typeof profileViews)[number]>("Your profile");
  const [following, setFollowing] = useState(false);
  const [failing, setFailing] = useState(false);
  const [run, setRun] = useState(0);
  const own = view === "Your profile";

  return (
    <Demo
      action={
        <TweakAction
          onClick={() => {
            setProfile(maya);
            setRun((value) => value + 1);
          }}
        >
          Reset
        </TweakAction>
      }
      tweaks={
        <>
          <TweakChoice label="View" value={view} options={profileViews} onChange={setView} />
          <TweakSwitch label="Fail to save" checked={failing} onChange={setFailing} />
        </>
      }
    >
      <ProfileCard
        key={`${view}-${run}`}
        profile={profile}
        stats={mayaStats}
        following={following}
        onFollow={own ? undefined : setFollowing}
        onSave={
          own
            ? async (next) => {
                await new Promise((resolve) => setTimeout(resolve, 900));
                if (failing) throw new Error("Could not save. Check your connection and try again.");
                setProfile(next);
              }
            : undefined
        }
      />
    </Demo>
  );
}

const people = [
  { name: "Kenji Mori", handle: "kenji", bio: "Type, grids and long walks." },
  { name: "Priya Nair", handle: "priya", bio: "Building tools for quiet work." },
];

export function ProfileFollowExample() {
  const [following, setFollowing] = useState<string[]>(["priya"]);

  return (
    <Example>
      <div className="grid w-full max-w-2xl justify-items-center gap-4 sm:grid-cols-2">
        {people.map((person) => (
          <ProfileCard
            key={person.handle}
            profile={person}
            download={false}
            following={following.includes(person.handle)}
            onFollow={(next) =>
              setFollowing((current) =>
                next ? [...current, person.handle] : current.filter((handle) => handle !== person.handle),
              )
            }
          />
        ))}
      </div>
    </Example>
  );
}

export function ProfileAvatarExample() {
  return (
    <Example>
      <div className="flex -space-x-3">
        {["Theo", "Amara", "Luca", "Noor", "Wren"].map((name) => (
          <GradientAvatar key={name} seed={name} label={name} className="box-content w-12 border-3 border-(--craft-surface)" />
        ))}
      </div>
    </Example>
  );
}

const team = ["Maya", "Kenji", "Priya", "Sofia", "Theo", "Amara", "Luca", "Noor", "Wren", "Olu", "Ivy", "Hugo"].map(
  (name) => ({ name }),
);

const groupSurface = "[--group-background:var(--craft-surface)]";

function AvatarGroupDemo() {
  const [max, setMax] = useState(6);
  const [size, setSize] = useState(56);
  const [overlap, setOverlap] = useState(0.3);
  const [run, setRun] = useState(0);

  return (
    <Demo
      action={<TweakAction onClick={() => setRun((value) => value + 1)}>Replay</TweakAction>}
      tweaks={
        <>
          <TweakRange label="Shown" value={max} min={2} max={10} step={1} onChange={setMax} />
          <TweakRange label="Size" value={size} min={28} max={72} step={4} unit="px" onChange={setSize} />
          <TweakRange label="Overlap" value={overlap} min={0} max={0.6} step={0.1} decimals={1} onChange={setOverlap} />
        </>
      }
    >
      <AvatarGroup key={run} people={team} max={max} size={size} overlap={overlap} label="Team" className={groupSurface} />
    </Demo>
  );
}

const rooms = [
  { title: "Launch plan", people: team.slice(0, 4) },
  { title: "Icon review", people: team.slice(4, 11) },
  { title: "Weekly notes", people: team.slice(2, 5) },
];

export function AvatarGroupListExample() {
  return (
    <Example>
      <ul className="w-full max-w-md divide-y divide-border">
        {rooms.map((room) => (
          <li key={room.title} className="flex items-center justify-between gap-4 py-3 text-sm">
            {room.title}
            <AvatarGroup people={room.people} max={3} size={28} label={`People in ${room.title}`} className={groupSurface} />
          </li>
        ))}
      </ul>
    </Example>
  );
}

function SignupFormDemo() {
  const [failing, setFailing] = useState(false);
  const [run, setRun] = useState(0);

  return (
    <Demo
      className="p-5 sm:p-10"
      action={<TweakAction onClick={() => setRun((value) => value + 1)}>Reset form</TweakAction>}
      tweaks={<TweakSwitch label="Email already used" checked={failing} onChange={setFailing} />}
    >
      <div className="grid w-full place-items-center">
        <SignupForm
          key={run}
          successMessage="This is a demo, so no account was created."
          onSubmit={async () => {
            await new Promise((resolve) => setTimeout(resolve, 1600));
            if (failing) throw new Error("That email already has an account. Try signing in.");
          }}
        />
        <p className="mt-3 max-w-sm text-center text-xs leading-5 text-muted-foreground">
          Nothing you type leaves this page. Use a made-up password.
        </p>
      </div>
    </Demo>
  );
}

const genieField =
  "mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-sm";

const geniePlaces = {
  "Bottom left": "place-items-end justify-items-start",
  Bottom: "place-items-end justify-items-center",
  "Bottom right": "place-items-end",
  Center: "place-items-center",
} as const;

type GeniePlace = keyof typeof geniePlaces;

function GenieDialogDemo() {
  const [place, setPlace] = useState<GeniePlace>("Bottom left");
  const [duration, setDuration] = useState(560);

  return (
    <Demo
      className={cn("min-h-[34rem]", geniePlaces[place])}
      tweaks={
        <>
          <TweakChoice
            label="Button"
            value={place}
            options={Object.keys(geniePlaces) as GeniePlace[]}
            onChange={setPlace}
          />
          <TweakRange label="Duration" value={duration} min={300} max={2400} step={20} unit="ms" onChange={setDuration} />
        </>
      }
    >
      <GenieDialog
        duration={duration}
        title="New project"
        description="Give it a name now. You can change everything later."
        trigger={
          <TastefulButton>
            <Plus aria-hidden="true" />
            New project
          </TastefulButton>
        }
      >
        {(close) => (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              close();
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photos[0].src} alt={photos[0].alt} className="aspect-[2/1] w-full rounded-lg object-cover" />
            <label className="mt-5 block text-sm font-medium">
              Name
              <input name="project" defaultValue="Desert notes" autoComplete="off" className={genieField} />
            </label>
            <div className="mt-6 flex justify-end gap-2">
              <TastefulButton variant="light" onClick={close}>
                Cancel
              </TastefulButton>
              <TastefulButton type="submit">Create</TastefulButton>
            </div>
          </form>
        )}
      </GenieDialog>
    </Demo>
  );
}

export function GeniePhotosExample() {
  return (
    <Example>
      <ul className="flex flex-wrap justify-center gap-3">
        {photos.map((photo) => (
          <li key={photo.src}>
            <GenieDialog
              title={photo.alt}
              className="max-w-xl"
              trigger={
                <button
                  type="button"
                  aria-label={`Open photo: ${photo.alt}`}
                  className="block cursor-pointer overflow-hidden rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.src} alt="" className="size-20 object-cover sm:size-24" />
                </button>
              }
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.src} alt={photo.alt} className="aspect-[3/2] w-full rounded-lg object-cover" />
            </GenieDialog>
          </li>
        ))}
      </ul>
    </Example>
  );
}

export function GenieControlledExample() {
  const [open, setOpen] = useState(false);
  const badge = useRef<HTMLSpanElement>(null);

  return (
    <Example>
      <div className="flex w-full max-w-md items-center justify-between gap-4">
        <button type="button" onClick={() => setOpen(true)} className={demoToggle}>
          Run the export
        </button>
        <span ref={badge} className="rounded-full bg-muted px-3 py-1 text-xs font-medium">
          Exports
        </span>
      </div>
      <GenieDialog
        open={open}
        onOpenChange={setOpen}
        origin={badge}
        title="Your export is ready"
        description="This one came out of the Exports badge, not the button you pressed."
      >
        <TastefulButton onClick={() => setOpen(false)}>Done</TastefulButton>
      </GenieDialog>
    </Example>
  );
}

function GenieDialogThumbnail() {
  return (
    <svg viewBox="0 0 240 180" aria-hidden="true" className="w-full max-w-48">
      <path
        d="M36 14H204C212 14 216 18 216 26C216 92 142 92 142 146H98C98 92 24 92 24 26C24 18 28 14 36 14Z"
        className="fill-background stroke-border"
      />
      <path d="M46 34H128" className="stroke-foreground" strokeWidth="6" strokeLinecap="round" />
      <path d="M48 50H176M58 64H182" className="stroke-foreground/20" strokeWidth="5" strokeLinecap="round" />
      <rect x="90" y="142" width="60" height="24" rx="8" className="fill-foreground" />
      <path d="M108 154H132" className="stroke-background" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

const corners = ["right", "left"] as const;

function GeniePlayerDemo() {
  const [corner, setCorner] = useState<(typeof corners)[number]>("right");
  const [miniWidth, setMiniWidth] = useState(280);
  const [duration, setDuration] = useState(620);

  return (
    <Demo
      tweaks={
        <>
          <TweakChoice label="Corner" value={corner} options={corners} onChange={setCorner} />
          <TweakRange label="Mini width" value={miniWidth} min={200} max={360} step={20} unit="px" onChange={setMiniWidth} />
          <TweakRange label="Duration" value={duration} min={300} max={2400} step={20} unit="ms" onChange={setDuration} />
        </>
      }
    >
      <div className="grid w-full max-w-2xl gap-4">
        <GeniePlayer
          src="/reel.mp4"
          label="Colors in motion"
          corner={corner}
          miniWidth={miniWidth}
          duration={duration}
          autoPlay
          muted
          loop
        />
        <p className="text-center text-xs leading-5 text-muted-foreground">
          Scroll down this page while it plays, then come back up.
        </p>
      </div>
    </Demo>
  );
}

const lemon = objects[2];
const sneaker = objects[3];

function AddToCartDemo() {
  const [duration, setDuration] = useState(700);
  const [count, setCount] = useState(0);
  const picture = useRef<HTMLImageElement>(null);
  const cart = useRef<HTMLButtonElement>(null);

  return (
    <Demo
      action={<TweakAction onClick={() => setCount(0)}>Empty cart</TweakAction>}
      tweaks={
        <TweakRange label="Duration" value={duration} min={300} max={2400} step={20} unit="ms" onChange={setDuration} />
      }
    >
      <div className="w-full max-w-lg">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <p className="text-sm font-medium">Corner Shop</p>
          <CartButton ref={cart} count={count} />
        </div>
        <div className="mt-6 grid items-center gap-6 sm:grid-cols-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={picture} src={sneaker.src} alt={sneaker.alt} className="aspect-square w-full rounded-2xl object-cover" />
          <div>
            <p className="text-lg font-semibold tracking-tight">Sky Runner</p>
            <p className="mt-1 text-sm text-muted-foreground">Light blue, size 42</p>
            <p className="mt-3 text-sm font-medium tabular-nums">$84.00</p>
            <AddToCart
              image={picture}
              cart={cart}
              duration={duration}
              onAdd={() => undefined}
              onLand={() => setCount((value) => value + 1)}
              className="mt-5 w-full"
            />
          </div>
        </div>
      </div>
    </Demo>
  );
}

const products = [
  { name: "Apple", price: "$0.60", image: objects[1] },
  { name: "Lemon", price: "$0.45", image: lemon },
  { name: "Orange", price: "$0.80", image: objects[4] },
];

function ShopItem({
  product,
  cart,
  onLand,
}: {
  product: (typeof products)[number];
  cart: React.RefObject<HTMLButtonElement | null>;
  onLand: () => void;
}) {
  const picture = useRef<HTMLImageElement>(null);

  return (
    <li>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={picture} src={product.image.src} alt={product.image.alt} className="aspect-square w-full rounded-xl object-cover" />
      <p className="mt-2 flex justify-between text-sm">
        {product.name}
        <span className="text-muted-foreground tabular-nums">{product.price}</span>
      </p>
      <AddToCart
        image={picture}
        cart={cart}
        aria-label={`Add ${product.name} to cart`}
        onAdd={() => undefined}
        onLand={onLand}
        className="mt-2 h-9 w-full rounded-lg px-2 text-xs"
      >
        Add
      </AddToCart>
    </li>
  );
}

export function CartGridExample() {
  const [count, setCount] = useState(2);
  const cart = useRef<HTMLButtonElement>(null);

  return (
    <Example>
      <div className="w-full max-w-md">
        <div className="mb-4 flex justify-end">
          <CartButton ref={cart} count={count} />
        </div>
        <ul className="grid grid-cols-3 gap-3 sm:gap-4">
          {products.map((product) => (
            <ShopItem key={product.name} product={product} cart={cart} onLand={() => setCount((value) => value + 1)} />
          ))}
        </ul>
      </div>
    </Example>
  );
}

const galleryPhotos = [photos[0], photos[1], ...greens.slice(1).map(({ src, alt }) => ({ src, alt }))];
const thumbSides = ["bottom", "left"] as const;

function GenieGalleryDemo() {
  const [thumbs, setThumbs] = useState<(typeof thumbSides)[number]>("bottom");
  const [duration, setDuration] = useState(640);

  return (
    <Demo
      tweaks={
        <>
          <TweakChoice label="Thumbnails" value={thumbs} options={thumbSides} onChange={setThumbs} />
          <TweakRange label="Duration" value={duration} min={300} max={2400} step={20} unit="ms" onChange={setDuration} />
        </>
      }
    >
      <GenieGallery images={galleryPhotos} label="Places and greens" thumbs={thumbs} duration={duration} className="max-w-xl" />
    </Demo>
  );
}

const colorways = [
  { name: "Lime", image: objects[0] },
  { name: "Red", image: objects[1] },
  { name: "Blue", image: objects[3] },
];

export function GalleryControlledExample() {
  const [index, setIndex] = useState(0);

  return (
    <Example>
      <div className="grid w-full max-w-sm gap-4">
        <div className="flex justify-center gap-1">
          {colorways.map(({ name }, item) => (
            <button key={name} type="button" aria-pressed={item === index} onClick={() => setIndex(item)} className={demoToggle}>
              {name}
            </button>
          ))}
        </div>
        <GenieGallery
          images={colorways.map(({ image }) => ({ src: image.src, alt: image.alt }))}
          label="Colors"
          index={index}
          onIndexChange={setIndex}
        />
      </div>
    </Example>
  );
}

const dockWeek = ["Mon", "Tue", "Wed", "Thu", "Fri"];

const dockItems = [
  {
    id: "notes",
    title: "Notes",
    icon: <NotebookPen aria-hidden="true" />,
    content: (
      <textarea
        aria-label="Notes"
        defaultValue={"Things to try\n\n- Type here, then minimize me\n- Bring me back from the dock"}
        className="block min-h-44 w-full resize-none bg-transparent p-4 text-base leading-6 outline-none sm:text-sm"
      />
    ),
  },
  {
    id: "photo",
    title: "Photo",
    icon: <ImageIcon aria-hidden="true" />,
    content: (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={photos[1].src} alt={photos[1].alt} className="block h-44 w-full object-cover sm:h-full sm:max-h-52" />
    ),
  },
  {
    id: "tasks",
    title: "Tasks",
    icon: <ListTodo aria-hidden="true" />,
    content: (
      <ul className="grid gap-3 p-4 text-sm">
        {["Pick a cover photo", "Write the caption", "Post it"].map((task, index) => (
          <li key={task}>
            <label className="flex cursor-pointer items-center gap-2.5">
              <input type="checkbox" defaultChecked={index === 0} className="size-4 accent-primary" />
              {task}
            </label>
          </li>
        ))}
      </ul>
    ),
  },
  {
    id: "week",
    title: "This week",
    icon: <CalendarDays aria-hidden="true" />,
    content: (
      <ol className="grid grid-cols-5 gap-2 p-4 text-center text-xs text-muted-foreground">
        {dockWeek.map((day, index) => (
          <li key={day} className="grid gap-2">
            {day}
            <span
              className={cn(
                "grid h-14 place-items-center rounded-lg bg-muted text-sm font-medium text-foreground tabular-nums",
                index === 2 && "bg-primary text-primary-foreground",
              )}
            >
              {21 + index}
            </span>
          </li>
        ))}
      </ol>
    ),
  },
];

function GenieDockDemo() {
  const [duration, setDuration] = useState(600);
  const [minimized, setMinimized] = useState<string[]>([]);

  return (
    <Demo
      action={
        <TweakAction onClick={() => setMinimized(minimized.length ? [] : dockItems.map(({ id }) => id))}>
          {minimized.length ? "Open all" : "Minimize all"}
        </TweakAction>
      }
      tweaks={
        <TweakRange label="Duration" value={duration} min={300} max={2400} step={20} unit="ms" onChange={setDuration} />
      }
    >
      <GenieDock
        items={dockItems}
        label="Desk"
        minimized={minimized}
        onMinimizedChange={setMinimized}
        duration={duration}
        className="max-w-2xl"
      />
    </Demo>
  );
}

function GeniePlayerThumbnail() {
  return (
    <div className="relative aspect-video w-full max-w-64">
      <div className="absolute inset-0 rounded-xl border-2 border-dashed border-foreground/15" />
      <div className="absolute -right-3 -bottom-4 aspect-video w-1/2 overflow-hidden rounded-lg shadow-lg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photos[0].src} alt="" className="size-full object-cover" />
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid size-8 place-items-center rounded-full bg-black/60 text-white">
            <Play aria-hidden="true" className="size-3.5 fill-current" />
          </span>
        </span>
      </div>
    </div>
  );
}

function AddToCartThumbnail() {
  return (
    <div className="relative">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={sneaker.src} alt="" className="size-36 rounded-2xl object-cover" />
      <div inert className="absolute -top-4 -right-6">
        <CartButton count={1} className="shadow-lg" />
      </div>
    </div>
  );
}

async function checkCoupon(code: string) {
  await new Promise((resolve) => setTimeout(resolve, 700));
  if (code !== "WELCOME20") throw new Error("That code isn't valid. Try WELCOME20.");
}

const checkoutItems = [{ name: "Sky Runner", detail: "Light blue, size 42", price: 84, image: sneaker.src }];
const checkoutDetails = {
  email: "maya@example.com",
  name: "Maya Okafor",
  address: "14 Marina Road",
  city: "Lagos",
  postcode: "101241",
};
const ticketColors = { Yellow: "#ffd23f", Mint: "#7fe3b5", Pink: "#ffb3cf" };
const ticketColorNames = ["Yellow", "Mint", "Pink"] as const;

function CheckoutFormDemo() {
  const [run, setRun] = useState(0);
  const [color, setColor] = useState<(typeof ticketColorNames)[number]>("Yellow");
  const [refuse, setRefuse] = useState(false);

  return (
    <Demo
      className="p-4 sm:p-8"
      action={<TweakAction onClick={() => setRun((value) => value + 1)}>Reset</TweakAction>}
      tweaks={
        <>
          <TweakChoice label="Ticket" value={color} options={ticketColorNames} onChange={setColor} />
          <TweakSwitch label="Refuse the code" checked={refuse} onChange={setRefuse} />
        </>
      }
    >
      <CheckoutForm
        key={run}
        items={checkoutItems}
        defaultDetails={checkoutDetails}
        defaultCode="WELCOME20"
        payment="Visa ending 4242"
        ticket={ticketColors[color]}
        successMessage="Demo order placed. Nothing was charged."
        onClaim={async (code) => {
          await new Promise((resolve) => setTimeout(resolve, 600));
          if (refuse) throw new Error("This code has expired.");
          if (code !== "WELCOME20") throw new Error("That code isn't valid. Try WELCOME20.");
          return { amount: 16.8, label: "20% off" };
        }}
        onSubmit={() => new Promise((resolve) => setTimeout(resolve, 1200))}
      />
    </Demo>
  );
}

function CouponTicketDemo() {
  const [run, setRun] = useState(0);
  const [color, setColor] = useState<(typeof ticketColorNames)[number]>("Yellow");
  const [refuse, setRefuse] = useState(false);

  return (
    <Demo
      className="p-4 sm:p-10"
      action={<TweakAction onClick={() => setRun((value) => value + 1)}>Reset</TweakAction>}
      tweaks={
        <>
          <TweakChoice label="Ticket" value={color} options={ticketColorNames} onChange={setColor} />
          <TweakSwitch label="Refuse the code" checked={refuse} onChange={setRefuse} />
        </>
      }
    >
      <CouponTicket
        key={run}
        title="20% off"
        description="Your next order, until 31 January"
        defaultCode="WELCOME20"
        ticket={ticketColors[color]}
        onClaim={async (code) => {
          if (refuse) {
            await new Promise((resolve) => setTimeout(resolve, 600));
            throw new Error("This code has expired.");
          }
          await checkCoupon(code);
        }}
      />
    </Demo>
  );
}

const offers = [
  { title: "Free shipping", description: "On any order", code: "SHIPFREE", ticket: ticketColors.Mint },
  { title: "$10 off", description: "When you spend $50", code: "TENOFF", ticket: ticketColors.Pink },
];

export function CouponOffersExample() {
  return (
    <Example>
      <div className="grid w-full max-w-lg gap-5">
        {offers.map((offer) => (
          <CouponTicket
            key={offer.code}
            title={offer.title}
            description={offer.description}
            defaultCode={offer.code}
            ticket={offer.ticket}
            onClaim={async (code) => {
              await new Promise((resolve) => setTimeout(resolve, 600));
              if (code !== offer.code) throw new Error(`That code isn't valid. Try ${offer.code}.`);
            }}
          />
        ))}
      </div>
    </Example>
  );
}

const digits = "0123456789";

const flightColumns: SplitFlapColumn[] = [
  { label: "Time", length: 5, characters: `${digits}:`, className: "text-[#ffd043]" },
  { label: "Destination", length: 10 },
  { label: "Flight", length: 5, wideOnly: true },
  { label: "Gate", length: 3 },
  { label: "Remarks", length: 8, className: "text-[#ffd043]" },
];

const destinations = [
  "Tokyo", "Lisbon", "New York", "Singapore", "Reykjavik", "Cape Town", "Seoul", "Istanbul",
  "New Delhi", "Berlin", "Toronto", "Sydney", "Dubai", "Paris",
];

function clockAt(minute: number) {
  const time = minute % 1440;
  return `${String(Math.floor(time / 60)).padStart(2, "0")}:${String(time % 60).padStart(2, "0")}`;
}

function flightAt(index: number, position: number) {
  const status = index % 5 === 3 ? "Delayed" : "On time";
  return {
    values: [
      clockAt(545 + index * 7 + (index % 3) * 2),
      destinations[index % destinations.length],
      `${["UC", "FN", "KA", "LX"][index % 4]}${100 + ((index * 137) % 900)}`,
      `${"ABC"[index % 3]}${((index * 7) % 24) + 1}`,
      position === 0 ? "Boarding" : status,
    ],
    blinking: position === 0,
  };
}

const flightRows = 6;
const blankFlights = Array.from({ length: flightRows }, () => ({ values: [] }));

function SplitFlapDemo() {
  const [first, setFirst] = useState(-1);
  const [speed, setSpeed] = useState(60);
  const [sound, setSound] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setFirst((value) => value + 1), first < 0 ? 500 : 9000);
    return () => clearTimeout(timer);
  }, [first]);

  return (
    <Demo
      className="p-3 sm:p-8"
      action={<TweakAction onClick={() => setFirst((value) => value + 1)}>Next flight</TweakAction>}
      tweaks={
        <>
          <TweakRange label="Time per flap" value={speed} min={30} max={200} step={10} unit="ms" onChange={setSpeed} />
          <TweakSwitch label="Sound" checked={sound} onChange={setSound} />
        </>
      }
    >
      <SplitFlapBoard
        label="Departures"
        columns={flightColumns}
        rows={
          first < 0
            ? blankFlights
            : Array.from({ length: flightRows }, (_, position) => flightAt(first + position, position))
        }
        speed={speed}
        sound={sound}
        header={
          <>
            <span className="text-[1.5em] leading-none font-semibold tracking-tight">Departures</span>
            <SplitFlap
              value={clockAt(538 + Math.max(0, first) * 7)}
              characters={`${digits}:`}
              speed={speed}
              sound={sound}
            />
          </>
        }
      />
    </Demo>
  );
}

const clockShells = {
  Black: "#2f2f2f",
  Cream: "#e6dcc3",
  Orange: "#e8481a",
  Blue: "#3f6480",
  Green: "#3f6b50",
} as const;
const clockShellNames = Object.keys(clockShells) as (keyof typeof clockShells)[];

export function SplitFlapClockExample() {
  const [shell, setShell] = useState<keyof typeof clockShells>("Orange");
  const [seconds, setSeconds] = useState(true);
  const [hour12, setHour12] = useState(false);
  const [sound, setSound] = useState(false);

  return (
    <div className="mt-6">
      <Demo
        className="p-4 sm:p-8"
        tweaks={
          <>
            <TweakChoice label="Body" value={shell} options={clockShellNames} onChange={setShell} />
            <div className="flex flex-wrap gap-x-10 gap-y-5">
              <TweakSwitch label="Seconds" checked={seconds} onChange={setSeconds} />
              <TweakSwitch label="12-hour" checked={hour12} onChange={setHour12} />
              <TweakSwitch label="Sound" checked={sound} onChange={setSound} />
            </div>
          </>
        }
      >
        <div className="w-full max-w-2xl" style={{ "--shell": clockShells[shell] } as CSSProperties}>
          <SplitFlapClock seconds={seconds} hour12={hour12} sound={sound} className="[--shell:inherit]" />
        </div>
      </Demo>
    </div>
  );
}

export function SplitFlapWorldExample() {
  return (
    <Example>
      <div className="grid w-full gap-6 sm:grid-cols-3">
        <SplitFlapClock label="New York" timeZone="America/New_York" hour12 className="[--shell:#3f6480]" />
        <SplitFlapClock label="London" timeZone="Europe/London" hour12 className="[--shell:#e6dcc3]" />
        <SplitFlapClock label="Tokyo" timeZone="Asia/Tokyo" hour12 className="[--shell:#a33b3b]" />
      </div>
    </Example>
  );
}

export function SplitFlapCounterExample() {
  const [count, setCount] = useState(1);

  return (
    <Example>
      <div className="grid justify-items-center gap-8">
        <SplitFlap value={String(count)} characters={digits} speed={260} className="text-[9rem]" />
        <TastefulButton onClick={() => setCount((value) => (value + 1) % 10)}>Flip</TastefulButton>
      </div>
    </Example>
  );
}

export function SplitFlapMessageExample() {
  const [message, setMessage] = useState("Hello");

  return (
    <Example>
      <div className="grid w-full max-w-lg justify-items-center gap-8">
        <SplitFlap value={message} length={10} className="text-[1.5rem] sm:text-[2.5rem]" />
        <input
          aria-label="Message"
          value={message}
          maxLength={10}
          onChange={(event) => setMessage(event.target.value)}
          className="h-10 w-full max-w-60 rounded-md border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
    </Example>
  );
}

export function SplitFlapColorsExample() {
  return (
    <Example>
      <div className="grid justify-items-center gap-5 text-[2rem] sm:text-[3rem]">
        <SplitFlap value="Gate 7" className="text-[#1a1a1a] [--flap:#ffc400]" />
        <SplitFlap value="Arrive" className="[--flap:#1d3f8f]" />
        <SplitFlap value="Closed" className="[--flap:#a3201c]" />
      </div>
    </Example>
  );
}

const tunnelColors = { Red: "#ff2a12", Amber: "#ffae1a", Green: "#38ff7a", Ice: "#9fd8ff" };
const tunnelColorNames = Object.keys(tunnelColors) as (keyof typeof tunnelColors)[];
const tunnelValues = ["Clock", "2027", "404", "HELLO"] as const;

function useClockDigits() {
  const [time, setTime] = useState("000000");

  useEffect(() => {
    const update = () => setTime(new Date().toTimeString().slice(0, 8).replaceAll(":", ""));
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, []);

  return time;
}

function DigitTunnelDemo() {
  const [shown, setShown] = useState<(typeof tunnelValues)[number]>("Clock");
  const [color, setColor] = useState<keyof typeof tunnelColors>("Red");
  const [speed, setSpeed] = useState(1);
  const [opening, setOpening] = useState(0);
  const time = useClockDigits();

  return (
    <Demo
      className="block p-0 sm:p-0"
      tweaks={
        <>
          <TweakChoice label="Value" value={shown} options={tunnelValues} onChange={setShown} />
          <TweakChoice label="Color" value={color} options={tunnelColorNames} onChange={setColor} />
          <TweakRange label="Speed" value={speed} min={-3} max={3} step={0.25} unit="×" decimals={2} onChange={setSpeed} />
          <TweakRange label="Opening" value={opening} min={0} max={0.9} step={0.05} decimals={2} onChange={setOpening} />
        </>
      }
    >
      <div className="w-full" style={{ color: tunnelColors[color] }}>
        <DigitTunnel
          key={color}
          value={shown === "Clock" ? time : shown}
          label={shown === "Clock" ? "The current time" : shown}
          speed={speed}
          opening={opening}
          className="h-[28rem] bg-black"
        />
      </div>
    </Demo>
  );
}

export function DigitTunnelCountdownExample() {
  const [left, setLeft] = useState(600);

  useEffect(() => {
    const timer = setInterval(() => setLeft((value) => (value > 0 ? value - 1 : 600)), 1000);
    return () => clearInterval(timer);
  }, []);

  const minutes = String(Math.floor(left / 60)).padStart(2, "0");
  const seconds = String(left % 60).padStart(2, "0");

  return (
    <div className="not-prose mt-6">
      <DigitTunnel value={`${minutes}-${seconds}`} label="Launching soon" className="h-96 bg-black text-amber-400" />
    </div>
  );
}

export function DigitTunnelLoadingExample() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setProgress((value) => (value >= 100 ? 0 : value + 1)), 90);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="not-prose mt-6">
      <DigitTunnel
        value={String(progress).padStart(3, "0")}
        label="Loading"
        opening={0.4}
        className="h-96 border border-foreground/10 bg-(--craft-surface) text-foreground"
      >
        <div
          role="progressbar"
          aria-label="Loading"
          aria-valuenow={progress}
          className="text-3xl font-semibold tabular-nums"
        >
          {progress}%
        </div>
      </DigitTunnel>
    </div>
  );
}

export function DigitTunnelNotFoundExample() {
  return (
    <div className="not-prose mt-6">
      <DigitTunnel value="404" label="Error 404" opening={0.6} className="h-[28rem] bg-black text-red-500">
        <div className="grid justify-items-center gap-4 text-center text-white">
          <p className="text-2xl font-semibold tracking-tight">This page is gone</p>
          <Link
            href="/"
            className="rounded-full bg-white px-4 py-2 text-sm font-medium text-black outline-offset-2 focus-visible:outline-2 focus-visible:outline-white"
          >
            Go home
          </Link>
        </div>
      </DigitTunnel>
    </div>
  );
}

export const componentDemos: Record<string, React.ComponentType> = {
  "particle-text": ParticleTextDemo,
  "split-flap": SplitFlapDemo,
  "digit-tunnel": DigitTunnelDemo,
  "flag-select": FlagSelectDemo,
  "card-form": CardFormDemo,
  "checkout-form": CheckoutFormDemo,
  "coupon-ticket": CouponTicketDemo,
  "profile-card": ProfileCardDemo,
  "avatar-group": AvatarGroupDemo,
  "signup-form": SignupFormDemo,
  "fold-gallery": FoldGalleryDemo,
  "blob-carousel": BlobCarouselDemo,
  "blob-morph-carousel": BlobMorphCarouselDemo,
  "silhouette-carousel": SilhouetteCarouselDemo,
  "film-burn-carousel": FilmBurnCarouselDemo,
  "page-turn-carousel": PageTurnCarouselDemo,
  "glass-wipe-carousel": GlassWipeCarouselDemo,
  "card-flip-carousel": CardFlipCarouselDemo,
  "ink-carousel": InkCarouselDemo,
  "depth-carousel": DepthCarouselDemo,
  "sleepy-dog-cta": () => <CharacterCtaDemo key="sleepy-dog-cta" slug="sleepy-dog-cta" />,
  "octopus-cta": () => <CharacterCtaDemo key="octopus-cta" slug="octopus-cta" />,
  "lighthouse-cta": () => <CharacterCtaDemo key="lighthouse-cta" slug="lighthouse-cta" />,
  "burrow-footer": BurrowFooterDemo,
  "giant-footer": GiantFooterDemo,
  "claw-footer": ClawFooterDemo,
  "timezone-picker": TimezonePickerDemo,
  "tasteful-button": TastefulButtonDemo,
  "tasteful-switch": TastefulSwitchDemo,
  "reveal-button": RevealButtonDemo,
  "metal-button": MetalButtonDemo,
  "roll-button": RollButtonDemo,
  "slide-button": SlideButtonDemo,
  "lock-button": LockButtonDemo,
  "latte-button": () => <SceneButtonDemo key="latte-button" slug="latte-button" />,
  "tube-button": () => <SceneButtonDemo key="tube-button" slug="tube-button" />,
  "table-button": () => <SceneButtonDemo key="table-button" slug="table-button" />,
  "press-button": () => <SceneButtonDemo key="press-button" slug="press-button" />,
  "fishing-button": () => <SceneButtonDemo key="fishing-button" slug="fishing-button" />,
  "hold-button": HoldButtonDemo,
  "genie-dialog": GenieDialogDemo,
  "genie-player": GeniePlayerDemo,
  "genie-dock": GenieDockDemo,
  "genie-gallery": GenieGalleryDemo,
  "add-to-cart": AddToCartDemo,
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
    case "film-burn-carousel":
      return <FilmBurnCarousel slides={film} label="Road trip photos" className="h-full" />;
    case "page-turn-carousel":
      return <PageTurnCarousel slides={album} label="Travel album" className="h-full" />;
    case "glass-wipe-carousel":
      return <GlassWipeCarousel slides={nights} label="Night photos" className="h-full" />;
    case "card-flip-carousel":
      return <CardFlipCarousel slides={seasons} label="Outdoor photos" className="h-full" />;
    case "ink-carousel":
      return <InkCarousel slides={weather} label="Weather photos" className="h-full" />;
    case "depth-carousel":
      return <DepthCarousel slides={scenes} label="Film scenes" className="h-full" />;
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
  if (slug === "split-flap") {
    return (
      <div inert className="grid justify-items-center gap-2 text-[2rem]">
        <SplitFlap value="Tokyo" />
        <SplitFlap value="09:41" className="text-[#ffd043]" />
      </div>
    );
  }
  if (slug === "digit-tunnel") {
    return (
      <div inert className="size-full">
        <DigitTunnel value="2027" className="h-full min-h-0 bg-black text-[#ff2a12]" />
      </div>
    );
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
  if (slug === "checkout-form") {
    return (
      <div inert className="w-3xl [zoom:0.5]">
        <CheckoutForm
          items={checkoutItems}
          defaultDetails={checkoutDetails}
          defaultCode="WELCOME20"
          payment="Visa ending 4242"
          onClaim={() => ({ amount: 16.8, label: "20% off" })}
          onSubmit={() => undefined}
        />
      </div>
    );
  }
  if (slug === "coupon-ticket") {
    return (
      <div inert className="w-[30rem] shrink-0 [zoom:0.65]">
        <CouponTicket
          title="20% off"
          description="Your next order, until 31 January"
          defaultCode="WELCOME20"
          onClaim={() => undefined}
        />
      </div>
    );
  }
  if (slug === "avatar-group") {
    return (
      <div inert>
        <AvatarGroup people={team} max={4} size={52} live={false} className="[--group-background:var(--craft-muted-surface)]" />
      </div>
    );
  }
  if (slug === "signup-form") {
    return (
      <div inert className="w-88 [zoom:0.6]">
        <SignupForm onSubmit={() => undefined} />
      </div>
    );
  }
  if (slug === "profile-card") {
    return (
      <div inert className="w-88 [zoom:0.6]">
        <ProfileCard live={false} download={false} profile={{ ...maya, location: undefined, website: undefined }} />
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
  if (slug === "film-burn-carousel") {
    return (
      <div inert className="size-full">
        <FilmBurnCarousel slides={film} controls={false} autoplay={3600} className="h-full" />
      </div>
    );
  }
  if (slug === "page-turn-carousel") {
    return (
      <div inert className="size-full">
        <PageTurnCarousel slides={album} controls={false} autoplay={3600} className="h-full" />
      </div>
    );
  }
  if (slug === "glass-wipe-carousel") {
    return (
      <div inert className="size-full">
        <GlassWipeCarousel slides={nights} controls={false} autoplay={3600} className="h-full" />
      </div>
    );
  }
  if (slug === "card-flip-carousel") {
    return (
      <div inert className="size-full">
        <CardFlipCarousel slides={seasons} controls={false} autoplay={3600} className="h-full" />
      </div>
    );
  }
  if (slug === "ink-carousel") {
    return (
      <div inert className="size-full">
        <InkCarousel slides={weather} controls={false} autoplay={3600} className="h-full" />
      </div>
    );
  }
  if (slug === "depth-carousel") {
    return (
      <div inert className="size-full">
        <DepthCarousel slides={scenes} look="ascii" controls={false} autoplay={3600} className="h-full" />
      </div>
    );
  }
  if (slug in characterCtas) {
    const { Cta, title, body, action } = characterCtas[slug as CharacterCtaSlug];
    return (
      <Miniature>
        <Cta title={title} action={action}>
          {body}
        </Cta>
      </Miniature>
    );
  }
  if (slug === "burrow-footer") {
    return (
      <Miniature>
        <BurrowFooter columns={burrowColumns} />
      </Miniature>
    );
  }
  if (slug === "giant-footer") {
    return (
      <Miniature>
        <GiantFooter title="Thanks for walking all the way down." columns={burrowColumns.slice(0, 3)} />
      </Miniature>
    );
  }
  if (slug === "claw-footer") {
    return <ClawFooter word="UICraft" letter={3} className="bg-transparent" />;
  }
  if (slug === "tasteful-button") {
    return (
      <div inert>
        <TastefulButton size="lg">
          View project
          <ArrowUpRight aria-hidden="true" />
        </TastefulButton>
      </div>
    );
  }
  if (slug === "tasteful-switch") {
    return (
      <div inert className="[zoom:1.6]">
        <TastefulSwitch defaultChecked size="lg" aria-label="Notifications" />
      </div>
    );
  }
  if (slug === "reveal-button") {
    return <RevealButtonThumbnail />;
  }
  if (slug === "metal-button") {
    return (
      <div inert className="relative flex items-center">
        <MetalLight color="#2f8dff" className="absolute -top-9 left-2 size-8 rounded-full bg-[#2f8dff] shadow-[0_0_28px_6px_#2f8dff80]" />
        <MetalButton>Continue</MetalButton>
        <MetalLight color="#ff5a36" className="absolute right-0 -bottom-9 size-8 rounded-full bg-[#ff5a36] shadow-[0_0_28px_6px_#ff5a3680]" />
      </div>
    );
  }
  if (slug === "roll-button") {
    return <RollButtonThumbnail />;
  }
  if (slug === "slide-button") {
    return (
      <div inert>
        <SlideButton onConfirm={() => undefined} className="[--slide-open:0.62]">
          Slide to book
        </SlideButton>
      </div>
    );
  }
  if (slug in sceneButtons) {
    return <SceneButtonThumbnail slug={slug as SceneSlug} />;
  }
  if (slug === "lock-button") {
    return <LockButtonThumbnail />;
  }
  if (slug === "hold-button") {
    return <HoldButtonThumbnail />;
  }
  if (slug === "genie-player") {
    return <GeniePlayerThumbnail />;
  }
  if (slug === "add-to-cart") {
    return <AddToCartThumbnail />;
  }
  if (slug === "genie-gallery") {
    return (
      <div inert className="w-full max-w-44">
        <GenieGallery images={galleryPhotos.slice(0, 3)} label="Photos" className="gap-2 [&_button]:max-w-9" />
      </div>
    );
  }
  if (slug === "genie-dock") {
    return (
      <div inert className="w-lg [zoom:0.5]">
        <GenieDock items={dockItems.slice(1, 3)} label="Desk" windowsClassName="grid-cols-2" />
      </div>
    );
  }
  if (slug === "genie-dialog") {
    return <GenieDialogThumbnail />;
  }
  if (slug === "timezone-picker") {
    return (
      <div inert className="w-full max-w-64">
        <TimezonePicker controls={false} animated={false} />
      </div>
    );
  }
  return null;
}
