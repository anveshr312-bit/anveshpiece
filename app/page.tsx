import React from "react";
import { InitialLoadingShell } from "@/components/ui/InitialLoadingShell";
import { PortfolioRuntime } from "@/components/PortfolioRuntime";
import { OrientationGate } from "@/components/orientation/OrientationGate";

export default function Home() {
  return (
    <main className="relative bg-black h-[100dvh] w-[100dvw] max-w-full overflow-hidden select-none">
      <OrientationGate />
      <InitialLoadingShell />
      <PortfolioRuntime />
    </main>
  );
}
