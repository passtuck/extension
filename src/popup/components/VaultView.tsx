import { useMemo, useState } from 'react';
import { ApiError, errorMessage } from '../../../../app/src/api';
import { Mark, Wordmark } from '../../../../app/src/components/Brand';
import { Icon } from '../../../../app/src/components/Icon';
import type { Session } from '../../../../app/src/session';
import { hostMatches } from '../../shared/match';
import { s } from '../../shared/strings';
import { entryName, entrySubtitle, type Entry } from '../../vault/entries';
import { copyPassword, fillTab } from '../actions';
import { useActiveTab } from '../hooks/useActiveTab';
import { useEntries } from '../hooks/useEntries';
import { EntryItem } from './EntryItem';

type Status = { text: string; error: boolean } | null;

export function VaultView({ session, onLock }: { session: Session; onLock: () => void }) {
  const tab = useActiveTab();
  const { entries, error } = useEntries(session, onLock);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);

  const shown = useMemo(() => {
    if (!entries) return [];
    const q = query.trim().toLowerCase();
    if (!q) return entries.filter((e) => hostMatches(e.host, tab.host));
    return entries.filter((e) => [entryName(e), entrySubtitle(e), e.host ?? ''].some((v) => v.toLowerCase().includes(q)));
  }, [entries, query, tab.host]);

  async function run(action: () => Promise<string | null>, closeOnSuccess: boolean) {
    setBusy(true);
    setStatus(null);
    try {
      const message = await action();
      if (message === null && closeOnSuccess) window.close();
      else if (message) setStatus({ text: message, error: closeOnSuccess });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onLock();
      setStatus({ text: errorMessage(err), error: true });
    } finally {
      setBusy(false);
    }
  }

  const empty = query || !tab.host ? s('nothing') : s('nothingForSite', { host: tab.host });
  const shownStatus: Status = status ?? (error ? { text: error, error: true } : null);

  return (
    <div className="vault">
      <header className="vault__header">
        <Mark size={22} />
        <Wordmark height={17} title="Passtuck" />
        <button className="icon-button vault__lock" onClick={onLock} title={s('lock')} aria-label={s('lock')}>
          <Icon name="lock" size={16} />
        </button>
      </header>

      <div className="vault__search">
        <Icon name="search" size={16} />
        <input type="search" autoFocus placeholder={s('search')} value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      <h3 className="vault__section">
        {query ? s('all') : s('forSite')}
        {!query && tab.host && <span className="vault__host">{tab.host}</span>}
      </h3>

      <ul className="vault__list">
        {!entries && !error && <li className="vault__empty">{s('loading')}</li>}
        {entries && !shown.length && <li className="vault__empty">{empty}</li>}
        {shown.map((entry) => (
          <EntryItem
            key={entry.item.id}
            entry={entry}
            canFill={tab.tabId !== null && hostMatches(entry.host, tab.host)}
            disabled={busy}
            onFill={() => run(() => fillTab(session, entry, tab.tabId!), true)}
            onCopy={() => run(() => copyPassword(session, entry), false)}
          />
        ))}
      </ul>

      <footer className="vault__footer">
        {shownStatus ? (
          <span className={shownStatus.error ? 'vault__status vault__status--error' : 'vault__status vault__status--ok'}>{shownStatus.text}</span>
        ) : (
          <span className="vault__account">{session.email}</span>
        )}
      </footer>
    </div>
  );
}
