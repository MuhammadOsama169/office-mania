import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { findAvatarByCredentials } from '../data/credentials';

interface Props {
  onLogin: (avatarName: string) => void;
  /** Optional notice shown at the top of the modal (e.g. idle-disconnect message). */
  notice?: string | null;
}

export function LoginModal({ onLogin, notice }: Props) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(true);

  function handleSubmit() {
    const match = findAvatarByCredentials(phone, code);

    if (match) {
      setError('');
      setVisible(false);
      setTimeout(() => onLogin(match), 300);
    } else {
      setError('Wrong number or code');
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') handleSubmit();
  }

  function handleDismiss() {
    setVisible(false);
    setTimeout(() => onLogin(''), 300);
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="fixed inset-0 z-[9999] flex items-center justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={handleDismiss}
          />

          {/* Modal */}
          <motion.div
            className="relative rounded-2xl p-6 w-80 flex flex-col gap-4"
            style={{
              background: '#1a1a1a',
              border: '1px solid rgba(255,255,255,0.08)',
              boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
            }}
            initial={{ scale: 0.9, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, y: 20, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
          >
            {/* Header */}
            <div className="text-center">
              <h2 className="text-lg font-bold text-white">Join the office</h2>
              <p className="text-xs text-white/40 mt-1">Enter your number and secret code to control your character</p>
            </div>

            {/* Notice (e.g. idle-disconnect) */}
            {notice && (
              <div
                className="text-xs text-amber-300/90 text-center rounded-lg px-3 py-2"
                style={{ background: 'rgba(255,180,60,0.08)', border: '1px solid rgba(255,180,60,0.25)' }}
              >
                {notice}
              </div>
            )}

            {/* Phone input */}
            <input
              type="tel"
              placeholder="Phone number"
              value={phone}
              onChange={(e) => { setPhone(e.target.value); setError(''); }}
              onKeyDown={handleKeyDown}
              autoFocus
              className="w-full bg-white/[0.06] border border-white/[0.08] rounded-lg px-4 py-2.5 text-sm text-white placeholder-white/30 outline-none focus:border-accent/50 transition-colors"
            />

            {/* Code input */}
            <input
              type="text"
              placeholder="Secret code"
              value={code}
              onChange={(e) => { setCode(e.target.value); setError(''); }}
              onKeyDown={handleKeyDown}
              className="w-full bg-white/[0.06] border border-white/[0.08] rounded-lg px-4 py-2.5 text-sm text-white placeholder-white/30 outline-none focus:border-accent/50 transition-colors"
            />

            {/* Error */}
            {error && (
              <p className="text-xs text-red-400 text-center -mt-2">{error}</p>
            )}

            {/* Buttons */}
            <div className="flex gap-3">
              <button
                onClick={handleDismiss}
                className="flex-1 py-2.5 rounded-lg text-sm text-white/40 cursor-pointer border border-white/[0.06] bg-transparent hover:bg-white/[0.04] transition-colors"
              >
                Just watch
              </button>
              <motion.button
                onClick={handleSubmit}
                className="flex-1 py-2.5 rounded-lg text-sm text-white font-semibold cursor-pointer border-none bg-accent"
                style={{ boxShadow: '0 0 16px rgba(255,95,31,0.25)' }}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                Enter
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
