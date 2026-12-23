import { ApiError } from '../../../app/src/api';
import { ext } from '../shared/browser';
import { disableBuiltinPasswords } from '../shared/builtin-passwords';
import { hostMatches, hostOf } from '../shared/match';
import type { BackgroundRequest, FillReply, ListReply } from '../shared/messages';
import { QR_RESULT_KEY, scanVisibleTab, type QrScan } from '../shared/qr';
import { canFill, entryName, entrySubtitle, revealCredentials } from '../vault/entries';
import { lock, restore } from '../vault/session';
import { cachedEntries, clearEntries } from './entries-cache';
import { capture, confirmCapture, decide, hasCapture, lockedOffer, offer, rememberIdentifier, rememberOpener, tabClosed } from './captures';
import { completeLink, startLink } from './link';
import { confirmPasskey, offerPasskey, passkeysOn } from './passkeys';

async function scanRegion(request: Extract<BackgroundRequest, { type: 'qr-region' }>, sender: chrome.runtime.MessageSender): Promise<QrScan> {
  const result = await scanVisibleTab(sender.tab!.windowId, { rect: request.rect, viewport: request.viewport });
  if (result.kind === 'totp') {
    await ext.storage.session.set({ [QR_RESULT_KEY]: result.value });
    await ext.action.openPopup().catch(() => null);
  }
  return result;
}

async function fromPage(request: BackgroundRequest, sender: chrome.runtime.MessageSender): Promise<unknown> {
  if (request.type === 'qr-region') return sender.frameId === 0 ? scanRegion(request, sender) : null;
  if (request.type === 'open-popup') return ext.action.openPopup().catch(() => null);
  if (request.type === 'link-complete') return completeLink(request.response, sender.url!, sender.tab?.id);
  if (request.type === 'capture') return capture(sender.tab!.id!, sender.frameId ?? 0, request.docId, sender.url!, request.username, request.password);
  if (request.type === 'capture-confirm') return confirmCapture(sender.tab!.id!, request.docId);
  if (request.type === 'identifier') return rememberIdentifier(sender.tab!.id!, sender.url!, request.username);
  if (request.type === 'link-start') return null;
  if (request.type === 'save-offer' && (sender.frameId !== 0 || !(await hasCapture(sender.tab!.id!)))) return null;

  const session = await restore();
  if (!session) {
    clearEntries();
    if (request.type === 'list') return { locked: true } satisfies ListReply;
    if (request.type === 'save-offer') return lockedOffer(sender.tab!.id!, request.docId, request.loginVisible);
    if (request.type === 'passkey-offer') return offerPasskey(null, request.request, sender);
    return request.type === 'fill' ? ({ ok: false } satisfies FillReply) : null;
  }
  try {
    if (request.type === 'passkey-available') return passkeysOn();
    if (request.type === 'passkey-offer') return await offerPasskey(session, request.request, sender);
    if (request.type === 'passkey-confirm') return await confirmPasskey(session, request.request, request.choice, sender);
    if (request.type === 'save-offer') return offer(session, sender.tab!.id!, request.docId, request.loginVisible);
    if (request.type === 'save-decide') return decide(session, sender.tab!.id!, request.id, request.save, request.folderId);
    const frameHost = hostOf(sender.url!);
    const secureFrame = sender.url!.startsWith('https:');
    const matching = (await cachedEntries(session)).filter((e) => canFill(e) && hostMatches(e.host, frameHost) && (secureFrame || e.insecure));
    if (request.type === 'list') {
      return {
        locked: false,
        locale: session.locale,
        items: matching.map((e) => ({ id: e.item.id, name: entryName(e), subtitle: entrySubtitle(e) })),
      } satisfies ListReply;
    }
    const entry = matching.find((e) => e.item.id === request.id);
    if (!entry?.host) return { ok: false } satisfies FillReply;
    return { ok: true, host: entry.host, insecure: entry.insecure, ...(await revealCredentials(session, entry)) } satisfies FillReply;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      clearEntries();
      await lock();
    }
    throw err;
  }
}

async function fromExtension(request: BackgroundRequest): Promise<unknown> {
  if (request.type === 'link-start') return startLink(request.server).then(() => true);
  return null;
}

ext.runtime.onMessage.addListener((request: BackgroundRequest, sender, reply) => {
  if (sender.id !== ext.runtime.id) return false;
  const handled = sender.tab && sender.url ? fromPage(request, sender) : fromExtension(request);
  handled.then(reply, () => reply(null));
  return true;
});

ext.permissions.onAdded.addListener((added) => {
  if (added.permissions?.includes('privacy')) void disableBuiltinPasswords();
});

void disableBuiltinPasswords();

ext.tabs.onCreated.addListener((tab) => {
  if (tab.id !== undefined) rememberOpener(tab.id, tab.openerTabId).catch(() => {});
});

ext.tabs.onRemoved.addListener((tabId) => {
  tabClosed(tabId).catch(() => {});
});
