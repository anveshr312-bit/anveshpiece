"use client";

import React, { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { useMenuNavigation } from "@/hooks/useMenuNavigation";
import { useGraphicsQuality } from "@/hooks/useGraphicsSettings";
import { useMobileViewport } from "@/hooks/useMobileViewport";
import { journeyManager, useOrientationPaused } from "@/components/waves/systems/JourneyManager";
import { audioManager } from "@/lib/audio/AudioManager";
import { MenuItem } from "./MenuItem";
import { MenuCursor } from "./MenuCursor";
import { MenuControls } from "./MenuControls";
import { OptionsMenu } from "./OptionsMenu";
import { CreditsMenu } from "./CreditsMenu";
import styles from "./MainMenu.module.css";

export type SubmenuView = "root" | "options" | "credits";

type MenuActionId =
  | "continue-voyage"
  | "set-sail"
  | "professional-portfolio"
  | "options"
  | "credits";

interface MenuEntry {
  id: MenuActionId;
  label: string;
}

interface MainMenuProps {
  isOpen: boolean;
  isTransitioningOut: boolean;
  canContinue: boolean;
  onContinueVoyage: () => void;
  onSetSail: () => void;
  onOpenProfessionalPortfolio: () => void;
}

export function MainMenu({
  isOpen,
  isTransitioningOut,
  canContinue,
  onContinueVoyage,
  onSetSail,
  onOpenProfessionalPortfolio,
}: MainMenuProps) {
  const { effectiveReducedMotion } = useGraphicsQuality();
  const viewport = useMobileViewport();
  const orientationPaused = useOrientationPaused();
  const [submenu, setSubmenu] = useState<SubmenuView>("root");
  const [entered, setEntered] = useState(false);
  const [confirmingAction, setConfirmingAction] = useState<MenuActionId | null>(null);
  const [cursorY, setCursorY] = useState(28);

  useEffect(() => {
    if (isOpen && entered) journeyManager.menuPresented = true;
  }, [isOpen,entered]);

  const listRef = useRef<HTMLUListElement>(null);
  const rowOffsetsRef = useRef<number[]>([]);
  const buttonElementsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const prevSubmenuRef = useRef<SubmenuView>("root");

  const entries: MenuEntry[] = useMemo(() => {
    const base: MenuEntry[] = [
      { id: "set-sail", label: "Set Sail" },
      { id: "professional-portfolio", label: "Professional Portfolio" },
      { id: "options", label: "Options" },
      { id: "credits", label: "Credits" },
    ];
    if (canContinue) {
      return [{ id: "continue-voyage", label: "Continue Voyage" }, ...base];
    }
    return base;
  }, [canContinue]);

  useEffect(() => {
    if (!isOpen && !isTransitioningOut) {
      setEntered(false);
      setConfirmingAction(null);
      setSubmenu("root");
      prevSubmenuRef.current = "root";
      return;
    }

    if (isOpen && !isTransitioningOut) {
      setConfirmingAction(null);
      if (effectiveReducedMotion) {
        setEntered(true);
        return;
      }
      const timer = setTimeout(() => setEntered(true), 80);
      return () => clearTimeout(timer);
    }
  }, [isOpen, isTransitioningOut, effectiveReducedMotion]);

  const handleConfirm = useCallback(
    (index: number) => {
      if (confirmingAction || isTransitioningOut) return;
      const entry = entries[index];
      if (!entry) return;

      audioManager.unlock();
      if (entry.id === "set-sail") {
        audioManager.playSfx("menu-confirm");
        audioManager.playSfx("compass");
        setConfirmingAction("set-sail");
        onSetSail();
      } else if (entry.id === "continue-voyage") {
        audioManager.playSfx("menu-confirm");
        audioManager.playSfx("compass");
        setConfirmingAction("continue-voyage");
        onContinueVoyage();
      } else if (entry.id === "professional-portfolio") {
        audioManager.playSfx("menu-move");
        onOpenProfessionalPortfolio();
      } else if (entry.id === "options") {
        audioManager.playSfx("menu-move");
        setSubmenu("options");
      } else if (entry.id === "credits") {
        audioManager.playSfx("menu-move");
        setSubmenu("credits");
      }
    },
    [
      confirmingAction,
      isTransitioningOut,
      entries,
      onSetSail,
      onContinueVoyage,
      onOpenProfessionalPortfolio,
    ]
  );

  const isRootActive =
    isOpen &&
    !orientationPaused &&
    submenu === "root" &&
    !confirmingAction &&
    !isTransitioningOut;

  const {
    selectedIndex,
    inputMethod,
    isTouchOnly,
    registerButtonRef,
    handleItemPointerMove,
    handleItemFocus,
    handleItemActivate,
  } = useMenuNavigation({
    itemCount: entries.length,
    isActive: isRootActive,
    initialIndex: 0,
    onConfirm: handleConfirm,
  });

  const bindButtonRef = useCallback(
    (idx: number) => (el: HTMLButtonElement | null) => {
      buttonElementsRef.current[idx] = el;
      registerButtonRef(idx)(el);
    },
    [registerButtonRef]
  );

  useEffect(() => {
    const prev = prevSubmenuRef.current;
    prevSubmenuRef.current = submenu;
    if (prev !== "root" && submenu === "root" && isOpen) {
      requestAnimationFrame(() => {
        buttonElementsRef.current[selectedIndex]?.focus({ preventScroll: true });
      });
    }
  }, [submenu, isOpen, selectedIndex]);

  const updateCursorPosition = useCallback(() => {
    const listEl = listRef.current;
    if (!listEl) return;
    const rows = listEl.querySelectorAll("li");
    const offsets: number[] = [];
    rows.forEach((row) => {
      offsets.push(row.offsetTop + row.offsetHeight / 2);
    });
    rowOffsetsRef.current = offsets;
    if (offsets[selectedIndex] !== undefined) {
      setCursorY(offsets[selectedIndex]);
    }
  }, [selectedIndex]);

  useEffect(() => {
    if ((!isOpen && !isTransitioningOut) || submenu !== "root") return;
    const raf = requestAnimationFrame(updateCursorPosition);
    window.addEventListener("resize", updateCursorPosition);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", updateCursorPosition);
    };
  }, [
    isOpen,
    isTransitioningOut,
    submenu,
    entries.length,
    viewport.width,
    viewport.height,
    orientationPaused,
    updateCursorPosition,
  ]);

  useEffect(() => {
    if (rowOffsetsRef.current[selectedIndex] !== undefined) {
      setCursorY(rowOffsetsRef.current[selectedIndex]);
    }
  }, [selectedIndex]);

  if (!isOpen && !isTransitioningOut) {
    return null;
  }

  const fadingOut = isTransitioningOut;
  const shadingVisible = entered && !fadingOut;

  return (
    <div className={styles.menuRoot}>
      <div
        aria-hidden="true"
        className={`${styles.leftShading} ${submenu !== "root" ? styles.leftShadingSubmenu : ""}`}
        style={{
          opacity: shadingVisible ? 1 : 0,
          transitionDelay: fadingOut && !effectiveReducedMotion ? "240ms" : "0ms",
        }}
      />

      <div className={styles.menuRail}>
        {submenu === "root" && (
          <nav aria-label="Main menu">
            <ul ref={listRef} className={styles.menuList}>
              <MenuCursor
                offsetY={cursorY}
                visible={entered && !fadingOut}
                confirming={Boolean(confirmingAction)}
                reducedMotion={effectiveReducedMotion}
              />

              {entries.map((entry, idx) => (
                <MenuItem
                  key={entry.id}
                  label={entry.label}
                  index={idx}
                  selected={selectedIndex === idx}
                  visible={entered}
                  fadingOut={fadingOut}
                  reducedMotion={effectiveReducedMotion}
                  entranceDelayMs={110 + idx * 65}
                  exitDelayMs={selectedIndex === idx ? 220 : 40}
                  buttonRef={bindButtonRef(idx)}
                  onPointerMove={(e) => handleItemPointerMove(idx, e)}
                  onFocus={() => handleItemFocus(idx)}
                  onClick={(e) => handleItemActivate(idx, e)}
                />
              ))}
            </ul>
          </nav>
        )}

        {submenu === "options" && !fadingOut && (
          <OptionsMenu onBack={() => setSubmenu("root")} />
        )}

        {submenu === "credits" && !fadingOut && (
          <CreditsMenu onBack={() => setSubmenu("root")} />
        )}
      </div>

      <MenuControls
        visible={entered && !fadingOut}
        isTouchOnly={isTouchOnly || viewport.isMobileDevice}
        inputMethod={inputMethod}
        inSubmenu={submenu !== "root"}
      />
    </div>
  );
}
