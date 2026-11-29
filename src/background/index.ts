import { ApiError } from '../../../app/src/api';
import { ext } from '../shared/browser';
import { hostMatches, hostOf } from '../shared/match';
import type { BackgroundRequest, FillReply, ListReply } from '../shared/messages';
import { canFill, entryName, entrySubtitle, revealCredentials } from '../vault/entries';
import { lock, restore } from '../vault/session';
import { cachedEntries, clearEntries } from './entries-cache';

async function handle(request: BackgroundRequest, frameHost: string | null): Promise<ListReply | FillReply | null> {
  if (request.type === 'open-popup') {
    await ext.action.openPopup().catch(() => {});
    return null;
  }
  const session = await restore();
  if (!session) {
    clearEntries();
    return request.type === 'list' ? { locked: true } : { ok: false };
  }
  try {
    const matching = (await cachedEntries(session)).filter((e) => canFill(e) && hostMatches(e.host, frameHost));
    if (request.type === 'list') {
      return { locked: false, items: matching.map((e) => ({ id: e.item.id, name: entryName(e), subtitle: entrySubtitle(e) })) };
    }
    const entry = matching.find((e) => e.item.id === request.id);
    if (!entry?.host) return { ok: false };
    return { ok: true, host: entry.host, ...(await revealCredentials(session, entry)) };
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      clearEntries();
      await lock();
    }
    throw err;
  }
}

ext.runtime.onMessage.addListener((request: BackgroundRequest, sender, reply) => {
  if (sender.id !== ext.runtime.id || !sender.tab || !sender.url) return false;
  handle(request, hostOf(sender.url)).then(reply, () => reply(null));
  return true;
});
