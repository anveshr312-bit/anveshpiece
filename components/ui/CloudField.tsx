"use client";

import React, { useEffect, useRef } from "react";
import { useScrollController } from "../ScrollController";
import { motion, useTransform } from "framer-motion";

type Props = {
    count?: number;
    spread?: number;
};

type PuffTier = "core" | "secondary" | "accent";

type PuffSpec = {
    tier: PuffTier;
    x: number;
    y: number;
    z: number;
    width: number;
    height: number;
    rotate: number;
    opacity: number;
    tone?: "highlight" | "under";
};

const CONFIG = {
    DEFAULT_COUNT: 10,
    SPREAD: 20000,
    MIN_SIZE: 400,      // Massive anime cumulus clouds (doubled)
    MAX_SIZE: 900,
    VERTICAL_COVERAGE: 0.55, // Reach higher into the sky
    VERTICAL_BUFFER: 120,
    MIN_DURATION: 45,
    MAX_DURATION: 85,
    Z_INDEX_BASE: 10,
    MAX_DEPTH: 420
};

const SILHOUETTES: PuffSpec[][] = [
    [
        { tier: "core", x: 28, y: 56, z: 0, width: 66, height: 72, rotate: -5, opacity: 0.82, tone: "under" },
        { tier: "core", x: 51, y: 49, z: 18, width: 86, height: 82, rotate: 2, opacity: 0.88 },
        { tier: "core", x: 72, y: 57, z: 6, width: 68, height: 68, rotate: -2, opacity: 0.8, tone: "under" },
        { tier: "secondary", x: 18, y: 50, z: 30, width: 44, height: 48, rotate: -10, opacity: 0.64 },
        { tier: "secondary", x: 42, y: 32, z: 48, width: 58, height: 60, rotate: 8, opacity: 0.72, tone: "highlight" },
        { tier: "secondary", x: 64, y: 35, z: 42, width: 54, height: 56, rotate: -8, opacity: 0.68, tone: "highlight" },
        { tier: "secondary", x: 83, y: 50, z: 24, width: 42, height: 42, rotate: 12, opacity: 0.58 },
        { tier: "accent", x: 25, y: 70, z: 36, width: 30, height: 30, rotate: 5, opacity: 0.5, tone: "under" },
        { tier: "accent", x: 56, y: 24, z: 62, width: 34, height: 34, rotate: -14, opacity: 0.54, tone: "highlight" },
        { tier: "accent", x: 88, y: 63, z: 30, width: 28, height: 26, rotate: 16, opacity: 0.46 }
    ],
    [
        { tier: "core", x: 25, y: 58, z: 4, width: 70, height: 70, rotate: -3, opacity: 0.82, tone: "under" },
        { tier: "core", x: 48, y: 53, z: 18, width: 82, height: 78, rotate: 4, opacity: 0.88 },
        { tier: "core", x: 70, y: 55, z: 10, width: 76, height: 72, rotate: -5, opacity: 0.84 },
        { tier: "secondary", x: 34, y: 37, z: 44, width: 52, height: 56, rotate: -7, opacity: 0.68, tone: "highlight" },
        { tier: "secondary", x: 56, y: 30, z: 54, width: 60, height: 62, rotate: 7, opacity: 0.72, tone: "highlight" },
        { tier: "secondary", x: 82, y: 45, z: 34, width: 46, height: 46, rotate: -12, opacity: 0.62 },
        { tier: "secondary", x: 14, y: 57, z: 28, width: 38, height: 40, rotate: 10, opacity: 0.56 },
        { tier: "accent", x: 44, y: 25, z: 64, width: 30, height: 32, rotate: 15, opacity: 0.5, tone: "highlight" },
        { tier: "accent", x: 76, y: 70, z: 30, width: 32, height: 28, rotate: -15, opacity: 0.48, tone: "under" }
    ],
    [
        { tier: "core", x: 30, y: 60, z: 2, width: 76, height: 70, rotate: 3, opacity: 0.84, tone: "under" },
        { tier: "core", x: 55, y: 51, z: 20, width: 88, height: 82, rotate: -4, opacity: 0.88 },
        { tier: "core", x: 76, y: 58, z: 6, width: 62, height: 62, rotate: 8, opacity: 0.78, tone: "under" },
        { tier: "secondary", x: 21, y: 48, z: 34, width: 44, height: 46, rotate: -12, opacity: 0.62 },
        { tier: "secondary", x: 48, y: 34, z: 52, width: 56, height: 58, rotate: 9, opacity: 0.7, tone: "highlight" },
        { tier: "secondary", x: 69, y: 38, z: 42, width: 50, height: 52, rotate: -7, opacity: 0.66, tone: "highlight" },
        { tier: "secondary", x: 89, y: 55, z: 24, width: 34, height: 36, rotate: 14, opacity: 0.52 },
        { tier: "accent", x: 36, y: 72, z: 28, width: 30, height: 26, rotate: -8, opacity: 0.48, tone: "under" },
        { tier: "accent", x: 62, y: 27, z: 64, width: 32, height: 34, rotate: 11, opacity: 0.5, tone: "highlight" }
    ]
];

const TIER_JITTER: Record<PuffTier, { position: number; size: number; rotation: number; opacity: number; z: number }> = {
    core: { position: 2.2, size: 3.5, rotation: 3, opacity: 0.03, z: 8 },
    secondary: { position: 2.8, size: 4.5, rotation: 5, opacity: 0.04, z: 12 },
    accent: { position: 1.8, size: 3, rotation: 7, opacity: 0.03, z: 8 }
};

function randomBetween(min: number, max: number) {
    return min + Math.random() * (max - min);
}

function jitter(value: number, amount: number) {
    return value + randomBetween(-amount, amount);
}

function chooseTemplate() {
    return SILHOUETTES[Math.floor(Math.random() * SILHOUETTES.length)];
}

function createPuff(spec: PuffSpec, mirrored: boolean) {
    const puff = document.createElement("img");
    const jitterConfig = TIER_JITTER[spec.tier];
    const x = mirrored ? 100 - spec.x : spec.x;
    const rotate = mirrored ? -spec.rotate : spec.rotate;

    puff.src = "/images/cloud.webp";
    puff.alt = "";
    puff.decoding = "async";
    puff.loading = "lazy";
    puff.className = [
        "cloud-puff-realistic",
        `cloud-puff-${spec.tier}`,
        spec.tone ? `cloud-puff-${spec.tone}` : ""
    ].filter(Boolean).join(" ");

    puff.style.left = `${jitter(x, jitterConfig.position).toFixed(2)}%`;
    puff.style.top = `${jitter(spec.y, jitterConfig.position).toFixed(2)}%`;
    puff.style.width = `${jitter(spec.width, jitterConfig.size).toFixed(2)}%`;
    puff.style.height = `${jitter(spec.height, jitterConfig.size).toFixed(2)}%`;
    puff.style.opacity = `${jitter(spec.opacity, jitterConfig.opacity).toFixed(2)}`;
    puff.style.setProperty("--puff-z", `${Math.round(jitter(spec.z, jitterConfig.z))}px`);
    puff.style.setProperty("--puff-rotate", `${jitter(rotate, jitterConfig.rotation).toFixed(2)}deg`);

    return puff;
}

export default function CloudField({ count = CONFIG.DEFAULT_COUNT, spread = CONFIG.SPREAD }: Props) {
    const rootRef = useRef<HTMLDivElement | null>(null);
    const { scrollProgressMV } = useScrollController();

    // Slower parallax for background clouds
    const xPos = useTransform(scrollProgressMV, (p) => `${p * -3500}px`);

    useEffect(() => {
        const root = rootRef.current;
        if (!root) return;

        if (root.children.length === 0) {
            const frag = document.createDocumentFragment();

            for (let i = 0; i < count; i++) {
                const cloudGroup = document.createElement("div");
                cloudGroup.className = "cloud-group-3d";

                const baseSize = Math.round(CONFIG.MIN_SIZE + Math.random() * (CONFIG.MAX_SIZE - CONFIG.MIN_SIZE));
                // Anime cumulus — taller, fluffier spherical clusters instead of wide strokes
                const cloudWidth = Math.round(baseSize * randomBetween(1.2, 1.4));
                const cloudHeight = Math.round(baseSize * randomBetween(0.9, 1.15));
                const sectionWidth = spread / count;
                const x = (i * sectionWidth) + (Math.random() * sectionWidth * 0.8);
                const maxY = window.innerHeight * CONFIG.VERTICAL_COVERAGE - CONFIG.VERTICAL_BUFFER;
                const y = Math.random() * Math.max(0, maxY);
                const z = Math.round((Math.random() - 0.5) * CONFIG.MAX_DEPTH);

                const duration = (CONFIG.MIN_DURATION + Math.random() * (CONFIG.MAX_DURATION - CONFIG.MIN_DURATION)).toFixed(2);
                const delay = (Math.random() * -20).toFixed(2);
                const mirrored = Math.random() > 0.5;
                const body = document.createElement("div");
                body.className = "cloud-body-3d";

                cloudGroup.style.width = `${cloudWidth}px`;
                cloudGroup.style.height = `${cloudHeight}px`;
                cloudGroup.style.left = `${x}px`;
                cloudGroup.style.top = `${y}px`;
                cloudGroup.style.setProperty("--drift-duration", `${duration}s`);
                cloudGroup.style.setProperty("--drift-delay", `${delay}s`);
                cloudGroup.style.setProperty("--cloud-depth", `${z}px`);
                cloudGroup.style.setProperty("--cloud-yaw", `${randomBetween(2, 6).toFixed(2)}deg`);
                cloudGroup.style.setProperty("--cloud-drift-x", `${Math.round(randomBetween(-460, -320))}px`);
                cloudGroup.style.zIndex = `${CONFIG.Z_INDEX_BASE}`;

                body.style.transform = `scaleX(${randomBetween(1.02, 1.12).toFixed(3)}) skewY(${randomBetween(-2.5, 2.5).toFixed(2)}deg)`;
                chooseTemplate().forEach((puffSpec) => body.appendChild(createPuff(puffSpec, mirrored)));

                cloudGroup.appendChild(body);

                frag.appendChild(cloudGroup);
            }
            root.appendChild(frag);
        }
    }, [count, spread]);

    return (
        <motion.div
            ref={rootRef}
            className="fixed inset-0 pointer-events-none z-10 overflow-visible"
            style={{
                x: xPos,
                perspective: "1000px" // Enable 3D depth for the field
            }}
        >
            {/* Volumetric Clouds injected here */}
        </motion.div>
    );
}
