"use client";

import React from "react";
import type { EncounterPropId } from "@/lib/journey/encounters";
import { LostCompass } from "./illustrations/LostCompass";
import { ShipyardBlueprint } from "./illustrations/ShipyardBlueprint";
import { ClassifiedDocument } from "./illustrations/ClassifiedDocument";
import { BrokenMechanism } from "./illustrations/BrokenMechanism";
import { SilentReceiver } from "./illustrations/SilentReceiver";
import { SkyCurrent } from "./illustrations/SkyCurrent";
import { CoatingBubble } from "./illustrations/CoatingBubble";
import { CaptainsLogProp } from "./illustrations/CaptainsLogProp";

interface EncounterIllustrationProps {
  prop: EncounterPropId;
  reducedMotion: boolean;
}

export function EncounterIllustration({
  prop,
  reducedMotion,
}: EncounterIllustrationProps) {
  switch (prop) {
    case "lost-compass":
      return <LostCompass reducedMotion={reducedMotion} />;
    case "shipyard-blueprint":
      return <ShipyardBlueprint reducedMotion={reducedMotion} />;
    case "classified-document":
      return <ClassifiedDocument reducedMotion={reducedMotion} />;
    case "broken-mechanism":
      return <BrokenMechanism reducedMotion={reducedMotion} />;
    case "silent-receiver":
      return <SilentReceiver reducedMotion={reducedMotion} />;
    case "sky-current":
      return <SkyCurrent reducedMotion={reducedMotion} />;
    case "coating-bubble":
      return <CoatingBubble reducedMotion={reducedMotion} />;
    case "captains-log":
      return <CaptainsLogProp reducedMotion={reducedMotion} />;
  }
}
