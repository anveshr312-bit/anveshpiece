"use client";

import React from "react";
import { InputMethod } from "@/hooks/useMenuNavigation";
import { useMobileViewport } from "@/hooks/useMobileViewport";
import { mobileViewportController } from "@/lib/viewport/orientationController";
import { audioManager } from "@/lib/audio/AudioManager";
import styles from "./MainMenu.module.css";

interface MenuControlsProps {
  visible: boolean;
  isTouchOnly: boolean;
  inputMethod: InputMethod;
  inSubmenu: boolean;
}

export function MenuControls({
  visible,
  isTouchOnly,
  inputMethod,
  inSubmenu,
}: MenuControlsProps) {
  const version = process.env.NEXT_PUBLIC_APP_VERSION || "0.1.0";
  const { isMobileDevice, fullscreenSupported, isFullscreen } = useMobileViewport();

  return (
    <>
      <div
        className={styles.bottomLeftVersion}
        style={{ opacity: visible ? 1 : 0 }}
      >
        v{version}
      </div>

      {isTouchOnly && isMobileDevice && fullscreenSupported && !inSubmenu && visible && (
        <button
          type="button"
          onClick={() => {
            audioManager.unlock();
            audioManager.playSfx("menu-move");
            void mobileViewportController.toggleFullscreenLandscape();
          }}
          aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          className="fixed z-30 min-h-[44px] px-3 flex items-center gap-1.5 font-ui text-xs tracking-[0.14em] uppercase text-[#F4E8D0]/75 hover:text-[#FFF1CE] cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#D6AB58]"
          style={{
            right: "max(16px, env(safe-area-inset-right, 0px))",
            bottom: "max(8px, env(safe-area-inset-bottom, 0px))",
            textShadow: "0 1px 4px rgba(6, 18, 34, 0.72)",
            pointerEvents: "auto",
          }}
        >
          <span aria-hidden="true" className="text-[#D6AB58]">{isFullscreen ? "✕" : "⛶"}</span>
          <span>{isFullscreen ? "Exit Fullscreen" : "Fullscreen"}</span>
        </button>
      )}

      {!isTouchOnly && (
        <div
          aria-hidden="true"
          className={styles.bottomRightHints}
          style={{ opacity: visible ? 1 : 0 }}
        >
          {inSubmenu ? (
            <span className={styles.hintGroup}>
              <kbd className={styles.keycap}>Esc</kbd>
              <span>Back</span>
            </span>
          ) : inputMethod === "pointer" ? (
            <>
              <span className={styles.hintGroup}>
                <kbd className={styles.keycap}>↑</kbd>
                <kbd className={styles.keycap}>↓</kbd>
                <span>Navigate</span>
              </span>
              <span className={styles.hintGroup}>
                <kbd className={styles.keycap}>Click</kbd>
                <span>/</span>
                <kbd className={styles.keycap}>Enter</kbd>
                <span>Select</span>
              </span>
            </>
          ) : (
            <>
              <span className={styles.hintGroup}>
                <kbd className={styles.keycap}>↑</kbd>
                <kbd className={styles.keycap}>↓</kbd>
                <span>Navigate</span>
              </span>
              <span className={styles.hintGroup}>
                <kbd className={styles.keycap}>Enter</kbd>
                <span>Select</span>
              </span>
            </>
          )}
        </div>
      )}
    </>
  );
}
