"use client";

export type DestinationStatus = "available" | "in-development" | "locked";

export interface DestinationDefinition {
  id: string;
  title: string;
  seaName: string;
  status: DestinationStatus;
  encounterId?: string;
  unlockRequirements?: string[];
  progressRange?: [number, number];
  coordinatesLabel: string;
  showInChart?: boolean;
}

export const DESTINATIONS: DestinationDefinition[] = [
  {
    id: "main-ocean",
    title: "Main Ocean",
    seaName: "Grand Line Open Sea",
    status: "available",
    coordinatesLabel: "0° N · Open Waters",
    showInChart: true,
  },
  {
    id: "prologue",
    title: "Prologue",
    seaName: "Harbor Mist",
    status: "available",
    coordinatesLabel: "Departure Chapter",
    showInChart: true,
  },
  {
    id: "water-7",
    title: "Water 7 / Projects",
    seaName: "Paradise · Dock One",
    status: "in-development",
    encounterId: "water-7",
    progressRange: [0.14, 0.23],
    coordinatesLabel: "Sector 14° E",
    showInChart: true,
  },
  {
    id: "marineford",
    title: "Marineford / Experience",
    seaName: "Tarai Current",
    status: "in-development",
    encounterId: "marineford",
    progressRange: [0.31, 0.40],
    coordinatesLabel: "Sector 31° S",
    showInChart: true,
  },
  {
    id: "egghead",
    title: "Egghead / Skills",
    seaName: "New World Frontier",
    status: "in-development",
    encounterId: "egghead",
    progressRange: [0.47, 0.56],
    coordinatesLabel: "Sector 48° W",
    showInChart: true,
  },
  {
    id: "loguetown",
    title: "Loguetown / Contact",
    seaName: "East Blue Gateway",
    status: "in-development",
    encounterId: "loguetown",
    progressRange: [0.63, 0.72],
    coordinatesLabel: "Sector 64° N",
    showInChart: true,
  },
  {
    id: "skypiea",
    title: "Skypiea",
    seaName: "White-White Sea (10,000m)",
    status: "locked",
    encounterId: "skypiea",
    unlockRequirements: ["Discover all 4 ancient Poneglyphs"],
    progressRange: [0.76, 0.84],
    coordinatesLabel: "Upper Sky Stream",
    showInChart: true,
  },
  {
    id: "fishman-island",
    title: "Fish-Man Island",
    seaName: "Ryugu Trench (10,000m Below)",
    status: "in-development",
    encounterId: "fishman-island",
    progressRange: [0.87, 0.94],
    coordinatesLabel: "Deep Trench",
    showInChart: true,
  },
  {
    id: "lost-navigation",
    title: "Uncharted Reef",
    seaName: "Drifting Current",
    status: "in-development",
    encounterId: "lost-navigation",
    progressRange: [0.07, 0.11],
    coordinatesLabel: "Off-Course Drift",
    showInChart: false,
  },
  {
    id: "professional-portfolio",
    title: "Professional Portfolio",
    seaName: "Captain's Edition",
    status: "in-development",
    encounterId: "professional-portfolio",
    coordinatesLabel: "Direct Edition",
    showInChart: true,
  },
];

export function getDestinationById(id: string): DestinationDefinition | undefined {
  return DESTINATIONS.find((d) => d.id === id);
}

export function getChartDestinations(): DestinationDefinition[] {
  return DESTINATIONS.filter((d) => d.showInChart !== false);
}

export function findDestinationNearProgress(
  cycleProgress: number,
  unlockedPoneglyphs: string[] = []
): DestinationDefinition | null {
  const norm = ((cycleProgress % 1.0) + 1.0) % 1.0;
  for (const dest of DESTINATIONS) {
    if (!dest.progressRange) continue;
    const [start, end] = dest.progressRange;
    if (norm >= start && norm <= end) {
      if (dest.id === "skypiea" && unlockedPoneglyphs.length >= 4) {
        return { ...dest, status: "in-development" };
      }
      return dest;
    }
  }
  return null;
}

export function resolveDestinationStatus(
  dest: DestinationDefinition,
  unlockedPoneglyphs: string[] = []
): DestinationStatus {
  if (dest.id === "skypiea" && unlockedPoneglyphs.length >= 4 && dest.status === "locked") {
    return "in-development";
  }
  return dest.status;
}
