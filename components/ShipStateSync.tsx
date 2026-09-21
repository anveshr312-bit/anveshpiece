"use client";

import React, { useEffect } from "react";
import { useScrollController } from "./ScrollController";
import { useShipState, ShipStateName } from "./3d/ShipStateManager";

// Map each zone index to a ShipStateName
// Zone 0: Hero    -> hero      (side view, ocean)
// Zone 1: Arsenal -> arsenal   (close-up, enlarged for hotspots)
// Zone 2: Archive -> projects  (sail away, distant)
// Zone 3: Horizon -> skypiea   (cloud buoyancy)
// Zone 4: Contact -> contact   (sunset sail)
const ZONE_TO_STATE_MAP: Record<number, ShipStateName> = {
    0: "hero",
    1: "arsenal",
    2: "projects",
    3: "skypiea",
    4: "contact",
};

export default function ShipStateSync() {
    const { currentZone } = useScrollController();
    const { setShipState, currentState } = useShipState();

    useEffect(() => {
        const targetState = ZONE_TO_STATE_MAP[currentZone] || "hero";
        if (currentState !== targetState) {
            setShipState(targetState);
        }
    }, [currentZone, currentState, setShipState]);

    return null; // Invisible syncing component
}
