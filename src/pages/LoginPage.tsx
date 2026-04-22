import { AnimatePresence, motion } from 'framer-motion';
import { CharacterPicker, type PickResult } from '../components/CharacterPicker';

interface Props {
  onPick: (result: PickResult) => void;
  onWatch: () => void;
  notice?: string | null;
}

export function LoginPage({ onPick, onWatch, notice }: Props) {
  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-9999 flex items-center justify-center px-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
      >
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
        <CharacterPicker onPick={onPick} onWatch={onWatch} notice={notice} />
      </motion.div>
    </AnimatePresence>
  );
}
