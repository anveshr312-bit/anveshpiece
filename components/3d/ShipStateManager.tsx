"use client";

import React, { createContext, useContext, useState, ReactNode } from "react";
import * as THREE from "three";

export type ShipStateName = "hero" | "voyage" | "skypiea" | "arsenal" | "projects" | "contact";

export interface ShipStateConfig {
    position: [number, number, number];
    rotation: [number, number, number];
    scale: number;
    cameraPosition: [number, number, number];
    cameraTarget?: [number, number, number];
    oceanSpeed: number;
    oceanPitch: number;
    oceanHeight: number;
    lightPreset: "cinematic" | "bright" | "sunset" | "arsenal";
    interactionMode: "none" | "orbit";
    isMaskActive: boolean;
    animationIntensity: {
        bobbing: number;
        sway: number;
        waveDisplacementScale: number;
    };
}

export const SHIP_STATES: Record<ShipStateName, ShipStateConfig> = {
    hero: {
        position: [-3.1, -6.02, 9.1],
        rotation: [0, 2.22, 0],
        scale: 0.0006,
        cameraPosition: [0, 2, 12],
        oceanSpeed: 0.8,
        oceanPitch: -0.30,
        oceanHeight: 3.0,
        lightPreset: "cinematic",
        interactionMode: "none",
        isMaskActive: true,
        animationIntensity: { bobbing: 1.0, sway: 1.0, waveDisplacementScale: 0.22 },
    },
    voyage: {
        position: [0.0, -20.01, 0.0],
        rotation: [0, Math.PI / 6, 0],
        scale: 0.0004,
        cameraPosition: [0, 2, 12],
        oceanSpeed: 0.8,
        oceanPitch: -0.30,
        oceanHeight: 3.0,
        lightPreset: "cinematic",
        interactionMode: "none",
        isMaskActive: true,
        animationIntensity: { bobbing: 1.0, sway: 1.0, waveDisplacementScale: 0.22 },
    },
    skypiea: {
        position: [0, 0, 0],
        rotation: [0, Math.PI / 2, 0],
        scale: 0.0005,
        cameraPosition: [0, 2, 12],
        oceanSpeed: 0.0,
        oceanPitch: 0.0,
        oceanHeight: 1.0,
        lightPreset: "bright",
        interactionMode: "none",
        isMaskActive: false,
        animationIntensity: { bobbing: 1.0, sway: 1.0, waveDisplacementScale: 0.0 },
    },
    arsenal: {
        position: [-3.1, -6.02, 9.1],
        rotation: [0, 2.22, 0],
        scale: 0.0006,
        cameraPosition: [-0.62, 1.1, 11.42], // 20% dolly-in along the precise view vector
        oceanSpeed: 0.8,
        oceanPitch: -0.30,
        oceanHeight: 3.0,
        lightPreset: "cinematic",
        interactionMode: "none",
        isMaskActive: true,
        animationIntensity: { bobbing: 1.0, sway: 1.0, waveDisplacementScale: 0.22 },
    },
    projects: {
        position: [-4.0, -33.94, -2.0],
        rotation: [0, Math.PI / 3, 0],
        scale: 0.00035,
        cameraPosition: [0, 2, 12],
        oceanSpeed: 0.8,
        oceanPitch: -0.30,
        oceanHeight: 3.0,
        lightPreset: "sunset",
        interactionMode: "none",
        isMaskActive: true,
        animationIntensity: { bobbing: 1.0, sway: 1.0, waveDisplacementScale: 0.22 },
    },
    contact: {
        position: [4.0, -18.84, -4.0],
        rotation: [0, -Math.PI / 4, 0],
        scale: 0.0004,
        cameraPosition: [0, 2, 12],
        oceanSpeed: 0.8,
        oceanPitch: -0.30,
        oceanHeight: 3.0,
        lightPreset: "sunset",
        interactionMode: "none",
        isMaskActive: true,
        animationIntensity: { bobbing: 1.0, sway: 1.0, waveDisplacementScale: 0.22 },
    }
};

interface ShipStateContextType {
    currentState: ShipStateName;
    setShipState: (state: ShipStateName) => void;
    config: ShipStateConfig;
}

const ShipStateContext = createContext<ShipStateContextType | undefined>(undefined);

export function ShipStateProvider({ children }: { children: ReactNode }) {
    const [currentState, setCurrentState] = useState<ShipStateName>("hero");

    const setShipState = (state: ShipStateName) => {
        setCurrentState(state);
    };

    return (
        <ShipStateContext.Provider value={{
            currentState,
            setShipState,
            config: SHIP_STATES[currentState]
        }}>
            {children}
        </ShipStateContext.Provider>
    );
}


export function useShipState() {
    const context = useContext(ShipStateContext);
    if (!context) {
        throw new Error("useShipState must be used within a ShipStateProvider");
    }
    return context;
}
