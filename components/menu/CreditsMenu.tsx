"use client";

import React, { useEffect } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import styles from "./MainMenu.module.css";

interface CreditsMenuProps {
  onBack: () => void;
}

export function CreditsMenu({ onBack }: CreditsMenuProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        audioManager.playSfx("menu-back");
        onBack();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack]);

  return (
    <div className={styles.submenuPanel} role="region" aria-label="Credits">
      <h2 className={styles.submenuHeading}>Credits</h2>

      <dl className={styles.creditsList}>
        <div>
          <dt className="text-[#D6AB58] uppercase text-xs tracking-[0.14em]">
            Direction &amp; Engineering
          </dt>
          <dd className="text-[#FFF1CE] text-base mt-0.5">Anvesh Rathore</dd>
        </div>

        <div>
          <dt className="text-[#D6AB58] uppercase text-xs tracking-[0.14em]">
            Thousand Sunny 3D Model
          </dt>
          <dd className="text-[#DCE1DD] mt-0.5">
            &ldquo;One piece Thousand Sunny&rdquo; by Miraculousetabug (CC-BY-4.0)
          </dd>
        </div>

        <div>
          <dt className="text-[#D6AB58] uppercase text-xs tracking-[0.14em]">
            Typography
          </dt>
          <dd className="text-[#DCE1DD] mt-0.5">
            Alegreya, Crimson Pro &amp; Barlow Condensed
          </dd>
        </div>

        <div>
          <dt className="text-[#D6AB58] uppercase text-xs tracking-[0.14em]">
            Technology
          </dt>
          <dd className="text-[#DCE1DD] mt-0.5">
            Next.js, React Three Fiber &amp; Three.js
          </dd>
        </div>
      </dl>

      <button
        type="button"
        autoFocus
        onClick={() => {
          audioManager.playSfx("menu-back");
          onBack();
        }}
        className={styles.backButton}
      >
        <span aria-hidden="true" className="text-[#D6AB58]">‹</span>
        <span>Back</span>
      </button>
    </div>
  );
}
