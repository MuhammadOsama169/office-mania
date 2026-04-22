import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';

interface Props {
  x: number;
  y: number;
  onClick: () => void;
}

const W = 48;
const H = 96;

export function PuzzleMonitor({ x, y, onClick }: Props) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setFrame((f) => (f + 1) % 3), 550);
    return () => clearInterval(t);
  }, []);

  return (
    <motion.div
      className="absolute cursor-pointer"
      // zIndex > wall zIndex (10000) so the "Start playing" pill above the
      // monitor is never covered by the conference-room top wall.
      style={{ left: x, top: y, zIndex: 10500 }}
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      whileHover={{ scale: 1.06 }}
      whileTap={{ scale: 0.95 }}
      onClick={onClick}
    >
      <div
        className="absolute left-1/2 -translate-x-1/2 pointer-events-none select-none whitespace-nowrap"
        style={{
          top: -22,
          background: 'rgba(255,95,31,0.92)',
          color: 'white',
          fontSize: 9,
          fontWeight: 800,
          letterSpacing: 1.2,
          padding: '3px 8px',
          borderRadius: 999,
          border: '1px solid rgba(255,255,255,0.22)',
          boxShadow: '0 2px 8px rgba(0,0,0,0.4), 0 0 14px rgba(255,95,31,0.45)',
          animation: 'ghostFloat 1.6s ease-in-out infinite',
        }}
      >
        ▶ Start playing
      </div>
      <img
        src={`/sprites/furniture/PC/PC_FRONT_ON_${(frame % 3) + 1}.png`}
        alt="Puzzle monitor"
        draggable={false}
        style={{
          width: W,
          height: H,
          imageRendering: 'pixelated',
          filter: 'drop-shadow(0 0 6px rgba(255,231,146,0.35))',
        }}
      />
    </motion.div>
  );
}
