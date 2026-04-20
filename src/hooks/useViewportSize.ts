import { useEffect, useState } from 'react';

/**
 * Tracks the size of a DOM element via ResizeObserver.
 * Returns the current content-box size in pixels.
 */
export function useViewportSize(
  ref: React.RefObject<HTMLElement | null>,
  initial: { w: number; h: number } = { w: 1024, h: 640 },
): { w: number; h: number } {
  const [size, setSize] = useState(initial);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width && rect.height) setSize({ w: rect.width, h: rect.height });

    const ro = new ResizeObserver((entries) => {
      const e = entries[0];
      if (!e) return;
      const { width, height } = e.contentRect;
      if (width > 0 && height > 0) setSize({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);

  return size;
}
