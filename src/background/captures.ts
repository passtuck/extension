import type { Session } from '../../../app/src/session';
import { ext } from '../shared/browser';
import { hostMatches, hostOf } from '../shared/match';
import type { SaveOffer, SaveResult } from '../shared/messages';
import { canFill, type Entry } from '../vault/entries';
import { currentPassword, saveNewLogin, updatePassword, writableFolders } from '../vault/save';
import { loadPrefs } from '../vault/session';
import { cachedEntries, clearEntries } from './entries-cache';

const CAPTURE_TTL_MS = 2 * 60 * 1000;

interface Capture {
  id: string;
  tabId: number;
  origin: string;
  host: string;
  username: string;
  password: string;
  at: number;
}

type Captures = Record<string, Capture>;

async function readAll(): Promise<Captures> {
  const { captures } = (await ext.storage.session.get('captures')) as { captures?: Captures };
  const now = Date.now();
  return Object.fromEntries(Object.entries(captures ?? {}).filter(([, c]) => now - c.at < CAPTURE_TTL_MS));
}

async function writeAll(captures: Captures) {
  await ext.storage.session.set({ captures });
}

async function drop(tabId: number) {
  const all = await readAll();
  delete all[tabId];
  await writeAll(all);
}

const sameUser = (e: Entry, username: string) => (e.item.meta.fields.username ?? '').trim().toLowerCase() === username.trim().toLowerCase();

export async function hasCapture(tabId: number): Promise<boolean> {
  return tabId in (await readAll());
}

export async function capture(tabId: number, pageUrl: string, username: string, password: string): Promise<void> {
  const url = new URL(pageUrl);
  const host = hostOf(pageUrl);
  const { server } = await loadPrefs();
  if (!host || !password || url.origin === server) return;
  const all = await readAll();
  all[tabId] = { id: crypto.randomUUID(), tabId, origin: url.origin, host, username: username.trim(), password, at: Date.now() };
  await writeAll(all);
}

function matchFor(entries: Entry[], c: Capture): Entry | undefined {
  return entries.find((e) => canFill(e) && hostMatches(e.host, c.host) && sameUser(e, c.username));
}

export async function offer(session: Session, tabId: number): Promise<SaveOffer | null> {
  const c = (await readAll())[tabId];
  if (!c) return null;
  const existing = matchFor(await cachedEntries(session), c);
  if (existing && (await currentPassword(session, existing)) === c.password) {
    await drop(tabId);
    return null;
  }
  const folders = existing ? [] : await writableFolders(session);
  if (!existing && !folders.length) {
    await drop(tabId);
    return null;
  }
  const { saveFolder } = await loadPrefs();
  return {
    id: c.id,
    kind: existing ? 'update' : 'new',
    host: c.host,
    username: c.username,
    locale: session.locale,
    folders: folders.map((f) => ({ id: f.project.id, name: f.project.name, org: f.state.org.name })),
    folderId: folders.find((f) => f.project.id === saveFolder)?.project.id ?? folders[0]?.project.id ?? null,
  };
}

export async function decide(session: Session, tabId: number, id: string, save: boolean, folderId?: string): Promise<SaveResult> {
  const c = (await readAll())[tabId];
  if (!c || c.id !== id) return { ok: false };
  await drop(tabId);
  if (!save) return { ok: true, pending: false };
  const existing = matchFor(await cachedEntries(session), c);
  let pending: boolean;
  if (existing) {
    pending = await updatePassword(session, existing, c.password);
  } else {
    const folder = (await writableFolders(session)).find((f) => f.project.id === folderId);
    if (!folder) return { ok: false };
    pending = await saveNewLogin(session, folder.project, c);
    await ext.storage.local.set({ prefs: { ...(await loadPrefs()), saveFolder: folder.project.id } });
  }
  clearEntries();
  return { ok: true, pending };
}
