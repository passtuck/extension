import { api } from '../../../app/src/api';
import type { EditorValue } from '../../../app/src/components/ItemEditor';
import { copySecret } from '../../../app/src/hooks';
import type { Session } from '../../../app/src/session';
import { revealSecret, saveItem, sealLabel } from '../../../app/src/workspace';
import { ext } from '../shared/browser';
import type { FillResult, TabRequest } from '../shared/messages';
import { s } from '../shared/strings';
import { revealCredentials, type Entry, type Folder } from '../vault/entries';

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
  const request: TabRequest = { type: 'fill-credentials', host: entry.host!, insecure: entry.insecure, ...credentials };
  const result = (await ext.tabs.sendMessage(tabId, request, { frameId: 0 }).catch(() => null)) as FillResult | null;
  if (!result) return s('reloadPage');
  if (!result.ok) return s('wrongSite');
  if (!result.filled) return s('noFields');
  return null;
}

export async function editorValueOf(session: Session, entry: Entry): Promise<EditorValue> {
  const secret = await revealSecret(session, entry.project, entry.item.id, { action: 'edit' });
  return { id: entry.item.id, meta: entry.item.meta, secret };
}

export function blankValue(type: EditorValue['meta']['type']): EditorValue {
  return { id: crypto.randomUUID(), meta: { type, name: '', fields: {} }, secret: { fields: {}, notes: '' } };
}

export const saveValue = (session: Session, folder: Folder, value: EditorValue, isNew: boolean, rotated: boolean) =>
  saveItem(session, folder.project, value, { isNew, rotated });

export async function deleteEntry(session: Session, entry: Entry): Promise<boolean> {
  const r = await api.deleteItem(session.token, entry.item.id, await sealLabel(entry.state, entry.item.meta.name));
  return !!r.pending;
}

export const setFavorite = (session: Session, entry: Entry, on: boolean) => api.setFavorite(session.token, entry.item.id, on);
