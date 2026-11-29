import { deriveLogin, exportUserKeyRaw, fromB64, importAesKey, toB64, unlockPrivateKey, type KdfParams } from '../../../app/src/core/index.js';
import { api, setApiBase, UserError } from '../../../app/src/api';
import { normalizeEmail, type Session } from '../../../app/src/session';
import { ext } from '../shared/browser';
import { s } from '../shared/strings';

const AUTO_LOCK_MS = 15 * 60 * 1000;
const DEFAULT_SERVER = 'http://localhost:8080';

interface StoredSession {
  server: string;
  userId: string;
  email: string;
  token: string;
  publicKey: string;
  salt: string;
  kdf: KdfParams;
  protectedKey: string;
  protectedPrivateKey: string;
  locale: string | null;
  userKey: string;
  lastUsed: number;
}

export type VaultSession = Session & { server: string };

export interface Prefs {
  server: string;
  email: string;
}

export async function loadPrefs(): Promise<Prefs> {
  const { prefs } = (await ext.storage.local.get('prefs')) as { prefs?: Prefs };
  return prefs ?? { server: DEFAULT_SERVER, email: '' };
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

async function open(stored: StoredSession, userKey: CryptoKey): Promise<VaultSession> {
  setApiBase(stored.server);
  const privateKey = await unlockPrivateKey(userKey, stored.protectedPrivateKey);
  return { ...stored, userKey, privateKey };
}

export async function login(server: string, email: string, password: string, totp?: string): Promise<VaultSession> {
  const origin = serverOrigin(server);
  setApiBase(origin);
  email = normalizeEmail(email);
  const { salt, kdf } = await api.prelogin(email);
  const { encKey, authHash } = await deriveLogin(password, salt, kdf);
  const res = await api.login({ email, authHash, totp });
  const raw = await exportUserKeyRaw(encKey, res.protectedKey);
  try {
    const stored: StoredSession = {
      server: origin,
      userId: res.userId,
      email,
      token: res.token,
      publicKey: res.publicKey,
      salt,
      kdf,
      protectedKey: res.protectedKey,
      protectedPrivateKey: res.protectedPrivateKey,
      locale: res.locale,
      userKey: toB64(raw),
      lastUsed: Date.now(),
    };
    await ext.storage.session.set({ session: stored });
    await ext.storage.local.set({ prefs: { server: origin, email } satisfies Prefs });
    return await open(stored, await importAesKey(raw));
  } finally {
    raw.fill(0);
  }
}

export async function restore(): Promise<VaultSession | null> {
  const stored = await readStored();
  if (!stored) return null;
  if (Date.now() - stored.lastUsed > AUTO_LOCK_MS) {
    await lock();
    return null;
  }
  await ext.storage.session.set({ session: { ...stored, lastUsed: Date.now() } });
  return open(stored, await importAesKey(fromB64(stored.userKey)));
}

export async function lock(): Promise<void> {
  const stored = await readStored();
  await ext.storage.session.remove('session');
  if (!stored) return;
  setApiBase(stored.server);
  await api.logout(stored.token).catch(() => {});
}
