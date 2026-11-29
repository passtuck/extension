import { useEffect, useState } from 'react';
import { ApiError, errorMessage } from '../../../../app/src/api';
import type { Session } from '../../../../app/src/session';
import { loadEntries, type Entry } from '../../vault/entries';

export function useEntries(session: Session, onExpired: () => void) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    loadEntries(session)
      .then((list) => alive && setEntries(list))
      .catch((err) => {
        if (!alive) return;
        if (err instanceof ApiError && err.status === 401) onExpired();
        else setError(errorMessage(err));
      });
    return () => {
      alive = false;
    };
  }, [session]);
  return { entries, error };
}
