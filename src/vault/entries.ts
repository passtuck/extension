import { itemUrl, parseTotp, totpCode } from '../../../app/src/core/index.js';
import { api } from '../../../app/src/api';
import type { Session } from '../../../app/src/session';
import { loadItems, loadOrg, revealSecret, type DecryptedItem, type ProjectNode } from '../../../app/src/workspace';
import { hostOf } from '../shared/match';
import type { Credentials } from '../shared/messages';

export interface Entry {
  item: DecryptedItem;
  project: ProjectNode;
  orgName: string;
  host: string | null;
}

export const entryName = (e: Entry) => e.item.meta.name;

export function entrySubtitle(e: Entry): string {
  const { fields, card } = e.item.meta;
  return fields.username || (card ? `${card.brand.charAt(0).toUpperCase()}${card.brand.slice(1)} •••• ${card.last4}` : '') || e.host || e.project.name;
}

export const hasPassword = (e: Entry) => !!e.item.meta.secretKeys?.includes('password');

export const canFill = (e: Entry) => !!e.host && (hasPassword(e) || !!e.item.meta.fields.username);

export async function loadEntries(session: Session): Promise<Entry[]> {
  const orgs = (await api.orgs(session.token)).filter((o) => o.status === 'active' && o.orgKey);
  const perOrg = await Promise.all(
    orgs.map(async (org) => {
      const state = await loadOrg(session, org);
      const readable = state.projects.filter((p) => p.key && p.perms.includes('view'));
      const perProject = await Promise.all(
        readable.map(async (project) => {
          const items = await loadItems(session, project).catch(() => []);
          return items.map((item) => ({ item, project, orgName: org.name, host: hostOf(itemUrl(item.meta)) }));
        }),
      );
      return perProject.flat();
    }),
  );
  return perOrg
    .flat()
    .sort((a, b) => entryName(a).localeCompare(entryName(b), undefined, { sensitivity: 'base', numeric: true }));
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
