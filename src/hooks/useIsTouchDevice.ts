import { useState } from 'react';

/**
 * Returns true when the device is a coarse-pointer device (phones/tablets)
 * or when the "?pad=1" query flag is set (for desktop debugging of the
 * mobile keypad).
 *
 * Resolved once at mount; we don't attempt to react to pointer-type changes
 * because those are rare and would churn layout.
 */
export function isTouchLike(): boolean {
  if (typeof window === 'undefined') return false;
  if (new URLSearchParams(window.location.search).get('pad') === '1') return true;
  return window.matchMedia('(hover: none) and (pointer: coarse)').matches;
}

export function useIsTouchDevice(): boolean {
  const [touch] = useState(() => isTouchLike());
  return touch;
}
