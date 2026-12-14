import { useEffect, useState } from "react";

type TextInput = HTMLInputElement | HTMLTextAreaElement;

/**
 * Mode tabel diputar (landscape): keyboard bawaan perangkat dimatikan dan
 * diganti VirtualKeyboard. Hook ini menyimpan input yang sedang fokus dan
 * menutup keyboard saat pengguna mengetuk di luar input/keyboard.
 */
export function useRotatedKeyboard(
  propIsRotated?: boolean,
  onToggleRotate?: (v: boolean) => void,
) {
  const [localIsRotated, setLocalIsRotated] = useState(false);
  const [focusedInput, setFocusedInput] = useState<TextInput | null>(null);

  const isRotated = propIsRotated !== undefined ? propIsRotated : localIsRotated;
  const setIsRotated = (v: boolean) => {
    if (onToggleRotate) {
      onToggleRotate(v);
    } else {
      setLocalIsRotated(v);
    }
  };

  // Close keyboard when clicking outside it (any area that's not the keyboard)
  useEffect(() => {
    if (!focusedInput || !isRotated) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      // If clicked another input/textarea, do not close the keyboard (let focusin listener transfer focus)
      if (target && (target.nodeName === "INPUT" || target.nodeName === "TEXTAREA")) return;

      const kbEl = document.querySelector('[data-vkeyboard]');
      // If clicked inside keyboard, let keyboard handle it
      if (kbEl && kbEl.contains(target)) return;
      // Otherwise, close keyboard
      setFocusedInput(null);
      focusedInput.blur();
    };

    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [focusedInput, isRotated]);

  // Global focus interception for Rotated Layout
  useEffect(() => {
    if (!isRotated) {
      setFocusedInput(null);
      return;
    }

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as TextInput;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        target.setAttribute("inputmode", "none");
        setFocusedInput(target);
      }
    };

    const active = document.activeElement as TextInput;
    if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) {
      active.setAttribute("inputmode", "none");
      setFocusedInput(active);
    }

    document.addEventListener("focusin", handleFocusIn);
    return () => {
      document.removeEventListener("focusin", handleFocusIn);
    };
  }, [isRotated]);

  // Restore inputmode when returning to portrait mode
  useEffect(() => {
    if (!isRotated) {
      const inputs = document.querySelectorAll("input, textarea");
      inputs.forEach(el => el.removeAttribute("inputmode"));
    }
  }, [isRotated]);

  return { isRotated, setIsRotated, focusedInput, setFocusedInput };
}
