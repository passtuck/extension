import { deriveLogin, exportUserKeyRaw, fromB64, importAesKey, itemUrl, parseTotp, toB64, totpCode, unlockPrivateKey, type KdfParams } from '../../app/src/core/index.js';
import { api, setApiBase, UserError } from '../../app/src/api';
import { hostOf } from './match';
import { s as str } from './strings';
import { normalizeEmail, type Session } from '../../app/src/session';
import { loadItems, loadOrg, revealSecret, type DecryptedItem, type ProjectNode } from '../../app/src/workspace';

export const ext: typeof chrome = (globalThis as { browser?: typeof chrome }).browser ?? chrome;

const AUTO_LOCK_MS = 15 * 60 * 1000;

interface Stored {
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

export interface Prefs {
  server: string;
  email: string;
}

export interface Entry {
  item: DecryptedItem;
  project: ProjectNode;
  orgName: string;
  host: string | null;
}

export async function loadPrefs(): Promise<Prefs> {
  const { prefs } = (await ext.storage.local.get('prefs')) as { prefs?: Prefs };
  return prefs ?? { server: 'http://localhost:8080', email: '' };
}

export function serverOrigin(server: string): string {
  const u = new URL(server.trim());
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname))) throw new UserError(str('insecureServer'));
  return u.origin;
}

export async function login(server: string, email: string, password: string, totp?: string): Promise<Session> {
  const origin = serverOrigin(server);
  setApiBase(origin);
  email = normalizeEmail(email);
  const { salt, kdf } = await api.prelogin(email);
  const { encKey, authHash } = await deriveLogin(password, salt, kdf);
  const res = await api.login({ email, authHash, totp });
  const raw = await exportUserKeyRaw(encKey, res.protectedKey);
  try {
    const userKey = await importAesKey(raw);
    const privateKey = await unlockPrivateKey(userKey, res.protectedPrivateKey);
    const stored: Stored = {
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
    await ext.storage.session.set({ vault: stored });
    await ext.storage.local.set({ prefs: { server: origin, email } satisfies Prefs });
    return { ...stored, userKey, privateKey };
  } finally {
    raw.fill(0);
  }
}

export async function restore(): Promise<Session | null> {
  const { vault } = (await ext.storage.session.get('vault')) as { vault?: Stored };
  if (!vault) return null;
  if (Date.now() - vault.lastUsed > AUTO_LOCK_MS) {
    await lock();
    return null;
  }
  setApiBase(vault.server);
  const userKey = await importAesKey(fromB64(vault.userKey));
  const privateKey = await unlockPrivateKey(userKey, vault.protectedPrivateKey);
  await ext.storage.session.set({ vault: { ...vault, lastUsed: Date.now() } });
  return { ...vault, userKey, privateKey };
}

export async function lock(): Promise<void> {
  const { vault } = (await ext.storage.session.get('vault')) as { vault?: Stored };
  await ext.storage.session.remove('vault');
  if (vault) {
    setApiBase(vault.server);
    await api.logout(vault.token).catch(() => {});
  }
}

export async function loadEntries(s: Session): Promise<Entry[]> {
  const orgs = (await api.orgs(s.token)).filter((o) => o.status === 'active' && o.orgKey);
  const perOrg = await Promise.all(
    orgs.map(async (org) => {
      const state = await loadOrg(s, org);
      const perProject = await Promise.all(
        state.projects
          .filter((p) => p.key && p.perms.includes('view'))
          .map(async (project) =>
            (await loadItems(s, project).catch(() => [])).map((item) => ({ item, project, orgName: org.name, host: hostOf(itemUrl(item.meta)) })),
          ),
      );
      return perProject.flat();
    }),
  );
  return perOrg.flat().filter((e) => e.item.meta.secretKeys?.includes('password'));
}

export async function credentials(s: Session, e: Entry) {
  const secret = await revealSecret(s, e.project, e.item.id, { action: 'copy', field: 'password' });
  const totp = secret.fields.totp ? parseTotp(secret.fields.totp) : null;
  return {
    username: e.item.meta.fields.username ?? secret.fields.username ?? '',
    password: secret.fields.password ?? '',
    code: totp ? await totpCode(totp) : '',
  };
}
