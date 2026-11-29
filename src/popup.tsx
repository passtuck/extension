import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { ApiError, errorMessage, UserError } from '../../app/src/api';
import type { Session } from '../../app/src/session';
import { fillPage, type FillResult } from './fill';
import { s } from './strings';
import { hostMatches, hostOf } from './match';
import { credentials, ext, loadEntries, loadPrefs, lock, login, restore, serverOrigin, type Entry } from './vault';
import './popup.css';

function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    restore()
      .then(setSession)
      .catch(() => setSession(null));
  }, []);
  if (session === undefined) return <p className="muted pad">{s('loading')}</p>;
  if (!session) return <Login onDone={setSession} />;
  return (
    <Vault
      session={session}
      onLock={async () => {
        await lock();
        setSession(null);
      }}
    />
  );
}

function Login({ onDone }: { onDone: (s: Session) => void }) {
  const [server, setServer] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [needTotp, setNeedTotp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPrefs().then((p) => {
      setServer(p.server);
      setEmail(p.email);
    });
  }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    let origin: string;
    try {
      origin = serverOrigin(server);
    } catch (err) {
      setError(errorMessage(err));
      return;
    }
    const granted = ext.permissions.request({ origins: [`${origin}/*`] });
    setBusy(true);
    (async () => {
      try {
        if (!(await granted)) throw new UserError(s('permissionDenied'));
        onDone(await login(origin, email, password, needTotp ? totp.trim() : undefined));
      } catch (err) {
        if (err instanceof ApiError && err.code === 'totp_required') setNeedTotp(true);
        else setError(errorMessage(err));
        if (err instanceof ApiError && err.code === 'invalid_totp') setTotp('');
      } finally {
        setBusy(false);
      }
    })();
  }

  return (
    <form className="pad stack" onSubmit={submit}>
      <h1>Passtuck</h1>
      {!needTotp && (
        <>
          <label>
            {s('server')}
            <input type="url" required value={server} onChange={(e) => setServer(e.target.value)} />
          </label>
          <label>
            {s('email')}
            <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus={!email} />
          </label>
          <label>
            {s('password')}
            <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus={!!email} />
          </label>
        </>
      )}
      {needTotp && (
        <label>
          {s('needTotp')}
          <input
            className="otp"
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            value={totp}
            onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))}
          />
        </label>
      )}
      {error && <p className="error">{error}</p>}
      <button className="primary" disabled={busy || (needTotp && totp.length !== 6)}>
        {busy ? s('signingIn') : s('signIn')}
      </button>
    </form>
  );
}

function Vault({ session, onLock }: { session: Session; onLock: () => void }) {
  const [tab, setTab] = useState<chrome.tabs.Tab | null>(null);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    ext.tabs.query({ active: true, currentWindow: true }).then(([t]) => setTab(t ?? null));
    loadEntries(session)
      .then(setEntries)
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) onLock();
        else setStatus({ text: errorMessage(err), error: true });
      });
  }, [session]);

  const pageHost = tab?.url ? hostOf(tab.url) : null;
  const shown = useMemo(() => {
    if (!entries) return [];
    const q = query.trim().toLowerCase();
    const list = q
      ? entries.filter((e) => [e.item.meta.name, e.item.meta.fields.username ?? '', e.host ?? '', e.project.name].some((v) => v.toLowerCase().includes(q)))
      : entries.filter((e) => hostMatches(e.host, pageHost));
    return list.sort((a, b) => a.item.meta.name.localeCompare(b.item.meta.name, undefined, { sensitivity: 'base', numeric: true }));
  }, [entries, query, pageHost]);

  async function act(e: Entry, kind: 'fill' | 'copy') {
    setBusy(e.item.id);
    setStatus(null);
    try {
      const c = await credentials(session, e);
      if (kind === 'copy') {
        await navigator.clipboard.writeText(c.password);
        setStatus({ text: s('copied') });
        return;
      }
      const [res] = await ext.scripting.executeScript({ target: { tabId: tab!.id! }, func: fillPage, args: [e.host!, c.username, c.password, c.code] });
      const r = res?.result as FillResult | undefined;
      if (!r?.ok) setStatus({ text: s('wrongSite'), error: true });
      else if (!r.filled) setStatus({ text: s('noFields'), error: true });
      else window.close();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onLock();
      setStatus({ text: errorMessage(err), error: true });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="vault">
      <header className="pad bar">
        <span className="muted ellipsis" title={session.email}>
          {session.email}
        </span>
        <button className="link" onClick={onLock}>
          {s('lock')}
        </button>
      </header>
      <div className="pad">
        <input type="search" autoFocus placeholder={s('search')} value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <p className="pad section">{query ? s('all') : s('forSite')}</p>
      {entries === null && !status && <p className="pad muted">{s('loading')}</p>}
      {entries && shown.length === 0 && (
        <p className="pad muted">{query || !pageHost ? s('nothing') : s('nothingForSite', { host: pageHost })}</p>
      )}
      <ul className="list">
        {shown.map((e) => {
          const canFill = hostMatches(e.host, pageHost) && tab?.id !== undefined;
          return (
            <li key={e.item.id}>
              <span className="tile" aria-hidden="true">
                {(e.item.meta.name.trim()[0] ?? '?').toUpperCase()}
              </span>
              <span className="info">
                <span className="name ellipsis">{e.item.meta.name}</span>
                <span className="muted ellipsis">{e.item.meta.fields.username || e.host || e.project.name}</span>
              </span>
              {canFill && (
                <button className="primary small" disabled={busy !== null} onClick={() => act(e, 'fill')}>
                  {s('fill')}
                </button>
              )}
              <button className="small" disabled={busy !== null} onClick={() => act(e, 'copy')} title={s('copy')} aria-label={s('copy')}>
                ⧉
              </button>
            </li>
          );
        })}
      </ul>
      {status && <p className={`pad ${status.error ? 'error' : 'ok'}`}>{status.text}</p>}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
