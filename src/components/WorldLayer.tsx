import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  /** World dimensions in px (the layer's inner size). */
  worldW: number;
  worldH: number;
  /** Viewport dimensions in px (the visible window into the world). */
  viewportW: number;
  viewportH: number;
  /**
   * The local player's position ref. The camera ONLY follows this ref —
   * matches the "local player check" pattern for multiplayer:
   *   if (isLocalPlayer) { Camera.target = this.transform; }
   * Other players' positions (once Convex is wired) render inside this same
   * world layer but do NOT drive the camera.
   * Pass `null` (or no player controlled) to park the camera at world center.
   */
  targetPosRef: React.RefObject<{ x: number; y: number } | null> | null;
  children: ReactNode;
}

/**
 * Renders its children inside a world-sized div and translates it via a
 * rAF camera loop so the local player stays centered in the viewport.
 * Writes the transform directly to the DOM (no React re-renders per frame).
 */
export function WorldLayer({ worldW, worldH, viewportW, viewportH, targetPosRef, children }: Props) {
  const layerRef = useRef<HTMLDivElement>(null);
  // Current smoothed camera position. Start centered on world.
  const camRef = useRef({ x: (worldW - viewportW) / 2, y: (worldH - viewportH) / 2 });

  useEffect(() => {
    let raf = 0;
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

    function tick() {
      const el = layerRef.current;
      if (el) {
        const maxX = Math.max(0, worldW - viewportW);
        const maxY = Math.max(0, worldH - viewportH);

        const tgt = targetPosRef?.current;
        let targetCamX: number;
        let targetCamY: number;
        if (tgt) {
          // Center the feet of the controlled player in the viewport.
          const feetX = tgt.x + 24;
          const feetY = tgt.y + 80;
          targetCamX = clamp(feetX - viewportW / 2, 0, maxX);
          targetCamY = clamp(feetY - viewportH / 2, 0, maxY);
        } else {
          targetCamX = maxX / 2;
          targetCamY = maxY / 2;
        }

        // Lerp (critically damped-ish) so the camera glides instead of snapping.
        camRef.current.x += (targetCamX - camRef.current.x) * 0.14;
        camRef.current.y += (targetCamY - camRef.current.y) * 0.14;

        el.style.transform = `translate3d(${-Math.round(camRef.current.x)}px, ${-Math.round(camRef.current.y)}px, 0)`;
      }
      raf = requestAnimationFrame(tick);
    }

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [worldW, worldH, viewportW, viewportH, targetPosRef]);

  return (
    <div
      ref={layerRef}
      className="absolute top-0 left-0"
      style={{ width: worldW, height: worldH, willChange: 'transform' }}
    >
      {children}
    </div>
  );
}
