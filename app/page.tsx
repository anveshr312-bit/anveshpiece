import { assetPath } from "@/lib/assetPath";
import { InitialLoadingShell } from "@/components/ui/InitialLoadingShell";
import { PortfolioRuntime } from "@/components/PortfolioRuntime";
import { OrientationGate } from "@/components/orientation/OrientationGate";

export default function Home() {
  return (
    <main className="relative bg-black h-[100dvh] w-[100dvw] max-w-full overflow-hidden select-none">
      <link rel="preload" as="image" crossOrigin="anonymous" href={assetPath("/images/optimized/world-map-v1.webp")} />
      <link rel="preload" as="fetch" crossOrigin="anonymous" href={assetPath("/models/thousand_sunny_v1.glb")} />
      <link rel="preload" as="image" crossOrigin="anonymous" href={assetPath("/images/optimized/waternormals-v1.webp")} />
      <link rel="preload" as="image" crossOrigin="anonymous" href={assetPath("/images/optimized/title-reflection-v1.webp")} />
      <OrientationGate />
      <InitialLoadingShell />
      <PortfolioRuntime />
    </main>
  );
}
