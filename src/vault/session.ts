import { fromB64, importPrivateKey, type KdfParams } from '../../../app/src/core/index.js';
import { api, setApiBase, UserError } from '../../../app/src/api';
import type { LinkPayload } from '../../../app/src/extensionLink';
import { enableOfflineCache } from '../../../app/src/offline';
import type { Session } from '../../../app/src/session';
import type { ThemePref } from '../../../app/src/theme';
import { ext } from '../shared/browser';
import { forgetPersisted, persistSession, resumeSession, touchPersisted } from './persist';
import { s } from '../shared/strings';

const AUTO_LOCK_MS = 15 * 60 * 1000;
const CACHE_PREFIX = 'offline:';

const offlineStore = {
  async get(key: string) {
    const k = CACHE_PREFIX + key;
    return ((await ext.storage.session.get(k)) as Record<string, unknown>)[k];
  },
  async set(key: string, value: unknown) {
    await ext.storage.session.set({ [CACHE_PREFIX + key]: value });
  },
};

async function clearOfflineCache() {
  const all = (await ext.storage.session.get(null)) as Record<string, unknown>;
  const keys = Object.keys(all).filter((k) => k.startsWith(CACHE_PREFIX));
  if (keys.length) await ext.storage.session.remove(keys);
}
export const DEFAULT_SERVER = 'https://app.passtuck.com';

interface StoredSession {
  server: string;
  userId: string;
  email: string;
  token: string;
  publicKey: string;
  salt: string;
  kdf: KdfParams;
  protectedKey: string;
  locale: string | null;
  privateKey: string;
  lastUsed: number;
}

export type VaultSession = Session & { server: string };

export interface Prefs {
  server: string;
  theme?: ThemePref;
  locale?: string | null;
  saveFolder?: string;
}

export async function loadPrefs(): Promise<Prefs> {
  const { prefs } = (await ext.storage.local.get('prefs')) as { prefs?: Prefs };
  return { ...prefs, server: DEFAULT_SERVER };
}

async function savePrefs(patch: Partial<Prefs>) {
  await ext.storage.local.set({ prefs: { ...(await loadPrefs()), ...patch } });
}

export function serverOrigin(server: string): string {
  let url: URL;
  try {
    url = new URL(server.trim());
  } catch {
    throw new UserError(s('insecureServer'));
  }
  const local = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !local) throw new UserError(s('insecureServer'));
  return url.origin;
}

async function readStored(): Promise<StoredSession | null> {
  const { session } = (await ext.storage.session.get('session')) as { session?: StoredSession };
  return session ?? null;
}

export async function saveLinkedSession(server: string, payload: LinkPayload): Promise<void> {
  const stored: StoredSession = {
    server,
    userId: payload.userId,
    email: payload.email,
    token: payload.token,
    publicKey: payload.publicKey,
    salt: payload.salt,
    kdf: payload.kdf,
    protectedKey: payload.protectedKey,
    locale: payload.locale,
    privateKey: payload.privateKey,
    lastUsed: Date.now(),
  };
  await importPrivateKey(fromB64(stored.privateKey));
  await ext.storage.session.set({ session: stored });
  await savePrefs({ server, theme: payload.theme, locale: payload.locale });
  await persistSession(stored).catch(() => {});
}

async function resumed(): Promise<StoredSession | null> {
  const stored = await resumeSession<StoredSession>(AUTO_LOCK_MS);
  return stored && { ...stored, lastUsed: Date.now() };
}

export async function restore(): Promise<VaultSession | null> {
  const stored = (await readStored()) ?? (await resumed());
  if (!stored) return null;
  if (Date.now() - stored.lastUsed > AUTO_LOCK_MS) {
    await lock();
    return null;
  }
  await ext.storage.session.set({ session: { ...stored, lastUsed: Date.now() } });
  await touchPersisted(stored.token);
  setApiBase(stored.server);
  enableOfflineCache(offlineStore, stored.userId);
  const { privateKey, lastUsed, ...rest } = stored;
  return { ...rest, privateKey: await importPrivateKey(fromB64(privateKey)) };
}

export async function refreshAccount(session: VaultSession): Promise<{ locale: string | null; theme: ThemePref | null; relink: boolean }> {
  const { locale, theme, publicKey } = await api.me(session.token);
  if (publicKey !== session.publicKey && !session.privateKey.pq) {
    await lock();
    return { locale, theme, relink: true };
  }
  if (locale !== session.locale) {
    const stored = await readStored();
    if (stored?.token === session.token) await ext.storage.session.set({ session: { ...stored, locale } });
  }
  await savePrefs({ locale, ...(theme ? { theme } : {}) });
  return { locale, theme, relink: false };
}

export async function lock(): Promise<void> {
  const stored = await readStored();
  await ext.storage.session.remove('session');
  await forgetPersisted();
  await clearOfflineCache();
  if (!stored) return;
  setApiBase(stored.server);
  await api.logout(stored.token).catch(() => {});
}
