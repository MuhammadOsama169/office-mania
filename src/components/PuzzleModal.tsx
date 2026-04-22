import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MemePuzzle } from './MemePuzzle';
import { isSolved } from '../data/memes';
import type { Item } from '../types';

interface Props {
  memeUrl: string;
  pieces: number[];
  gridSize: number;
  onSwap: (a: number, b: number) => void;
  onGiveUp: () => void;
  onRefresh: () => void;
  /** Called exactly once when the pieces reach the solved arrangement. Parent
   *  reveals the reward by setting `awardedItem` / `emptyAward`. The elapsed
   *  seconds count is passed so the parent can record it to the leaderboard. */
  onSolve: (elapsedSeconds: number) => void;
  /** Called when the user hits Claim on the reward overlay. Parent should
   *  grant the item, mark the chest opened, and unmount the modal. */
  onClaim: () => void;
  awardedItem?: Item | null;
  emptyAward?: boolean;
}

export function PuzzleModal({
  memeUrl, pieces, gridSize, onSwap, onGiveUp, onRefresh, onSolve, onClaim,
  awardedItem, emptyAward,
}: Props) {
  const [elapsed, setElapsed] = useState(0);
  const startRef = useRef<number | null>(null);
  const solvedFiredRef = useRef(false);

  useEffect(() => {
    startRef.current = Date.now();
    const id = setInterval(() => setElapsed(Date.now() - (startRef.current ?? Date.now())), 250);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (awardedItem !== undefined || emptyAward) onClaim();
      else onGiveUp();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onGiveUp, onClaim, awardedItem, emptyAward]);

  useEffect(() => {
    if (solvedFiredRef.current) return;
    if (isSolved(pieces)) {
      solvedFiredRef.current = true;
      const elapsedSec = startRef.current != null
        ? (Date.now() - startRef.current) / 1000
        : elapsed / 1000;
      onSolve(elapsedSec);
    }
  }, [pieces, onSolve, elapsed]);

  const secs = Math.floor(elapsed / 1000);
  const timeLabel = `${Math.floor(secs / 60)}:${(secs % 60).toString().padStart(2, '0')}`;
  const solved = awardedItem !== undefined || emptyAward;

  return (
    <AnimatePresence>
      <motion.div
        key="puzzle-backdrop"
        className="fixed inset-0 z-[9999] flex items-center justify-center px-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
      >
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

        <motion.div
          className="relative rounded-2xl p-5 flex flex-col gap-3"
          style={{
            background: '#1a1a1a',
            border: '1px solid rgba(255,255,255,0.08)',
            boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
            maxWidth: '96vw',
          }}
          initial={{ scale: 0.9, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.9, y: 20, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 25 }}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-white">Assemble the meme</h2>
              <p className="text-[11px] text-white/40">Drag tiles to swap · solve to unlock a weapon</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-white/50 font-mono tabular-nums">{timeLabel}</span>
              <IconButton title="New meme" onClick={onRefresh}>
                {/* refresh glyph */}
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
                  <path d="M21 3v5h-5" />
                  <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
                  <path d="M3 21v-5h5" />
                </svg>
              </IconButton>
            </div>
          </div>

          <MemePuzzle
            memeUrl={memeUrl}
            pieces={pieces}
            gridSize={gridSize}
            onSwap={onSwap}
          />

          {solved ? (
            <motion.div
              className="flex items-center gap-3 rounded-xl px-3 py-2"
              style={{
                background: 'rgba(10, 20, 14, 0.75)',
                border: '1px solid rgba(120,220,140,0.35)',
              }}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 400, damping: 24 }}
            >
              <img
                src={emptyAward ? '/sprites/items/I_Chest01.png' : '/sprites/items/I_Chest02.png'}
                alt={emptyAward ? 'Empty chest' : 'Opened chest'}
                style={{ width: 40, height: 40, imageRendering: 'pixelated' }}
                draggable={false}
              />
              <div className="flex-1 min-w-0 flex flex-col">
                {emptyAward ? (
                  <>
                    <span className="text-xs text-white/85 font-semibold">Chest was empty</span>
                    <span className="text-[10px] text-white/40">Try another chest</span>
                  </>
                ) : awardedItem && (
                  <>
                    <span className="text-[10px] uppercase tracking-wider text-white/45 font-semibold">You found</span>
                    <span className="text-sm text-amber-200 font-semibold truncate">{awardedItem.name}</span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={onClaim}
                className="py-2 px-4 rounded-lg text-xs text-white font-semibold bg-accent hover:brightness-110 transition-colors"
                style={{ boxShadow: '0 0 16px rgba(255,95,31,0.25)' }}
              >
                {emptyAward ? 'Close' : 'Claim'}
              </button>
            </motion.div>
          ) : (
            <button
              type="button"
              onClick={onGiveUp}
              className="w-full py-2 rounded-lg text-xs text-white/60 border border-white/[0.08] bg-transparent hover:bg-white/[0.04] transition-colors"
            >
              Give up
            </button>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

function IconButton({ title, onClick, children }: { title: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className="flex items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-white/75 hover:text-white hover:bg-white/[0.08] transition-colors"
      style={{ width: 28, height: 28 }}
    >
      {children}
    </button>
  );
}
