import { createPasskey, MAX_PASSKEYS, newPasskeyTag, signPasskey, type ItemMeta, type ItemSecret, type PasskeyAssertion, type PasskeyInfo, type PasskeyRegistration } from '../../../app/src/core/index.js';
import { api } from '../../../app/src/api';
import type { Session } from '../../../app/src/session';
import { revealSecret, saveItem } from '../../../app/src/workspace';
import { hostMatches, hostOf } from '../shared/match';
import type { PasskeyCreateRequest, PasskeyGetRequest } from '../shared/passkeys';
import { can, type Entry, type Folder } from './entries';

export const needsApproval = ({ state: { org } }: Folder) => org.requireApproval && org.role !== 'owner' && !org.perms.includes('changes.approve');

export function passkeysFor(entries: Entry[], rpId: string, allow: string[] = []): { entry: Entry; passkey: PasskeyInfo }[] {
  return entries.flatMap((entry) =>
    (entry.item.meta.passkeys ?? []).filter((p) => p.rpId === rpId && (!allow.length || allow.includes(p.id))).map((passkey) => ({ entry, passkey })),
  );
}

export function attachTargets(entries: Entry[], rpId: string): Entry[] {
  return entries.filter(
    (e) =>
      can(e, 'edit') &&
      !needsApproval(e) &&
      !e.item.pending &&
      e.item.meta.type !== 'card' &&
      (e.item.meta.passkeys?.length ?? 0) < MAX_PASSKEYS &&
      (hostMatches(hostOf(rpId), e.host) || hostMatches(e.host, hostOf(rpId))),
  );
}

export const sameUser = (e: Entry, userName: string) => !!userName.trim() && (e.item.meta.fields.username ?? '').trim().toLowerCase() === userName.trim().toLowerCase();

async function save(session: Session, folder: Folder, item: Parameters<typeof saveItem>[2], isNew: boolean) {
  if (needsApproval(folder)) throw new Error('approval_required');
  if (!(await saveItem(session, folder.project, item, { isNew, rotated: false }))) return;
  const { changes } = await api.changes(session.token, folder.state.org.id);
  const mine = changes.find((c) => c.itemId === item.id && c.mine && c.status === 'pending');
  if (mine) await api.cancelChange(session.token, mine.id);
  throw new Error('approval_required');
}

export async function registerPasskey(
  session: Session,
  request: PasskeyCreateRequest,
  site: { rpId: string; origin: string },
  target: { entry: Entry } | { folder: Folder },
): Promise<PasskeyRegistration> {
  const { info, secret, registration } = await createPasskey({ ...request, ...site });
  if ('entry' in target) {
    const { entry } = target;
    const { id, meta } = entry.item;
    const current: ItemSecret = await revealSecret(session, entry.project, id, { action: 'edit' });
    await save(
      session,
      entry,
      {
        id,
        meta: { ...meta, passkeys: [...(meta.passkeys ?? []), info], passkeyTag: newPasskeyTag() },
        secret: { ...current, passkeys: [...(current.passkeys ?? []), secret] },
        passkeyBase: meta.passkeyTag,
      },
      false,
    );
    return registration;
  }
  const meta: ItemMeta = {
    type: 'login',
    name: site.rpId.replace(/^www\./, ''),
    fields: { url: site.origin, ...(info.userName ? { username: info.userName } : {}) },
    secretKeys: [],
    hasNotes: false,
    passkeys: [info],
    passkeyTag: newPasskeyTag(),
  };
  await save(session, target.folder, { id: crypto.randomUUID(), meta, secret: { fields: {}, notes: '', passkeys: [secret] } }, true);
  return registration;
}

export async function usePasskey(session: Session, request: PasskeyGetRequest, site: { rpId: string; origin: string }, entry: Entry, passkeyId: string): Promise<PasskeyAssertion> {
  const { passkeys } = await revealSecret(session, entry.project, entry.item.id, { action: 'passkey' });
  const secret = passkeys?.find((p) => p.id === passkeyId);
  if (!secret) throw new Error('passkey_missing');
  return signPasskey(secret, { ...site, challenge: request.challenge });
}

