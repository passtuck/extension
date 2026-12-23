import type { Session } from '../../../app/src/session';
import { ext } from '../shared/browser';
import { isPasskeyRequest, relyingParty, type PasskeyChoice, type PasskeyOffer, type PasskeyRequest, type PasskeyResult } from '../shared/passkeys';
import { can, entryName } from '../vault/entries';
import { attachTargets, needsApproval, passkeysFor, registerPasskey, sameUser, usePasskey } from '../vault/passkeys';
import { writableFolders } from '../vault/save';
import { DEFAULT_SERVER, loadPrefs, type VaultSession } from '../vault/session';
import { cachedEntries, clearEntries } from './entries-cache';

type Sender = chrome.runtime.MessageSender & { origin?: string };

const NATIVE: PasskeyOffer = { state: 'native' };

export function siteFor(sender: Sender, request: PasskeyRequest, server?: string): { rpId: string; origin: string } | null {
  let origin: string;
  try {
    origin = new URL(sender.url!).origin;
  } catch {
    return null;
  }
  if ((sender.origin !== undefined && sender.origin !== origin) || origin === DEFAULT_SERVER || origin === server) return null;
  const rpId = relyingParty(origin, request.rpId);
  return rpId ? { rpId, origin } : null;
}

export const passkeysOn = async () => (await loadPrefs()).passkeys !== false;

export async function offerPasskey(session: VaultSession | null, request: unknown, sender: Sender): Promise<PasskeyOffer> {
  if (!isPasskeyRequest(request) || !(await passkeysOn())) return NATIVE;
  const site = siteFor(sender, request, session?.server);
  if (!site) return NATIVE;
  const host = site.rpId;
  if (!session) return { state: 'locked', host };
  const { locale } = session;
  const entries = await cachedEntries(session);

  if (request.kind === 'get') {
    const items = passkeysFor(entries, site.rpId, request.allow).map(({ entry, passkey }) => ({
      id: entry.item.id,
      passkeyId: passkey.id,
      name: entryName(entry),
      userName: passkey.userName || passkey.displayName,
    }));
    return items.length ? { state: 'get', host, locale, items } : NATIVE;
  }

  if (request.exclude.length && passkeysFor(entries, site.rpId, request.exclude).length) return { state: 'exists', host, locale };
  const targets = attachTargets(entries, site.rpId);
  const folders = (await writableFolders(session)).filter((f) => !needsApproval(f));
  if (!targets.length && !folders.length) return NATIVE;
  const { saveFolder } = await loadPrefs();
  return {
    state: 'create',
    host,
    locale,
    userName: request.userName || request.displayName,
    targets: targets.map((e) => ({ id: e.item.id, name: entryName(e), userName: e.item.meta.fields.username ?? '' })),
    targetId: targets.find((e) => sameUser(e, request.userName))?.item.id ?? (folders.length ? null : targets[0]!.item.id),
    folders: folders.map((f) => ({ id: f.project.id, name: f.project.name, org: f.state.org.name })),
    folderId: folders.find((f) => f.project.id === saveFolder)?.project.id ?? folders[0]?.project.id ?? null,
  };
}

export async function confirmPasskey(session: VaultSession, request: unknown, choice: PasskeyChoice, sender: Sender): Promise<PasskeyResult> {
  if (!isPasskeyRequest(request) || !(await passkeysOn())) return { ok: false };
  const site = siteFor(sender, request, session.server);
  if (!site) return { ok: false };

  if (request.kind === 'get' && choice.kind === 'get') {
    const found = passkeysFor(await cachedEntries(session), site.rpId, request.allow).find((p) => p.entry.item.id === choice.id && p.passkey.id === choice.passkeyId);
    if (!found) return { ok: false };
    return { ok: true, kind: 'get', assertion: await usePasskey(session, request, site, found.entry, found.passkey.id) };
  }

  if (request.kind === 'create' && choice.kind === 'create') {
    clearEntries();
    try {
      const target = await pickTarget(session, site.rpId, choice);
      if (!target) return { ok: false };
      return { ok: true, kind: 'create', registration: await registerPasskey(session, request, site, target) };
    } finally {
      clearEntries();
    }
  }
  return { ok: false };
}

async function pickTarget(session: Session, rpId: string, choice: Extract<PasskeyChoice, { kind: 'create' }>) {
  if (choice.targetId) {
    const entry = attachTargets(await cachedEntries(session), rpId).find((e) => e.item.id === choice.targetId);
    return entry && { entry };
  }
  const folder = (await writableFolders(session)).find((f) => f.project.id === choice.folderId && can(f, 'create') && !needsApproval(f));
  if (!folder) return undefined;
  await ext.storage.local.set({ prefs: { ...(await loadPrefs()), saveFolder: folder.project.id } });
  return { folder };
}
