import { useState, useCallback } from 'react';
import { Background } from './components/Background';
import { LoginPage } from './pages/LoginPage';
import { GamePage } from './pages/GamePage';
import type { PickResult } from './components/CharacterPicker';

// One UUID per browser tab (module scope — minted exactly once at load).
// Used for Convex ownership of `players` rows so an authed login can take
// over from a guest session holding the same character.
const SESSION_ID: string =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

function App() {
  const [starredNames] = useState<Set<string>>(new Set());
  const [controlledName, setControlledName] = useState<string | null>(null);
  const [authed, setAuthed] = useState(false);
  const [showLogin, setShowLogin] = useState(true);
  const [idleMessage, setIdleMessage] = useState<string | null>(null);

  const handlePick = useCallback(({ name, authed: isAuthed }: PickResult) => {
    setControlledName(name || null);
    setAuthed(isAuthed);
    setShowLogin(false);
    setIdleMessage(null);
  }, []);

  const handleWatch = useCallback(() => {
    setControlledName(null);
    setAuthed(false);
    setShowLogin(false);
    setIdleMessage(null);
  }, []);

  const handleIdleDisconnect = useCallback(() => {
    setControlledName(null);
    setAuthed(false);
    setIdleMessage('You were disconnected for being idle. Log in again to keep playing.');
    setShowLogin(true);
  }, []);

  const handlePreempted = useCallback(() => {
    setControlledName(null);
    setAuthed(false);
    setIdleMessage('Someone claimed this character. Pick another one.');
    setShowLogin(true);
  }, []);

  return (
    <div className="w-screen h-[100dvh] overflow-hidden relative">
      <Background />
      <GamePage
        starredNames={starredNames}
        controlledName={showLogin ? null : controlledName}
        sessionId={SESSION_ID}
        authed={authed}
        onIdleDisconnect={handleIdleDisconnect}
        onPreempted={handlePreempted}
      />
      {showLogin && (
        <LoginPage onPick={handlePick} onWatch={handleWatch} notice={idleMessage} />
      )}
    </div>
  );
}

export default App;
