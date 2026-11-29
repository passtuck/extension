import { useEffect, useState } from 'react';
import { IconContext } from '../../../app/src/siteIcons';
import { s } from '../shared/strings';
import { lock, restore, type VaultSession } from '../vault/session';
import { LoginView } from './components/LoginView';
import { VaultView } from './components/VaultView';

export function App() {
  const [session, setSession] = useState<VaultSession | null | undefined>(undefined);

  useEffect(() => {
    restore()
      .then(setSession)
      .catch(() => setSession(null));
  }, []);

  if (session === undefined) return <p className="popup-loading">{s('loading')}</p>;
  if (!session) return <LoginView onSignedIn={setSession} />;

  const signOut = async () => {
    await lock();
    setSession(null);
  };
  return (
    <IconContext.Provider value={{ token: session.token }}>
      <VaultView session={session} onLock={signOut} />
    </IconContext.Provider>
  );
}
