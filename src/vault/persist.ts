import { decryptBytes, encryptBytes, fromB64, importAesKey, toB64, utf8Encoder } from '../../../app/src/core/index.js';
import { api, ApiError, setApiBase } from '../../../app/src/api';
import { ext } from '../shared/browser';

const AAD = 'passtuck/extension-session/v1';
const KEY = 'persisted';

interface Persisted {
  server: string;
  token: string;
  blob: string;
  lastActive: number;
}

const read = async () => ((await ext.storage.local.get(KEY)) as { [KEY]?: Persisted })[KEY] ?? null;

export const forgetPersisted = () => ext.storage.local.remove(KEY);

export async function persistSession(session: { server: string; token: string }): Promise<void> {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  try {
    setApiBase(session.server);
    await api.setSessionKey(session.token, toB64(raw));
    const blob = await encryptBytes(await importAesKey(raw), utf8Encoder.encode(JSON.stringify(session)), AAD);
    await ext.storage.local.set({ [KEY]: { server: session.server, token: session.token, blob, lastActive: Date.now() } satisfies Persisted });
  } finally {
    raw.fill(0);
  }
}

export async function touchPersisted(token: string): Promise<void> {
  const p = await read();
  if (p?.token === token) await ext.storage.local.set({ [KEY]: { ...p, lastActive: Date.now() } });
}

export async function resumeSession<T>(maxIdleMs: number): Promise<T | null> {
  const p = await read();
  if (!p) return null;
  if (Date.now() - p.lastActive > maxIdleMs) {
    await forgetPersisted();
    return null;
  }
  setApiBase(p.server);
  let key: string;
  try {
    key = (await api.sessionKey(p.token)).key;
  } catch (err) {
    if (!(err instanceof ApiError && err.code === 'network_error')) await forgetPersisted();
    return null;
  }
  const raw = fromB64(key);
  try {
    const plain = await decryptBytes(await importAesKey(raw), p.blob, AAD);
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    await forgetPersisted();
    return null;
  } finally {
    raw.fill(0);
  }
}
