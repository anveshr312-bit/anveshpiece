"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { audioManager } from "@/lib/audio/AudioManager";

export type InputMethod = "keyboard" | "pointer" | "touch";

interface UseMenuNavigationOptions {
  itemCount: number;
  isActive: boolean;
  initialIndex?: number;
  onConfirm: (index: number) => void;
  onEscape?: () => void;
}

export function useMenuNavigation({
  itemCount,
  isActive,
  initialIndex = 0,
  onConfirm,
  onEscape,
}: UseMenuNavigationOptions) {
  const [selectedIndex, setSelectedIndex] = useState(initialIndex);
  const [inputMethod, setInputMethod] = useState<InputMethod>("keyboard");
  const [isTouchOnly, setIsTouchOnly] = useState(false);

  const lastPointerPos = useRef<{ x: number; y: number } | null>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(hover: none) and (pointer: coarse)");
    setIsTouchOnly(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setIsTouchOnly(e.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  const setSelectedSafe = useCallback(
    (nextIndex: number, source: InputMethod, shouldFocusButton = false) => {
      const wrapped = ((nextIndex % itemCount) + itemCount) % itemCount;
      setInputMethod(source);
      setSelectedIndex((prev) => {
        if (prev !== wrapped) {
          audioManager.playSfx("menu-move");
        }
        return wrapped;
      });
      if (shouldFocusButton) {
        buttonRefs.current[wrapped]?.focus({ preventScroll: true });
      }
    },
    [itemCount]
  );

  // Keyboard navigation handler (ArrowUp/Down, Home/End, Escape)
  useEffect(() => {
    if (!isActive) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        audioManager.unlock();
        setSelectedSafe(selectedIndex + 1, "keyboard", true);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        audioManager.unlock();
        setSelectedSafe(selectedIndex - 1, "keyboard", true);
      } else if (e.key === "Home") {
        e.preventDefault();
        audioManager.unlock();
        setSelectedSafe(0, "keyboard", true);
      } else if (e.key === "End") {
        e.preventDefault();
        audioManager.unlock();
        setSelectedSafe(itemCount - 1, "keyboard", true);
      } else if (e.key === "Escape" && onEscape) {
        e.preventDefault();
        audioManager.unlock();
        onEscape();
      } else if (e.key === "Enter" || e.key === " ") {
        // Avoid duplicate trigger if a native button already has focus and will fire onClick
        const activeEl = document.activeElement;
        const isMenuButtonFocused = buttonRefs.current.some((b) => b === activeEl);
        if (!isMenuButtonFocused) {
          e.preventDefault();
          audioManager.unlock();
          onConfirm(selectedIndex);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isActive, selectedIndex, itemCount, setSelectedSafe, onConfirm, onEscape]);

  // Stationary pointer must NOT override keyboard selection: check actual pointer delta
  const handleItemPointerMove = useCallback(
    (index: number, e: React.PointerEvent) => {
      if (!isActive) return;
      if (e.pointerType === "touch") return;
      const prev = lastPointerPos.current;
      if (prev && Math.abs(e.clientX - prev.x) < 2 && Math.abs(e.clientY - prev.y) < 2) {
        return;
      }
      lastPointerPos.current = { x: e.clientX, y: e.clientY };
      if (index !== selectedIndex) {
        setSelectedSafe(index, "pointer", false);
      }
    },
    [isActive, selectedIndex, setSelectedSafe]
  );

  const handleItemFocus = useCallback(
    (index: number) => {
      if (!isActive) return;
      if (index !== selectedIndex) {
        setSelectedIndex(index);
      }
    },
    [isActive, selectedIndex]
  );

  const handleItemActivate = useCallback(
    (index: number, e?: React.MouseEvent | React.TouchEvent) => {
      if (!isActive) return;
      audioManager.unlock();
      if (e && "nativeEvent" in e && e.nativeEvent instanceof PointerEvent) {
        setInputMethod(e.nativeEvent.pointerType === "touch" ? "touch" : "pointer");
      }
      setSelectedIndex(index);
      onConfirm(index);
    },
    [isActive, onConfirm]
  );

  const registerButtonRef = useCallback(
    (index: number) => (el: HTMLButtonElement | null) => {
      buttonRefs.current[index] = el;
    },
    []
  );

  return {
    selectedIndex,
    setSelectedIndex,
    inputMethod,
    isTouchOnly,
    registerButtonRef,
    handleItemPointerMove,
    handleItemFocus,
    handleItemActivate,
  };
}
