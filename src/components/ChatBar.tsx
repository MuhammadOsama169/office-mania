import { useState } from 'react';
import { motion } from 'framer-motion';

interface Props {
  onSay: (text: string) => void;
  onClear: () => void;
  hasActiveBubble: boolean;
}

export function ChatBar({ onSay, onClear, hasActiveBubble }: Props) {
  const [value, setValue] = useState('');

  function submit() {
    const trimmed = value.trim();
    if (trimmed) onSay(trimmed);
    else onClear();
    setValue('');
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    // Prevent WASD / Space / E from reaching the window-level movement listener.
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
    else if (e.key === 'Escape') { e.preventDefault(); (e.target as HTMLInputElement).blur(); }
  }

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-2xl px-3 py-2"
      style={{
        background: 'rgba(26,26,26,0.9)',
        backdropFilter: 'blur(8px)',
        border: '1px solid rgba(255,255,255,0.08)',
        boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
        zIndex: 99999,
        width: 'min(90vw, 520px)',
      }}
    >
      <input
        type="text"
        placeholder="Say something…"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        maxLength={140}
        className="flex-1 bg-white/[0.06] border border-white/[0.08] rounded-lg px-4 py-2 text-sm text-white placeholder-white/30 outline-none focus:border-accent/50 transition-colors"
      />
      <motion.button
        onClick={submit}
        className="py-2 px-4 rounded-lg text-sm text-white font-semibold cursor-pointer border-none bg-accent"
        style={{ boxShadow: '0 0 16px rgba(255,95,31,0.25)' }}
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.97 }}
      >
        Say
      </motion.button>
      <button
        onClick={onClear}
        disabled={!hasActiveBubble}
        className="py-2 px-3 rounded-lg text-sm text-white/60 cursor-pointer border border-white/[0.06] bg-transparent hover:bg-white/[0.04] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
      >
        Clear
      </button>
    </div>
  );
}
