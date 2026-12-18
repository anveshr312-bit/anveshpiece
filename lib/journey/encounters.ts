"use client";

export type EncounterPropId =
  | "lost-compass"
  | "shipyard-blueprint"
  | "classified-document"
  | "broken-mechanism"
  | "silent-receiver"
  | "sky-current"
  | "coating-bubble"
  | "captains-log";

export type EncounterSoundId =
  | "encounter-lost"
  | "encounter-water7"
  | "encounter-marineford"
  | "encounter-egghead"
  | "encounter-loguetown"
  | "encounter-skypiea"
  | "encounter-fishman"
  | "encounter-portfolio";

export interface EncounterVariant {
  dialogue: string[];
}

export interface EncounterLink {
  label: string;
  href: string;
}

export interface EncounterDefinition {
  id: string;
  destinationId: string;
  prop: EncounterPropId;
  accentColor: string;
  title: string;
  dialogue: string[];
  variants?: EncounterVariant[];
  availabilityNote: string;
  actionLabel: string;
  secondaryActionLabel?: string;
  soundId: EncounterSoundId;
  verifiedLink?: EncounterLink;
}

export const ENCOUNTERS: Record<string, EncounterDefinition> = {
  "lost-navigation": {
    id: "lost-navigation",
    destinationId: "lost-navigation",
    prop: "lost-compass",
    accentColor: "#D6AB58",
    title: "We're lost.",
    dialogue: [
      "We let Zoro handle the directions.",
      "We've passed this island three times.",
      "We're beginning to suspect that was the same seagull, too.",
    ],
    variants: [
      {
        dialogue: [
          "We asked Zoro to take the shortest route.",
          "That was yesterday.",
        ],
      },
      {
        dialogue: [
          "According to Zoro, we're nearly there.",
          "According to the compass, we're going backwards.",
        ],
      },
      {
        dialogue: [
          "The map says east.",
          "Zoro says left.",
          "The crew has voted to stop asking Zoro.",
        ],
      },
    ],
    availabilityNote: "This destination is still being built.",
    actionLabel: "Take back the map",
    soundId: "encounter-lost",
  },
  "water-7": {
    id: "water-7",
    destinationId: "water-7",
    prop: "shipyard-blueprint",
    accentColor: "#D6AB58",
    title: "SUPER! Bad timing.",
    dialogue: [
      "Franky took the shipyard apart for a renovation.",
      "He says it'll be SUPER when it's finished.",
      "He also said that three renovations ago.",
    ],
    variants: [
      {
        dialogue: [
          "Sanji and Zoro had a disagreement.",
          "The dry-dock bridge appears to have taken both sides.",
        ],
      },
    ],
    availabilityNote: "The Projects section is under construction.",
    actionLabel: "Back to the Sunny",
    soundId: "encounter-water7",
  },
  marineford: {
    id: "marineford",
    destinationId: "marineford",
    prop: "classified-document",
    accentColor: "#E08B7D",
    title: "Access denied.",
    dialogue: [
      "The Marines have classified these records.",
      "Apparently, arriving on a pirate ship didn't help our case.",
    ],
    availabilityNote: "The Experience section is being prepared.",
    actionLabel: "Make a quiet escape",
    soundId: "encounter-marineford",
  },
  egghead: {
    id: "egghead",
    destinationId: "egghead",
    prop: "broken-mechanism",
    accentColor: "#66BBD3",
    title: "A minor calculation error.",
    dialogue: [
      "Vegapunk upgraded the navigation system.",
      "It can now predict tomorrow's weather,",
      "but it has forgotten where the island is.",
    ],
    availabilityNote: "The Skills section is still in development.",
    actionLabel: "Try the old compass",
    soundId: "encounter-egghead",
  },
  loguetown: {
    id: "loguetown",
    destinationId: "loguetown",
    prop: "silent-receiver",
    accentColor: "#D6AB58",
    title: "No one's picking up.",
    dialogue: [
      "The Den Den Mushi is asleep.",
      "We tried waking it up.",
      "It put us on hold.",
    ],
    availabilityNote: "The full Contact experience is being prepared.",
    actionLabel: "Return to sea",
    soundId: "encounter-loguetown",
    verifiedLink: {
      label: "GitHub Repository",
      href: "https://github.com/anveshr312-bit/onepiece-portfolio-anvesh",
    },
  },
  skypiea: {
    id: "skypiea",
    destinationId: "skypiea",
    prop: "sky-current",
    accentColor: "#66BBD3",
    title: "The sky can wait.",
    dialogue: [
      "We found the Knock Up Stream.",
      "Unfortunately, it seems to be travelling in the opposite direction today.",
    ],
    availabilityNote: "The route to Skypiea is being restored.",
    actionLabel: "Stay on the ocean",
    soundId: "encounter-skypiea",
  },
  "fishman-island": {
    id: "fishman-island",
    destinationId: "fishman-island",
    prop: "coating-bubble",
    accentColor: "#66BBD3",
    title: "One small problem.",
    dialogue: [
      "Someone forgot to coat the ship.",
      "We could still go underwater.",
      "Coming back up is where things get complicated.",
    ],
    availabilityNote: "The underwater world is in development.",
    actionLabel: "Let's stay afloat",
    soundId: "encounter-fishman",
  },
  "professional-portfolio": {
    id: "professional-portfolio",
    destinationId: "professional-portfolio",
    prop: "captains-log",
    accentColor: "#D6AB58",
    title: "The captain's still writing it.",
    dialogue: [
      "The official records aren't quite ready.",
      "In the meantime, the crew insists that the scenic route is much more interesting.",
    ],
    variants: [
      {
        dialogue: [
          "The captain traded our draft ledger for a piece of meat.",
          "Negotiations are ongoing.",
        ],
      },
    ],
    availabilityNote: "The professional portfolio is coming soon.",
    actionLabel: "Set Sail",
    secondaryActionLabel: "Back to Menu",
    soundId: "encounter-portfolio",
  },
};

const lastVariantIndex = new Map<string, number>();

export function pickEncounterDialogue(encounter: EncounterDefinition): string[] {
  const pool: string[][] = [
    encounter.dialogue,
    ...(encounter.variants ? encounter.variants.map((v) => v.dialogue) : []),
  ];
  if (pool.length <= 1) return encounter.dialogue;

  const prev = lastVariantIndex.get(encounter.id) ?? -1;
  const candidates = pool.map((_, i) => i).filter((i) => i !== prev);
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  lastVariantIndex.set(encounter.id, chosen);
  return pool[chosen];
}

export function getEncounterById(id: string): EncounterDefinition | undefined {
  return ENCOUNTERS[id];
}
