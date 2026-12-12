import { itemUrl, parseTotp, totpCode } from '../../../app/src/core/index.js';
import { api } from '../../../app/src/api';
import type { Session } from '../../../app/src/session';
import { loadItems, loadOrg, revealSecret, type DecryptedItem, type OrgState, type ProjectNode } from '../../../app/src/workspace';
import { hostOf } from '../shared/match';
import type { Credentials } from '../shared/messages';

export interface Folder {
  project: ProjectNode;
  state: OrgState;
}

export interface Entry extends Folder {
  item: DecryptedItem;
  host: string | null;
  insecure?: boolean;
}

export interface Vault {
  folders: Folder[];
  entries: Entry[];
  favorites: Set<string>;
}

export const entryName = (e: Entry) => e.item.meta.name;

export function entrySubtitle(e: Entry): string {
  const { fields, card } = e.item.meta;
  return fields.username || (card ? `${card.brand.charAt(0).toUpperCase()}${card.brand.slice(1)} •••• ${card.last4}` : '') || e.host || e.project.name;
}

export const hasPassword = (e: Entry) => !!e.item.meta.secretKeys?.includes('password');

export const canFill = (e: Entry) => !!e.host && (hasPassword(e) || !!e.item.meta.fields.username);

export const can = (f: Folder, perm: 'create' | 'edit' | 'delete') => f.project.perms.includes(perm);

export const byName = (a: Entry, b: Entry) => entryName(a).localeCompare(entryName(b), undefined, { sensitivity: 'base', numeric: true });

export async function loadFolders(session: Session): Promise<Folder[]> {
  const orgs = (await api.orgs(session.token)).filter((o) => o.status === 'active' && o.orgKey);
  const states = await Promise.all(orgs.map((org) => loadOrg(session, org)));
  return states.flatMap((state) => state.projects.filter((p) => p.key && p.perms.includes('view')).map((project) => ({ project, state })));
}

export async function loadVault(session: Session): Promise<Vault> {
  const folders = await loadFolders(session);
  const orgIds = [...new Set(folders.map((f) => f.state.org.id))];
  const [perFolder, perOrg] = await Promise.all([
    Promise.all(
      folders.map(async (folder) =>
        (await loadItems(session, folder.project).catch(() => [])).map((item) => ({ ...folder, item, host: hostOf(itemUrl(item.meta)), insecure: /^\s*http:\/\//i.test(itemUrl(item.meta)) })),
      ),
    ),
    Promise.all(orgIds.map((id) => api.favorites(session.token, id).catch(() => [] as string[]))),
  ]);
  return { folders, entries: perFolder.flat().sort(byName), favorites: new Set(perOrg.flat()) };
}

export async function loadEntries(session: Session): Promise<Entry[]> {
  return (await loadVault(session)).entries;
}

export async function revealCredentials(session: Session, entry: Entry): Promise<Credentials> {
  const secret = await revealSecret(session, entry.project, entry.item.id, { action: 'copy', field: 'password' });
  const totp = secret.fields.totp ? parseTotp(secret.fields.totp) : null;
  return {
    username: entry.item.meta.fields.username ?? secret.fields.username ?? '',
    password: secret.fields.password ?? '',
    code: totp ? await totpCode(totp) : '',
  };
}
