import type { Session } from '../../../app/src/session';
import { copySecret } from '../../../app/src/hooks';
import { ext } from '../shared/browser';
import type { FillResult, TabRequest } from '../shared/messages';
import { s } from '../shared/strings';
import { revealCredentials, type Entry } from '../vault/entries';

export async function copyText(text: string, label: string): Promise<string> {
  await copySecret(text);
  return s('copiedLabel', { label });
}

export async function copyPassword(session: Session, entry: Entry): Promise<string> {
  const { password } = await revealCredentials(session, entry);
  return copyText(password, s('passwordLabel'));
}

export async function fillTab(session: Session, entry: Entry, tabId: number): Promise<string | null> {
  const credentials = await revealCredentials(session, entry);
  const request: TabRequest = { type: 'fill-credentials', host: entry.host!, ...credentials };
  const result = (await ext.tabs.sendMessage(tabId, request, { frameId: 0 }).catch(() => null)) as FillResult | null;
  if (!result) return s('reloadPage');
  if (!result.ok) return s('wrongSite');
  if (!result.filled) return s('noFields');
  return null;
}
