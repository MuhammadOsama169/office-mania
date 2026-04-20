import { motion } from 'framer-motion';
import type { Item } from '../types';

interface Props {
  x: number;
  y: number;
  opened: boolean;
  item: Item | null;
  onClick: () => void;
}

export function Chest({ x, y, opened, item, onClick }: Props) {
  return (
    <motion.div
      className="absolute cursor-pointer"
      style={{ left: x, top: y, zIndex: 9000 }}
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: opened ? 0.4 : 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      onClick={onClick}
    >
      {/* Item floating above opened chest */}
      {opened && item && (
        <motion.img
          src={item.icon}
          alt={item.name}
          className="absolute left-1/2 -translate-x-1/2"
          style={{ top: -30, width: 24, height: 24, imageRendering: 'pixelated' }}
          initial={{ y: 0, opacity: 1 }}
          animate={{ y: -20, opacity: 0 }}
          transition={{ duration: 1.5, ease: 'easeOut' }}
        />
      )}
      <img
        src={opened ? '/sprites/items/I_Chest02.png' : '/sprites/items/I_Chest01.png'}
        alt="Chest"
        style={{ width: 48, height: 48, imageRendering: 'pixelated' }}
        draggable={false}
      />
    </motion.div>
  );
}
