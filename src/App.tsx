import { useState, useCallback } from 'react';
import { OfficeScene } from './components/OfficeScene';
import { Background } from './components/Background';
import { LoginModal } from './components/LoginModal';

function App() {
  const [starredNames] = useState<Set<string>>(new Set());
  const [controlledName, setControlledName] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(true);
  const [idleMessage, setIdleMessage] = useState<string | null>(null);

  const handleLogin = useCallback((name: string) => {
    setControlledName(name || null);
    setShowModal(false);
    setIdleMessage(null);
  }, []);

  const handleIdleDisconnect = useCallback(() => {
    setControlledName(null);
    setIdleMessage('You were disconnected for being idle. Log in again to keep playing.');
    setShowModal(true);
  }, []);

  return (
    <div className="w-screen h-screen overflow-hidden relative">
      <Background />
      <OfficeScene
        starredNames={starredNames}
        controlledName={controlledName}
        onIdleDisconnect={handleIdleDisconnect}
      />
      {showModal && <LoginModal onLogin={handleLogin} notice={idleMessage} />}
    </div>
  );
}

export default App;
