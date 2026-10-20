import {
  DotMatrixTickerDemo,
  DotMatrixTickerPlayground,
  DotMatrixTickerStep,
} from "@/components/mdx/dot-matrix-ticker";
import {
  WorldClockBitmapOutcome,
  WorldClockBitmapWorkshop,
  WorldClockBoardDemo,
} from "@/components/mdx/world-clock-board";
import {
  TastefulButtonDemo,
  TastefulButtonPlayground,
  TastefulButtonProgression,
  TastefulButtonStepPreview,
} from "@/components/mdx/tasteful-button-demo";
import { WavingFlagDemo, WavingFlagPlayground, WavingFlagStep } from "@/components/mdx/waving-flag";
import {
  TextToParticlesDemo,
  TextToParticlesPlayground,
  TextToParticlesStep,
} from "@/components/mdx/text-to-particles";
import { ThanosSnapDemo } from "@/components/mdx/thanos-snap";
import { WeatherBitmap } from "@/components/mdx/weather-bitmap";
import { ImageBitmap } from "@/components/mdx/image-bitmap";
import { BitmapDevice } from "@/components/bitmap-device";
import { ViewTransitionDemo } from "@/components/mdx/view-transition-demo";
import {
  AsciiWaveFieldDemo,
  AsciiWaveFieldPlayground,
  AsciiWaveFieldStep,
} from "@/components/mdx/ascii-wave-field";
import { RollingCubesCraftDemo } from "@/components/mdx/rolling-cubes";
import { RollingCubesSource } from "@/components/mdx/rolling-cubes-source";
import { ThemeToggle } from "@/components/theme-toggle";
import { DotMatrixTickerThumbnail } from "@/components/mdx/thumbnails/dot-matrix-ticker";
import { TastefulButtonThumbnail } from "@/components/mdx/thumbnails/tasteful-button";
import { TextToParticlesThumbnail } from "@/components/mdx/thumbnails/text-to-particles";
import { ThanosSnapThumbnail } from "@/components/mdx/thumbnails/thanos-snap";
import { WavingFlagThumbnail } from "@/components/mdx/thumbnails/waving-flag";
import { WeatherBitmapThumbnail } from "@/components/mdx/thumbnails/weather-bitmap";
import { ImageBitmapThumbnail } from "@/components/mdx/thumbnails/image-bitmap";
import { BitmapDeviceThumbnail } from "@/components/mdx/thumbnails/bitmap-device";
import { WorldClockBoardThumbnail } from "@/components/mdx/thumbnails/world-clock-board";
import { ViewTransitionThumbnail } from "@/components/mdx/thumbnails/view-transition";
import { AsciiWaveFieldThumbnail } from "@/components/mdx/thumbnails/ascii-wave-field";
import { RollingCubesThumbnail } from "@/components/mdx/thumbnails/rolling-cubes";

export const mdxComponents = {
  TastefulButtonDemo,
  TastefulButtonPlayground,
  TastefulButtonProgression,
  TastefulButtonStepPreview,
  DotMatrixTickerDemo,
  DotMatrixTickerPlayground,
  DotMatrixTickerStep,
  WavingFlagDemo,
  WavingFlagPlayground,
  WavingFlagStep,
  TextToParticlesDemo,
  TextToParticlesPlayground,
  TextToParticlesStep,
  ThanosSnapDemo,
  WorldClockBoardDemo,
  WorldClockBitmapWorkshop,
  WorldClockBitmapOutcome,
  WeatherBitmap,
  ImageBitmap,
  BitmapDevice,
  ViewTransitionDemo,
  AsciiWaveFieldDemo,
  AsciiWaveFieldPlayground,
  AsciiWaveFieldStep,
  RollingCubesCraftDemo,
  RollingCubesSource,
  ThemeToggle,
};

export const previewCrafts: Record<string, React.ComponentType> = {
  "tasteful-button": TastefulButtonThumbnail,
  "dot-matrix-ticker": DotMatrixTickerThumbnail,
  "waving-flag": WavingFlagThumbnail,
  "text-to-particles": TextToParticlesThumbnail,
  "thanos-snap": ThanosSnapThumbnail,
  "world-clock-board": WorldClockBoardThumbnail,
  "weather-bitmap": WeatherBitmapThumbnail,
  "image-bitmap": ImageBitmapThumbnail,
  "bitmap-device": BitmapDeviceThumbnail,
  "view-transition": ViewTransitionThumbnail,
  "ascii-wave-field": AsciiWaveFieldThumbnail,
  "rolling-cubes": RollingCubesThumbnail,
};
