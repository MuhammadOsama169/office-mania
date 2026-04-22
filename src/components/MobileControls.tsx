import { useEffect, useRef } from 'react';
import { useIsTouchDevice } from '../hooks/useIsTouchDevice';

/**
 * Touch-screen keypad: D-pad (WASD) + action buttons (attack / interact / chat).
 * Implemented by dispatching synthetic KeyboardEvents on the window so the
 * existing keyboard listeners (RoamingAgent movement/attack, OfficeScene E)
 * pick them up with no further plumbing.
 *
 * Auto-hidden unless the device reports a coarse pointer; force on with
 * "?pad=1" query flag for desktop debugging.
 */

function dispatchKey(key: string, type: 'keydown' | 'keyup') {
  window.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true }));
}

interface BtnProps {
  keyCode: string;
  label: React.ReactNode;
  style?: React.CSSProperties;
  ariaLabel?: string;
}

const baseBtnStyle: React.CSSProperties = {
  background: 'rgba(26,26,26,0.78)',
  backdropFilter: 'blur(8px)',
  WebkitBackdropFilter: 'blur(8px)',
  boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
  border: '1px solid rgba(255,255,255,0.12)',
  color: 'rgba(255,255,255,0.95)',
  fontWeight: 700,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

/** Button that holds `keyCode` down while pressed. */
function HoldBtn({ keyCode, label, style, ariaLabel }: BtnProps) {
  const downRef = useRef(false);

  const press = () => {
    if (downRef.current) return;
    downRef.current = true;
    dispatchKey(keyCode, 'keydown');
  };
  const release = () => {
    if (!downRef.current) return;
    downRef.current = false;
    dispatchKey(keyCode, 'keyup');
  };

  useEffect(() => () => { if (downRef.current) dispatchKey(keyCode, 'keyup'); }, [keyCode]);

  return (
    <button
      type="button"
      aria-label={ariaLabel || keyCode}
      className="mobile-pad-btn active:scale-95"
      style={{ ...baseBtnStyle, ...style }}
      onPointerDown={(e) => { e.preventDefault(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); press(); }}
      onPointerUp={(e) => { e.preventDefault(); release(); }}
      onPointerCancel={(e) => { e.preventDefault(); release(); }}
      onPointerLeave={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );
}

/** Single-tap button (fires keydown + keyup). */
function TapBtn({ keyCode, label, style, ariaLabel }: BtnProps) {
  const tap = () => {
    dispatchKey(keyCode, 'keydown');
    setTimeout(() => dispatchKey(keyCode, 'keyup'), 50);
  };
  return (
    <button
      type="button"
      aria-label={ariaLabel || keyCode}
      className="mobile-pad-btn active:scale-95"
      style={{ ...baseBtnStyle, ...style }}
      onPointerDown={(e) => { e.preventDefault(); tap(); }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );
}

interface Props {
  onChat?: () => void;
}

export function MobileControls({ onChat }: Props) {
  const show = useIsTouchDevice();
  if (!show) return null;

  const dpadBtn: React.CSSProperties = { width: 52, height: 52, borderRadius: 10, fontSize: 18 };
  const actionBtn: React.CSSProperties = { width: 64, height: 64, borderRadius: 999, fontSize: 22 };

  return (
    <>
      {/* D-pad — bottom-left */}
      <div
        className="fixed select-none"
        style={{
          left: 'max(12px, env(safe-area-inset-left))',
          bottom: 'calc(max(88px, env(safe-area-inset-bottom)) + 4px)',
          zIndex: 100000,
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 52px)',
          gridTemplateRows: 'repeat(3, 52px)',
          gap: 4,
        }}
      >
        <div />
        <HoldBtn keyCode="w" style={dpadBtn} label="▲" ariaLabel="up" />
        <div />
        <HoldBtn keyCode="a" style={dpadBtn} label="◀" ariaLabel="left" />
        <div />
        <HoldBtn keyCode="d" style={dpadBtn} label="▶" ariaLabel="right" />
        <div />
        <HoldBtn keyCode="s" style={dpadBtn} label="▼" ariaLabel="down" />
        <div />
      </div>

      {/* Action buttons — bottom-right */}
      <div
        className="fixed flex flex-col items-end gap-3 select-none"
        style={{
          right: 'max(12px, env(safe-area-inset-right))',
          bottom: 'calc(max(88px, env(safe-area-inset-bottom)) + 4px)',
          zIndex: 100000,
        }}
      >
        <div className="flex items-end gap-3">
          <TapBtn keyCode="e" style={actionBtn} label="E" ariaLabel="interact" />
          <TapBtn keyCode=" " style={actionBtn} label="⚔" ariaLabel="attack" />
        </div>
        {onChat && (
          <button
            type="button"
            className="mobile-pad-btn active:scale-95"
            style={{
              color: 'white',
              fontSize: 12,
              fontWeight: 600,
              borderRadius: 999,
              padding: '8px 16px',
              border: '1px solid rgba(255,255,255,0.18)',
              background: 'rgba(255,95,31,0.9)',
              boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
            }}
            onPointerDown={(e) => { e.preventDefault(); onChat(); }}
          >
            💬 Chat
          </button>
        )}
      </div>
    </>
  );
}

