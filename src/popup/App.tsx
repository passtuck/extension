import { useEffect, useState } from 'react';
import { isLocale, setLocale } from '../../../app/src/i18n';
import { IconContext } from '../../../app/src/siteIcons';
import { setThemePref } from '../../../app/src/theme';
import { ext } from '../shared/browser';
import { s, setStringsLocale } from '../shared/strings';
import { loadPrefs, lock, refreshAccount, restore, type VaultSession } from '../vault/session';
import { LoginView } from './components/LoginView';
import { VaultView } from './components/VaultView';

function applyAccountLook(locale: string | null | undefined) {
  setStringsLocale(locale);
  if (isLocale(locale)) setLocale(locale);
}

export function App() {
  const [session, setSession] = useState<VaultSession | null | undefined>(undefined);
  const [, rerender] = useState(0);

  useEffect(() => {
    loadPrefs().then((p) => {
      if (p.theme) setThemePref(p.theme);
      applyAccountLook(p.locale);
    });
    const load = () =>
      restore()
        .then((next) => {
          if (next) {
            applyAccountLook(next.locale);
            refreshAccount(next)
              .then(({ locale, theme, relink }) => {
                if (relink) {
                  setSession(null);
                  return;
                }
                if (theme) setThemePref(theme);
                if (locale === next.locale) return;
                applyAccountLook(locale);
                rerender((n) => n + 1);
              })
              .catch(() => {});
          }
          setSession(next);
        })
        .catch(() => setSession(null));
    load();
    const tokenOf = (v: unknown) => (v as { token?: string } | undefined)?.token;
    const onChange = (changes: Record<string, chrome.storage.StorageChange>) => {
      const change = changes.session;
      if (change && tokenOf(change.newValue) !== tokenOf(change.oldValue)) load();
    };
    ext.storage.session.onChanged.addListener(onChange);
    return () => ext.storage.session.onChanged.removeListener(onChange);
  }, []);

  if (session === undefined) return <p className="popup-loading">{s('loading')}</p>;
  if (!session) return <LoginView />;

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
