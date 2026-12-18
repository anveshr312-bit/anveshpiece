"use client";

import React from "react";
import styles from "./Encounter.module.css";

interface EncounterActionProps {
  label: string;
  onActivate: () => void;
  buttonRef?: React.RefObject<HTMLButtonElement>;
}

/**
 * Reuses the four-point nautical compass marker directly beside the primary encounter exit action.
 */
export function EncounterAction({
  label,
  onActivate,
  buttonRef,
}: EncounterActionProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onActivate}
      className={styles.actionButton}
    >
      <svg
        width="20"
        height="22"
        viewBox="0 0 28 32"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M14 1.5L17.2 12.2L26.5 16L17.2 19.8L14 30.5L10.8 19.8L1.5 16L10.8 12.2L14 1.5Z"
          fill="#D6AB58"
        />
        <path
          d="M14 11.4L16.3 16L14 20.6L11.7 16L14 11.4Z"
          fill="#0B2238"
        />
      </svg>
      <span>{label}</span>
    </button>
  );
}
