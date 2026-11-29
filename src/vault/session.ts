import { fromB64, importPrivateKey, type KdfParams } from '../../../app/src/core/index.js';
import { api, setApiBase, UserError } from '../../../app/src/api';
import type { LinkPayload } from '../../../app/src/extensionLink';
import type { Session } from '../../../app/src/session';
import type { ThemePref } from '../../../app/src/theme';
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
  return { server: DEFAULT_SERVER, ...prefs };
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
}

export async function restore(): Promise<VaultSession | null> {
  const stored = await readStored();
  if (!stored) return null;
  if (Date.now() - stored.lastUsed > AUTO_LOCK_MS) {
    await lock();
    return null;
  }
  await ext.storage.session.set({ session: { ...stored, lastUsed: Date.now() } });
  setApiBase(stored.server);
  const { privateKey, lastUsed, ...rest } = stored;
  return { ...rest, privateKey: await importPrivateKey(fromB64(privateKey)) };
}

export async function lock(): Promise<void> {
  const stored = await readStored();
  await ext.storage.session.remove('session');
  if (!stored) return;
  setApiBase(stored.server);
  await api.logout(stored.token).catch(() => {});
}
