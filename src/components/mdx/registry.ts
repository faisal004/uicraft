import { createElement } from "react";
import {
  AvatarGroupListExample,
  BlobAnyColorExample,
  BlobMorphOneColorExample,
  ClawWordmarkExample,
  CouponOffersExample,
  FilmBurnColorExample,
  InkColorExample,
  DepthPlainExample,
  DigitTunnelCountdownExample,
  DigitTunnelLoadingExample,
  DigitTunnelNotFoundExample,
  CardFlipSingleExample,
  FlagCurrencyExample,
  FlagLanguageExample,
  FoldControlledExample,
  CartGridExample,
  GalleryControlledExample,
  GenieControlledExample,
  GeniePhotosExample,
  GlassWipeBlocksExample,
  HoldListExample,
  HoldPublishExample,
  LockFormExample,
  MetalFieldExample,
  MetalKindsExample,
  MetalPlayerExample,
  PageTurnPaperExample,
  ParticleHeadlineExample,
  ProfileAvatarExample,
  ProfileFollowExample,
  RevealColorsExample,
  RevealLinkExample,
  RollColorsExample,
  RollLinkExample,
  SplitFlapClockExample,
  SplitFlapColorsExample,
  SplitFlapCounterExample,
  SplitFlapMessageExample,
  SplitFlapWorldExample,
  SilhouetteTabsExample,
  SlideRetryExample,
  SwitchColorsExample,
  SwitchSettingsExample,
  TastefulColorsExample,
  TastefulLinkExample,
  TastefulSaveExample,
  TimezoneClockExample,
  TimezoneEventExample,
} from "@/components/library/demos";
import { PortraitMorph } from "@/components/mdx/portrait-morph";
import { LookbookHover } from "@/components/mdx/lookbook-hover";
import { MercuryMaze } from "@/components/mdx/mercury-maze";
import { MercuryThermometer } from "@/components/mdx/mercury-thermometer";
import { PinchFrame } from "@/components/mdx/pinch-frame";
import { GradientAvatarDemo } from "@/components/mdx/gradient-avatar";
import { BlobCarousel } from "@/components/mdx/blob-carousel";
import { BlobMorph } from "@/components/mdx/blob-morph";
import { SilhouetteMorph } from "@/components/mdx/silhouette-morph";
import { IconRemix } from "@/components/mdx/icon-remix";
import { TimezoneSky } from "@/components/mdx/timezone-sky";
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
import {
  TastefulTabsDemo,
  TastefulTabsPlayground,
  TastefulTabsStepPreview,
} from "@/components/mdx/tasteful-tabs-demo";
import { TastefulTabsThumbnail } from "@/components/mdx/thumbnails/tasteful-tabs";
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
import { ZigzagFold } from "@/components/mdx/zigzag-fold";
import {
  AsciiWaveFieldDemo,
  AsciiWaveFieldPlayground,
  AsciiWaveFieldStep,
} from "@/components/mdx/ascii-wave-field";
import { DigitZoomDemo } from "@/components/mdx/digit-zoom";
import { MultiWindowParticlesCraft } from "@/components/mdx/multi-window-particles";
import { MultiWindowThumbnail } from "@/components/mdx/thumbnails/multi-window-particles";
import { CertificateUnrollDemo, CertificateUnrollThumbnail } from "@/components/mdx/certificate-unroll";
import { EndlessStaircase } from "@/components/mdx/endless-staircase";
import { DigitZoomThumbnail } from "@/components/mdx/thumbnails/digit-zoom";
import { RooftopCity } from "@/components/mdx/rooftop-city";
import { RollingCubesCraftDemo } from "@/components/mdx/rolling-cubes";
import { SvgClawDemo } from "@/components/mdx/svg-claw";
import { SvgClawThumbnail } from "@/components/mdx/thumbnails/svg-claw";
import { LineLandscapes } from "@/components/mdx/line-landscapes";
import { TearOffTicket } from "@/components/mdx/tear-off-ticket";
import { VaultCard } from "@/components/mdx/vault-card";
import { HoldToShatter } from "@/components/mdx/hold-to-shatter";
import { GoldenBall } from "@/components/mdx/golden-ball";
import { WandDuel } from "@/components/mdx/wand-duel";
import { UmbrellaQr } from "@/components/mdx/umbrella-qr";
import { SundialQr } from "@/components/mdx/sundial-qr";
import { LilyPondQr } from "@/components/mdx/lily-pond-qr";
import { StadiumQr } from "@/components/mdx/stadium-qr";
import { TinyFarmQr } from "@/components/mdx/tiny-farm-qr";
import { ShatteredQr } from "@/components/mdx/shattered-qr";
import { ConfettiChaos } from "@/components/mdx/confetti-chaos";
import { TypeTunnelDemo, TypeTunnelThumbnail } from "@/components/mdx/type-tunnel";
import { WordSwapClawDemo } from "@/components/mdx/word-swap-claw";
import { WordSwapClawThumbnail } from "@/components/mdx/thumbnails/word-swap-claw";
import { GenieVideoDemo } from "@/components/mdx/genie-video";
import { GenieVideoFigure } from "@/components/mdx/genie-video-steps";
import { GenieVideoThumbnail } from "@/components/mdx/thumbnails/genie-video";
import { GenieMinimizeDemo } from "@/components/mdx/genie-minimize";
import { GenieMinimizeThumbnail } from "@/components/mdx/thumbnails/genie-minimize";
import { LiquidGlassDemo } from "@/components/mdx/liquid-glass";
import { LiquidGlassThumbnail } from "@/components/mdx/thumbnails/liquid-glass";
import { VideoBurstDemo } from "@/components/mdx/video-burst";
import { VideoBurstThumbnail } from "@/components/mdx/thumbnails/video-burst";
import {
  ConstraintExplainer,
  PullCordDemo,
  PullCordLoop,
  PullCordPlayground,
  PullCordStep,
  VerletExplainer,
} from "@/components/mdx/pull-cord";
import { PullCordThumbnail } from "@/components/mdx/thumbnails/pull-cord";
import { LanyardBadgeDemo } from "@/components/mdx/lanyard-badge";
import { LanyardBadgeThumbnail } from "@/components/mdx/thumbnails/lanyard-badge";
import { MainCharacterDemo } from "@/components/mdx/main-character";
import { MissedTrain } from "@/components/mdx/missed-train";
import { AgainstTheEscalator } from "@/components/mdx/against-the-escalator";
import { MainCharacterThumbnail } from "@/components/mdx/thumbnails/main-character";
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
  AvatarGroupListExample,
  BlobAnyColorExample,
  BlobMorphOneColorExample,
  SilhouetteTabsExample,
  SlideRetryExample,
  SwitchColorsExample,
  SwitchSettingsExample,
  TastefulColorsExample,
  TastefulLinkExample,
  TastefulSaveExample,
  ClawWordmarkExample,
  CouponOffersExample,
  FilmBurnColorExample,
  InkColorExample,
  DigitTunnelCountdownExample,
  DigitTunnelLoadingExample,
  DigitTunnelNotFoundExample,
  DepthPlainExample,
  CardFlipSingleExample,
  FlagCurrencyExample,
  FlagLanguageExample,
  FoldControlledExample,
  CartGridExample,
  GalleryControlledExample,
  GenieControlledExample,
  GeniePhotosExample,
  GlassWipeBlocksExample,
  HoldListExample,
  HoldPublishExample,
  LockFormExample,
  MetalFieldExample,
  MetalKindsExample,
  MetalPlayerExample,
  PageTurnPaperExample,
  ParticleHeadlineExample,
  ProfileAvatarExample,
  ProfileFollowExample,
  RevealColorsExample,
  RevealLinkExample,
  RollColorsExample,
  RollLinkExample,
  SplitFlapClockExample,
  SplitFlapColorsExample,
  SplitFlapCounterExample,
  SplitFlapMessageExample,
  SplitFlapWorldExample,
  TimezoneClockExample,
  TimezoneEventExample,
  PortraitMorph,
  LookbookHover,
  MercuryMaze,
  MercuryThermometer,
  PinchFrame,
  GradientAvatarDemo,
  BlobCarousel,
  BlobMorph,
  SilhouetteMorph,
  IconRemix,
  TimezoneSky,
  TastefulButtonDemo,
  TastefulButtonPlayground,
  TastefulButtonProgression,
  TastefulButtonStepPreview,
  TastefulTabsDemo,
  TastefulTabsPlayground,
  TastefulTabsStepPreview,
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
  ZigzagFold,
  AsciiWaveFieldDemo,
  AsciiWaveFieldPlayground,
  AsciiWaveFieldStep,
  RollingCubesCraftDemo,
  EndlessStaircase,
  DigitZoomDemo,
  MultiWindowParticlesCraft,
  CertificateUnrollDemo,
  RooftopCity,
  ThemeToggle,
  SvgClawDemo,
  LineLandscapes,
  TearOffTicket,
  VaultCard,
  HoldToShatter,
  GoldenBall,
  WandDuel,
  UmbrellaQr,
  SundialQr,
  LilyPondQr,
  ShatteredQr,
  TinyFarmQr,
  StadiumQr,
  ConfettiChaos,
  TypeTunnelDemo,
  WordSwapClawDemo,
  GenieVideoDemo,
  GenieVideoFigure,
  GenieMinimizeDemo,
  LiquidGlassDemo,
  VideoBurstDemo,
  PullCordDemo,
  PullCordStep,
  PullCordLoop,
  PullCordPlayground,
  VerletExplainer,
  ConstraintExplainer,
  LanyardBadgeDemo,
  MainCharacterDemo,
  MissedTrain,
  AgainstTheEscalator,
};

export const previewCrafts: Record<string, React.ComponentType> = {
  "portrait-morph": () => createElement(PortraitMorph, { thumbnail: true }),
  "lookbook-hover": () => createElement(LookbookHover, { thumbnail: true }),
  "mercury-maze": () => createElement(MercuryMaze, { thumbnail: true }),
  "mercury-thermometer": () => createElement(MercuryThermometer, { thumbnail: true }),
  "pinch-frame": () => createElement(PinchFrame, { thumbnail: true }),
  "gradient-avatar": () => createElement(GradientAvatarDemo, { thumbnail: true }),
  "blob-carousel": () => createElement(BlobCarousel, { thumbnail: true }),
  "blob-morph": () => createElement(BlobMorph, { thumbnail: true }),
  "silhouette-morph": () => createElement(SilhouetteMorph, { thumbnail: true }),
  "icon-remix": () => createElement(IconRemix, { thumbnail: true }),
  "timezone-sky": () => createElement(TimezoneSky, { thumbnail: true }),
  "svg-claw": SvgClawThumbnail,
  "line-landscapes": () => createElement(LineLandscapes, { thumbnail: true }),
  "tear-off-ticket": () => createElement(TearOffTicket, { thumbnail: true }),
  "vault-card": () => createElement(VaultCard, { thumbnail: true }),
  "hold-to-shatter": () => createElement(HoldToShatter, { thumbnail: true }),
  "golden-ball": () => createElement(GoldenBall, { thumbnail: true }),
  "wand-duel": () => createElement(WandDuel, { thumbnail: true }),
  "umbrella-qr": () => createElement(UmbrellaQr, { thumbnail: true }),
  "sundial-qr": () => createElement(SundialQr, { thumbnail: true }),
  "lily-pond-qr": () => createElement(LilyPondQr, { thumbnail: true }),
  "stadium-qr": () => createElement(StadiumQr, { thumbnail: true }),
  "tiny-farm-qr": () => createElement(TinyFarmQr, { thumbnail: true }),
  "shattered-qr": () => createElement(ShatteredQr, { thumbnail: true }),
  "confetti-chaos": () => createElement(ConfettiChaos, { thumbnail: true }),
  "type-tunnel": TypeTunnelThumbnail,
  "word-swap-claw": WordSwapClawThumbnail,
  "genie-video": GenieVideoThumbnail,
  "genie-minimize": GenieMinimizeThumbnail,
  "liquid-glass": LiquidGlassThumbnail,
  "video-burst": VideoBurstThumbnail,
  "pull-cord": PullCordThumbnail,
  "lanyard-badge": LanyardBadgeThumbnail,
  "main-character": MainCharacterThumbnail,
  "missed-train": () => createElement(MissedTrain, { thumbnail: true }),
  "against-the-escalator": () => createElement(AgainstTheEscalator, { thumbnail: true }),
  "tasteful-button": TastefulButtonThumbnail,
  "tasteful-tabs": TastefulTabsThumbnail,
  "dot-matrix-ticker": DotMatrixTickerThumbnail,
  "waving-flag": WavingFlagThumbnail,
  "text-to-particles": TextToParticlesThumbnail,
  "thanos-snap": ThanosSnapThumbnail,
  "world-clock-board": WorldClockBoardThumbnail,
  "weather-bitmap": WeatherBitmapThumbnail,
  "image-bitmap": ImageBitmapThumbnail,
  "bitmap-device": BitmapDeviceThumbnail,
  "view-transition": ViewTransitionThumbnail,
  "zigzag-fold": () => createElement(ZigzagFold, { thumbnail: true }),
  "ascii-wave-field": AsciiWaveFieldThumbnail,
  "rolling-cubes": RollingCubesThumbnail,
  "endless-staircase": () => createElement(EndlessStaircase, { thumbnail: true }),
  "digit-zoom": DigitZoomThumbnail,
  "multi-window-particles": MultiWindowThumbnail,
  "certificate-unroll": CertificateUnrollThumbnail,
  "rooftop-city": () => createElement(RooftopCity, { thumbnail: true }),
};
