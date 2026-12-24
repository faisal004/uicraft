import { WeatherBitmapPreview } from "@/components/mdx/weather-bitmap";

export function WeatherBitmapThumbnail() {
  return (
    <div inert className="@container-size grid h-full w-full place-items-center overflow-hidden">
      <div className="w-[min(100cqw,94cqh)]">
        <WeatherBitmapPreview />
      </div>
    </div>
  );
}
