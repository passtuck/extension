import { splitFields, type ItemMeta, type ItemSecret } from '../../../app/src/core/index.js';
import { api } from '../../../app/src/api';
import { passwordStrength } from '../../../app/src/components/StrengthMeter';
import type { Session } from '../../../app/src/session';
import { loadOrg, revealSecret, saveItem, type ProjectNode } from '../../../app/src/workspace';
import type { Entry } from './entries';

export interface Folder {
  project: ProjectNode;
  orgName: string;
}

export interface NewLogin {
  origin: string;
  host: string;
  username: string;
  password: string;
}

export async function writableFolders(session: Session): Promise<Folder[]> {
  const orgs = (await api.orgs(session.token)).filter((o) => o.status === 'active' && o.orgKey);
  const perOrg = await Promise.all(
    orgs.map(async (org) => {
      const state = await loadOrg(session, org);
      return state.projects.filter((p) => p.key && p.perms.includes('create')).map((project) => ({ project, orgName: org.name }));
    }),
  );
  return perOrg.flat();
}

function strengthOf(password: string): ItemMeta['strength'] {
  const level = passwordStrength(password);
  return level ? { password: level } : undefined;
}

export async function saveNewLogin(session: Session, project: ProjectNode, login: NewLogin): Promise<boolean> {
  const id = crypto.randomUUID();
  const { meta, secret } = splitFields('login', { url: login.origin, username: login.username, password: login.password });
  const strength = strengthOf(login.password);
  const item = {
    id,
    meta: { type: 'login', name: login.host, fields: meta, secretKeys: Object.keys(secret), hasNotes: false, ...(strength ? { strength } : {}) } satisfies ItemMeta,
    secret: { fields: secret, notes: '' } satisfies ItemSecret,
  };
  return saveItem(session, project, item, { isNew: true, rotated: false });
}

export async function currentPassword(session: Session, entry: Entry): Promise<string> {
  return (await revealSecret(session, entry.project, entry.item.id, { action: 'edit' })).fields.password ?? '';
}

export async function updatePassword(session: Session, entry: Entry, password: string): Promise<boolean> {
  const secret = await revealSecret(session, entry.project, entry.item.id, { action: 'edit' });
  const strength = { ...entry.item.meta.strength };
  const level = passwordStrength(password);
  if (level) strength.password = level;
  else delete strength.password;
  const meta: ItemMeta = { ...entry.item.meta, strength };
  return saveItem(session, entry.project, { id: entry.item.id, meta, secret: { ...secret, fields: { ...secret.fields, password } } }, { isNew: false, rotated: true });
}
