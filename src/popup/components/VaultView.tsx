import { useState } from 'react';
import { ApiError, errorMessage } from '../../../../app/src/api';
import { ext } from '../../shared/browser';
import { hostMatches } from '../../shared/match';
import { s } from '../../shared/strings';
import { canFill, type Entry } from '../../vault/entries';
import type { VaultSession } from '../../vault/session';
import { copyPassword, copyText, fillTab } from '../actions';
import { applyFilters, initialFilters, isDefault, suggestedFor, type Filters } from '../filters';
import { useActiveTab } from '../hooks/useActiveTab';
import { useEntries } from '../hooks/useEntries';
import { EntryList } from './EntryList';
import { FilterBar } from './FilterBar';
import { ItemScreen } from './ItemScreen';
import { VaultHeader } from './VaultHeader';

type Status = { text: string; error: boolean } | null;

export function VaultView({ session, onLock }: { session: VaultSession; onLock: () => void }) {
  const tab = useActiveTab();
  const { entries, error } = useEntries(session, onLock);
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [openId, setOpenId] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);

  const fillableHere = (e: Entry) => tab.tabId !== null && canFill(e) && hostMatches(e.host, tab.host);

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

  const fill = (e: Entry) => run(() => fillTab(session, e, tab.tabId!), true);
  const copy = (e: Entry) => run(() => copyPassword(session, e), false);
  const opened = entries?.find((e) => e.item.id === openId) ?? null;
  const shownStatus: Status = status ?? (error ? { text: error, error: true } : null);

  function body() {
    if (!entries) return !error && <p className="vault__note">{s('loading')}</p>;
    if (opened) {
      return (
        <ItemScreen
          session={session}
          entry={opened}
          fillHost={fillableHere(opened) ? tab.host : null}
          busy={busy}
          onBack={() => setOpenId(null)}
          onFill={() => fill(opened)}
          onCopy={(text, label) => run(() => copyText(text, label), false)}
        />
      );
    }
    if (!entries.length) return <p className="vault__note">{s('empty')}</p>;
    const listProps = { busy, canFill: fillableHere, onOpen: (e: Entry) => setOpenId(e.item.id), onFill: fill, onCopy: copy };
    const filtered = applyFilters(entries, filters);
    const suggested = isDefault(filters) ? suggestedFor(entries, tab.host) : [];
    const rest = filtered.filter((e) => !suggested.includes(e));
    return (
      <>
        <FilterBar entries={entries} filters={filters} onChange={setFilters} />
        <div className="vault__lists">
          {isDefault(filters) && tab.host && (
            <EntryList title={s('forSite')} hint={tab.host} entries={suggested} empty={s('nothingForSite', { host: tab.host })} {...listProps} />
          )}
          <EntryList title={s('all')} entries={rest} empty={suggested.length ? undefined : s('nothing')} {...listProps} />
        </div>
      </>
    );
  }

  return (
    <div className="vault">
      <VaultHeader onOpenWeb={() => ext.tabs.create({ url: session.server })} onLock={onLock} />
      {body()}
      <footer className="vault__footer">
        {shownStatus ? (
          <span className={`vault__status vault__status--${shownStatus.error ? 'error' : 'ok'}`}>{shownStatus.text}</span>
        ) : (
          <span className="vault__account">{session.email}</span>
        )}
      </footer>
    </div>
  );
}
