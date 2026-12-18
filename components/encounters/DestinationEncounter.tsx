"use client";

import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import {
  getEncounterById,
  pickEncounterDialogue,
} from "@/lib/journey/encounters";
import { EncounterSession } from "@/components/waves/systems/JourneyManager";
import { useGraphicsQuality } from "@/hooks/useGraphicsSettings";
import { audioManager } from "@/lib/audio/AudioManager";
import { EncounterIllustration } from "./EncounterIllustration";
import { EncounterAction } from "./EncounterAction";
import styles from "./Encounter.module.css";

interface DestinationEncounterProps {
  session: EncounterSession | null;
  onDismiss: (action: "explore" | "menu" | "set-sail") => void;
}

export function DestinationEncounter({
  session,
  onDismiss,
}: DestinationEncounterProps) {
  const { effectiveReducedMotion } = useGraphicsQuality();
  const [stage, setStage] = useState<"hidden" | "prop" | "full" | "exiting">("hidden");
  const primaryButtonRef = useRef<HTMLButtonElement>(null);
  const dismissedRef = useRef(false);

  const encounter = session ? getEncounterById(session.encounterId) : undefined;

  const lines = useMemo(() => {
    if (!encounter) return [];
    return pickEncounterDialogue(encounter);
    // Re-pick variant only when a new encounter session opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.encounterId, session?.returnProgress]);

  const handleClose = useCallback(
    (action: "explore" | "menu" | "set-sail") => {
      if (dismissedRef.current) return;
      dismissedRef.current = true;
      setStage("exiting");
      audioManager.playSfx(
        action === "set-sail" ? "menu-confirm" : "encounter-dismiss"
      );

      const delay = effectiveReducedMotion ? 80 : 250;
      window.setTimeout(() => {
        onDismiss(action);
      }, delay);
    },
    [effectiveReducedMotion, onDismiss]
  );

  useEffect(() => {
    if (!session || !encounter) {
      setStage("hidden");
      dismissedRef.current = false;
      return;
    }

    dismissedRef.current = false;

    if (effectiveReducedMotion) {
      setStage("full");
      primaryButtonRef.current?.focus({ preventScroll: true });
      audioManager.playSfx(encounter.soundId);
      return;
    }

    setStage("prop");
    const sfxTimer = window.setTimeout(() => {
      audioManager.playSfx(encounter.soundId);
    }, 90);
    const fullTimer = window.setTimeout(() => {
      setStage("full");
      primaryButtonRef.current?.focus({ preventScroll: true });
    }, 180);

    return () => {
      window.clearTimeout(sfxTimer);
      window.clearTimeout(fullTimer);
    };
  }, [session, encounter, effectiveReducedMotion]);

  useEffect(() => {
    if (!session || !encounter) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        audioManager.unlock();
        handleClose(session.fromMenu ? "menu" : "explore");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [session, encounter, handleClose]);

  if (!session || !encounter || stage === "hidden") {
    return null;
  }

  const isVisible = stage !== "exiting";
  const isCopyVisible = stage === "full";

  const primaryAction: "explore" | "menu" | "set-sail" =
    encounter.id === "professional-portfolio" && session.fromMenu
      ? "set-sail"
      : session.fromMenu
        ? "menu"
        : "explore";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={encounter.title}
      className={styles.encounterBackdrop}
      style={{ opacity: isVisible ? 1 : 0 }}
    >
      <div className={styles.composition}>
        <div
          className={styles.propStage}
          style={{
            opacity: isVisible ? 1 : 0,
            transform: isVisible
              ? "translate3d(0, 0, 0) scale(1)"
              : "translate3d(-10px, 8px, 0) scale(0.96)",
          }}
        >
          <EncounterIllustration
            prop={encounter.prop}
            reducedMotion={effectiveReducedMotion}
          />
        </div>

        <div
          className={styles.copyColumn}
          style={{
            opacity: isCopyVisible ? 1 : 0,
            transform: isCopyVisible
              ? "translate3d(0, 0, 0)"
              : "translate3d(0, 10px, 0)",
          }}
        >
          <h2 className={styles.title}>{encounter.title}</h2>

          <div className={styles.dialogue}>
            {lines.map((line) => (
              <p key={line} style={{ margin: 0 }}>
                {line}
              </p>
            ))}
          </div>

          <p
            className={styles.availabilityNote}
            style={{ color: encounter.accentColor }}
          >
            {encounter.availabilityNote}
          </p>

          <div className={styles.actionRow}>
            <EncounterAction
              buttonRef={primaryButtonRef}
              label={encounter.actionLabel}
              onActivate={() => {
                audioManager.unlock();
                handleClose(primaryAction);
              }}
            />

            {encounter.secondaryActionLabel && (
              <button
                type="button"
                onClick={() => {
                  audioManager.unlock();
                  handleClose("menu");
                }}
                className={styles.secondaryButton}
              >
                {encounter.secondaryActionLabel}
              </button>
            )}

            {encounter.verifiedLink && (
              <a
                href={encounter.verifiedLink.href}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.verifiedLink}
              >
                {encounter.verifiedLink.label}
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
