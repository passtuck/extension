import { ApiError } from '../../../app/src/api';
import { ext } from '../shared/browser';
import { hostMatches, hostOf } from '../shared/match';
import type { BackgroundRequest, FillReply, ListReply } from '../shared/messages';
import { canFill, entryName, entrySubtitle, revealCredentials } from '../vault/entries';
import { lock, restore } from '../vault/session';
import { cachedEntries, clearEntries } from './entries-cache';
import { completeLink, startLink } from './link';

async function fromPage(request: BackgroundRequest, sender: chrome.runtime.MessageSender): Promise<unknown> {
  if (request.type === 'open-popup') return ext.action.openPopup().catch(() => null);
  if (request.type === 'link-complete') return completeLink(request.response, sender.url!, sender.tab?.id);
  if (request.type !== 'list' && request.type !== 'fill') return null;

  const session = await restore();
  if (!session) {
    clearEntries();
    return request.type === 'list' ? ({ locked: true } satisfies ListReply) : ({ ok: false } satisfies FillReply);
  }
  try {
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
