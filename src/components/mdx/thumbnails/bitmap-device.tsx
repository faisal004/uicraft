import { PixelTv } from "@/components/bitmap-device";

export function BitmapDeviceThumbnail() {
  return (
    <div inert className="@container-size grid h-full w-full place-items-center overflow-hidden">
      <div className="w-[min(100cqw,100cqh)]">
        <PixelTv interactive={false} defaultResolution={32} />
      </div>
    </div>
  );
}
