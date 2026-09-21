"use client";

import React, { useEffect, useRef } from "react";
import { useScrollController } from "../ScrollController";
import { motion, useTransform } from "framer-motion";

type Props = {
    count?: number;
    spread?: number;
};

export default function NewsCooField({ count = 8, spread = 20000 }: Props) {
    const rootRef = useRef<HTMLDivElement | null>(null);
    const { currentZone, scrollProgressMV } = useScrollController();

    useEffect(() => {
        const root = rootRef.current;
        if (!root) return;

        // create birds once
        if (root.children.length === 0) {
            const frag = document.createDocumentFragment();
            for (let i = 0; i < count; i++) {
                const container = document.createElement("div");
                container.className = "news-coo-container";

                // Random size
                const size = Math.round(70 + Math.random() * 30); // 70-100px

                // Linear distribution
                const xPos = Math.random() * spread;
                const yPos = 50 + Math.random() * 400; // 50-450px down
                const zPos = Math.round((Math.random() - 0.5) * 200);

                // Random speed for bobbing/flapping
                const speed = (2 + Math.random() * 2).toFixed(2);
                const delay = (Math.random() * -5).toFixed(2);

                container.style.width = `${size}px`;
                container.style.height = `${size * 0.8}px`; 
                container.style.left = `${xPos}px`;
                container.style.top = `${yPos}px`;
                container.style.setProperty("--bspd", `${speed}s`);
                container.style.setProperty("--bdel", `${delay}s`);
                container.style.zIndex = `${30 + (zPos > 0 ? 1 : -1)}`;

                const inner = document.createElement("div");
                inner.className = "nc-inner";

                const bodyImg = document.createElement("img");
                bodyImg.className = "nc-body-img";
                bodyImg.src = "/images/coo.webp";
                bodyImg.alt = "news-coo";

                const wingSVGLeft = `
<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
  <path d="M160 20 C120 10 80 6 50 40 C30 62 8 92 16 108 C36 90 80 74 110 64 C140 54 170 40 160 20 Z"
        fill="#ffffff" fill-opacity="0.98" stroke="#e8e8e8" stroke-width="1"/>
</svg>`;

                const wingSVGRight = `
<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">
  <path d="M40 20 C80 10 120 6 150 40 C170 62 192 92 184 108 C164 90 120 74 90 64 C60 54 30 40 40 20 Z"
        fill="#ffffff" fill-opacity="0.98" stroke="#e8e8e8" stroke-width="1"/>
</svg>`;

                const wingLeftWrap = document.createElement("div");
                wingLeftWrap.className = "nc-wing-svg left";
                wingLeftWrap.innerHTML = wingSVGLeft;

                const wingRightWrap = document.createElement("div");
                wingRightWrap.className = "nc-wing-svg right";
                wingRightWrap.innerHTML = wingSVGRight;

                inner.appendChild(wingLeftWrap);
                inner.appendChild(wingRightWrap);
                inner.appendChild(bodyImg);
                container.appendChild(inner);

                // Interactive behavior: fly away on hover/click
                const flyAway = () => {
                    if (inner.classList.contains("flying-away")) return;
                    inner.classList.add("flying-away");
                    const moveX = (Math.random() - 0.5) * 1500;
                    const moveY = -1500 - Math.random() * 500;
                    inner.style.transform = `translate(${moveX}px, ${moveY}px) scale(0.5) rotate(${moveX > 0 ? 15 : -15}deg)`;
                    inner.style.transition = "transform 2s ease-in";
                };

                container.addEventListener("mouseenter", flyAway);
                container.addEventListener("click", flyAway);

                frag.appendChild(container);
            }
            root.appendChild(frag);
        }
    }, [count, spread]);

    // Parallax
    const xOffset = useTransform(scrollProgressMV, (p) => `${p * -4000}px`);

    return (
        <motion.div 
            ref={rootRef} 
            className="fixed inset-0 pointer-events-none z-30 overflow-visible transition-opacity duration-700" 
            style={{ 
                x: xOffset,
                opacity: currentZone === 1 ? 0 : 1 
            }} 
        />
    );
}
