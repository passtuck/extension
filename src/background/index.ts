import { ApiError } from '../../../app/src/api';
import { ext } from '../shared/browser';
import { hostMatches, hostOf } from '../shared/match';
import type { BackgroundRequest, FillReply, ListReply } from '../shared/messages';
import { canFill, entryName, entrySubtitle, revealCredentials } from '../vault/entries';
import { lock, restore } from '../vault/session';
import { cachedEntries, clearEntries } from './entries-cache';
import { capture, decide, hasCapture, offer } from './captures';
import { completeLink, startLink } from './link';

async function fromPage(request: BackgroundRequest, sender: chrome.runtime.MessageSender): Promise<unknown> {
  if (request.type === 'open-popup') return ext.action.openPopup().catch(() => null);
  if (request.type === 'link-complete') return completeLink(request.response, sender.url!, sender.tab?.id);
  if (request.type === 'capture') return capture(sender.tab!.id!, sender.url!, request.username, request.password);
  if (request.type === 'link-start') return null;
  if (request.type === 'save-offer' && (sender.frameId !== 0 || !(await hasCapture(sender.tab!.id!)))) return null;

  const session = await restore();
  if (!session) {
    clearEntries();
    if (request.type === 'list') return { locked: true } satisfies ListReply;
    return request.type === 'fill' ? ({ ok: false } satisfies FillReply) : null;
  }
  try {
    if (request.type === 'save-offer') return offer(session, sender.tab!.id!);
    if (request.type === 'save-decide') return decide(session, sender.tab!.id!, request.id, request.save, request.folderId);
    const frameHost = hostOf(sender.url!);
    const matching = (await cachedEntries(session)).filter((e) => canFill(e) && hostMatches(e.host, frameHost));
    if (request.type === 'list') {
      return {
        locked: false,
        locale: session.locale,
        items: matching.map((e) => ({ id: e.item.id, name: entryName(e), subtitle: entrySubtitle(e) })),
      } satisfies ListReply;
    }
    const entry = matching.find((e) => e.item.id === request.id);
    if (!entry?.host) return { ok: false } satisfies FillReply;
    return { ok: true, host: entry.host, ...(await revealCredentials(session, entry)) } satisfies FillReply;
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
