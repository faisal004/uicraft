import { IconGallery } from "@/components/icons-3d/icon-gallery";

const samples = ["bell-fuzzy", "star-sticker", "heart-glass", "rocket-pixel", "gift-puffy", "camera-patch"];

export function IconRemix({ thumbnail = false }: { thumbnail?: boolean }) {
  if (!thumbnail) {
    return (
      <div className="self-start">
        <IconGallery />
      </div>
    );
  }

  return (
    <div aria-hidden="true" className="grid w-full max-w-72 grid-cols-3">
      {samples.map((sample) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={sample} src={`/assets/icon-remix/${sample}.png`} alt="" width={240} height={240} loading="lazy" className="w-full" />
      ))}
    </div>
  );
}
