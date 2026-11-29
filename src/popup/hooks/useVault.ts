import { useCallback, useEffect, useState } from 'react';
import { ApiError, errorMessage } from '../../../../app/src/api';
import { isOffline, onOfflineChange } from '../../../../app/src/offline';
import type { Session } from '../../../../app/src/session';
import { loadVault, type Vault } from '../../vault/entries';

export function useVault(session: Session, onExpired: () => void) {
  const [vault, setVault] = useState<Vault | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(isOffline());

  useEffect(() => onOfflineChange(setOffline), []);

  const reload = useCallback(async () => {
    try {
      setVault(await loadVault(session));
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onExpired();
      else setError(errorMessage(err));
    }
  }, [session]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { vault, error, offline, reload, setVault };
}
