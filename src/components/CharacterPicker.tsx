import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { avatars } from '../data/avatars';
import { characterTraits } from '../data/characterTraits';
import { findAvatarByCredentials } from '../data/credentials';
import { PixelAgent } from './PixelAgent';

export interface PickResult {
  name: string;
  authed: boolean;
}

interface Props {
  onPick: (result: PickResult) => void;
  onWatch: () => void;
  notice?: string | null;
}

type Mode = 'login' | 'guest';

export function CharacterPicker({ onPick, onWatch, notice }: Props) {
  const [mode, setMode] = useState<Mode>('login');

  return (
    <motion.div
      className="relative rounded-2xl flex flex-col gap-4 p-6"
      style={{
        background: '#1a1a1a',
        border: '1px solid rgba(255,255,255,0.08)',
        boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
        width: 'min(96vw, 480px)',
      }}
      initial={{ scale: 0.9, y: 20 }}
      animate={{ scale: 1, y: 0 }}
      exit={{ scale: 0.9, y: 20, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 25 }}
    >
      <AnimatePresence mode="wait">
        {mode === 'login' ? (
          <LoginForm
            key="login"
            notice={notice}
            onSubmit={(name) => onPick({ name, authed: true })}
            onGuest={() => setMode('guest')}
            onWatch={onWatch}
          />
        ) : (
          <GuestCarousel
            key="guest"
            notice={notice}
            onPick={(name) => onPick({ name, authed: false })}
            onBack={() => setMode('login')}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── Login form ─────────────────────────────────────────────────────

function LoginForm({
  notice,
  onSubmit,
  onGuest,
  onWatch,
}: {
  notice?: string | null;
  onSubmit: (name: string) => void;
  onGuest: () => void;
  onWatch: () => void;
}) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  function handleSubmit() {
    const match = findAvatarByCredentials(phone, code);
    if (match) {
      setError('');
      onSubmit(match);
    } else {
      setError('Wrong number or code');
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="flex flex-col gap-4"
    >
      <div className="text-center">
        <h2 className="text-lg font-bold text-white">Join the office</h2>
        <p className="text-xs text-white/40 mt-1">
          Enter your number and secret code to control your character
        </p>
      </div>

      {notice && (
        <div
          className="text-xs text-amber-300/90 text-center rounded-lg px-3 py-2"
          style={{ background: 'rgba(255,180,60,0.08)', border: '1px solid rgba(255,180,60,0.25)' }}
        >
          {notice}
        </div>
      )}

      <input
        type="tel"
        placeholder="Phone number"
        value={phone}
        onChange={(e) => { setPhone(e.target.value); setError(''); }}
        onKeyDown={(e) => { if (e.key === 'Enter') handleSubmit(); }}
        autoFocus
        className="w-full bg-white/[0.06] border border-white/[0.08] rounded-lg px-4 py-2.5 text-sm text-white placeholder-white/30 outline-none focus:border-accent/50 transition-colors"
      />
      <input
        type="text"
        placeholder="Secret code"
        value={code}
        onChange={(e) => { setCode(e.target.value); setError(''); }}
        onKeyDown={(e) => { if (e.key === 'Enter') handleSubmit(); }}
        className="w-full bg-white/[0.06] border border-white/[0.08] rounded-lg px-4 py-2.5 text-sm text-white placeholder-white/30 outline-none focus:border-accent/50 transition-colors"
      />
      {error && <p className="text-xs text-red-400 text-center -mt-2">{error}</p>}

      <motion.button
        onClick={handleSubmit}
        className="py-2.5 rounded-lg text-sm text-white font-semibold cursor-pointer border-none bg-accent"
        style={{ boxShadow: '0 0 16px rgba(255,95,31,0.25)' }}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
      >
        Log in
      </motion.button>

      <div className="flex gap-3">
        <button
          onClick={onGuest}
          className="flex-1 py-2.5 rounded-lg text-sm text-white/80 cursor-pointer border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] transition-colors"
        >
          Play as guest
        </button>
        <button
          onClick={onWatch}
          className="flex-1 py-2.5 rounded-lg text-sm text-white/40 cursor-pointer border border-white/[0.06] bg-transparent hover:bg-white/[0.04] transition-colors"
        >
          Just watch
        </button>
      </div>
    </motion.div>
  );
}

// ─── Guest carousel (sprite-left + trait-bubble-right) ──────────────

function GuestCarousel({
  notice,
  onPick,
  onBack,
}: {
  notice?: string | null;
  onPick: (name: string) => void;
  onBack: () => void;
}) {
  const [index, setIndex] = useState(0);
  const touchStartRef = useRef<number | null>(null);

  const avatar = avatars[index];
  const traits = characterTraits[avatar.name];

  const cycle = useCallback((delta: number) => {
    setIndex((i) => (i + delta + avatars.length) % avatars.length);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); cycle(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); cycle(1); }
      else if (e.key === 'Enter') { e.preventDefault(); onPick(avatar.name); }
      else if (e.key === 'Escape') { e.preventDefault(); onBack(); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cycle, avatar.name, onPick, onBack]);

  function handleTouchStart(e: React.TouchEvent) {
    touchStartRef.current = e.touches[0].clientX;
  }
  function handleTouchEnd(e: React.TouchEvent) {
    if (touchStartRef.current == null) return;
    const delta = e.changedTouches[0].clientX - touchStartRef.current;
    touchStartRef.current = null;
    if (Math.abs(delta) > 40) cycle(delta < 0 ? 1 : -1);
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="flex flex-col gap-4"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="text-center">
        <h2 className="text-base font-bold text-white">Pick your character</h2>
        <p className="text-[11px] text-white/40 mt-1">← → swipe · Enter to play · Esc to go back</p>
      </div>

      {notice && (
        <div
          className="text-xs text-amber-300/90 text-center rounded-lg px-3 py-2"
          style={{ background: 'rgba(255,180,60,0.08)', border: '1px solid rgba(255,180,60,0.25)' }}
        >
          {notice}
        </div>
      )}

      <div className="flex items-center gap-2">
        <ArrowBtn direction="left" onClick={() => cycle(-1)} />

        <div className="flex-1 flex items-stretch gap-3 min-h-[200px]">
          <AnimatePresence mode="wait">
            <motion.div
              key={avatar.name}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.18 }}
              className="flex items-stretch gap-3 flex-1"
            >
              {/* Sprite on the left */}
              <div
                className="flex flex-col items-center justify-end"
                style={{ minWidth: 80 }}
              >
                <PixelAgent
                  charIndex={avatar.charIndex}
                  direction="down"
                  state="idle"
                  scale={4}
                  cssFilter={avatar.cssFilter}
                />
                <span className="text-[11px] font-bold text-white mt-1">{avatar.name}</span>
              </div>

              {/* Trait conversation bubble on the right */}
              <TraitBubble traits={traits?.traits ?? []} />
            </motion.div>
          </AnimatePresence>
        </div>

        <ArrowBtn direction="right" onClick={() => cycle(1)} />
      </div>

      <div className="flex gap-2">
        <button
          onClick={onBack}
          className="flex-1 py-2 rounded-lg text-xs text-white/50 cursor-pointer border border-white/[0.08] bg-transparent hover:bg-white/[0.04] transition-colors"
        >
          Back
        </button>
        <motion.button
          onClick={() => onPick(avatar.name)}
          className="flex-[2] py-2.5 rounded-lg text-sm text-white font-semibold cursor-pointer border-none bg-accent"
          style={{ boxShadow: '0 0 16px rgba(255,95,31,0.25)' }}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          Play as {avatar.name}
        </motion.button>
      </div>
    </motion.div>
  );
}

function TraitBubble({ traits }: { traits: string[] }) {
  return (
    <div className="flex-1 relative flex items-center">
      <div
        className="absolute"
        style={{
          left: -8,
          top: '50%',
          width: 0,
          height: 0,
          borderTop: '8px solid transparent',
          borderBottom: '8px solid transparent',
          borderRight: '8px solid #fff',
          transform: 'translateY(-50%)',
          filter: 'drop-shadow(-1px 0 0 rgba(0,0,0,0.08))',
        }}
      />
      <div
        className="flex-1 rounded-xl px-4 py-3"
        style={{
          background: '#fff',
          color: '#1a1a1a',
          boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
        }}
      >
        {traits.length === 0 ? (
          <p className="text-xs text-gray-500 italic">No traits yet.</p>
        ) : (
          <ul className="flex flex-col gap-1 m-0 p-0 list-none">
            {traits.map((t, i) => (
              <li key={i} className="text-[12px] leading-snug font-medium flex gap-2">
                <span className="text-accent">•</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ArrowBtn({ direction, onClick }: { direction: 'left' | 'right'; onClick: () => void }) {
  return (
    <motion.button
      type="button"
      aria-label={direction === 'left' ? 'Previous character' : 'Next character'}
      onClick={onClick}
      className="flex items-center justify-center text-white/80 hover:text-white rounded-full shrink-0"
      style={{
        width: 36,
        height: 36,
        background: 'rgba(255,255,255,0.06)',
        border: '1px solid rgba(255,255,255,0.1)',
      }}
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.95 }}
    >
      {direction === 'left' ? '‹' : '›'}
    </motion.button>
  );
}
