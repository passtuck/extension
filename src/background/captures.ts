import type { Session } from '../../../app/src/session';
import { ext } from '../shared/browser';
import { hostMatches, hostOf, siteOf } from '../shared/match';
import type { LockedOffer, SaveOffer, SaveResult } from '../shared/messages';
import { can, canFill, type Entry } from '../vault/entries';
import { currentPassword, saveNewLogin, updatePassword, writableFolders } from '../vault/save';
import { DEFAULT_SERVER, loadPrefs } from '../vault/session';
import { cachedEntries, clearEntries } from './entries-cache';

const CAPTURE_TTL_MS = 10 * 60 * 1000;
const IDENT_TTL_MS = 10 * 60 * 1000;
const MAX_COMPARE = 5;
const SHORT_CODE = /^\d{4,8}$/;

interface Plan {
  kind: 'new' | 'update' | 'none';
  entryId?: string;
}

interface Capture {
  id: string;
  tabId: number;
  frameId: number;
  docId: string;
  origin: string;
  host: string;
  username: string;
  password: string;
  at: number;
  confirmed: boolean;
  plan?: Plan;
}

interface Ident {
  site: string;
  username: string;
  at: number;
}

const captureKey = (tabId: number) => `capture:${tabId}`;
const identKey = (tabId: number) => `ident:${tabId}`;
const openerKey = (tabId: number) => `opener:${tabId}`;

async function getKey<T>(key: string): Promise<T | undefined> {
  return ((await ext.storage.session.get(key)) as Record<string, T | undefined>)[key];
}

async function readCapture(tabId: number): Promise<Capture | null> {
  const c = await getKey<Capture>(captureKey(tabId));
  return c && Date.now() - c.at < CAPTURE_TTL_MS ? c : null;
}

async function writeCapture(c: Capture) {
  await ext.storage.session.set({ [captureKey(c.tabId)]: c });
  if (c.confirmed) await badge(c.tabId, true);
}

async function drop(tabId: number) {
  await ext.storage.session.remove(captureKey(tabId));
  await badge(tabId, false);
}

async function badge(tabId: number, on: boolean) {
  await ext.action.setBadgeText({ tabId, text: on ? '1' : '' }).catch(() => {});
}

async function readIdent(tabId: number): Promise<Ident | null> {
  const i = await getKey<Ident>(identKey(tabId));
  return i && Date.now() - i.at < IDENT_TTL_MS ? i : null;
}

export async function rememberIdentifier(tabId: number, pageUrl: string, username: string): Promise<void> {
  const host = hostOf(pageUrl);
  if (!host || !username.trim() || isServer(pageUrl)) return;
  await ext.storage.session.set({ [identKey(tabId)]: { site: siteOf(host), username: username.trim(), at: Date.now() } satisfies Ident });
}

function isServer(pageUrl: string): boolean {
  try {
    return new URL(pageUrl).origin === new URL(DEFAULT_SERVER).origin;
  } catch {
    return true;
  }
}

export async function hasCapture(tabId: number): Promise<boolean> {
  return (await readCapture(tabId)) !== null;
}

export async function capture(tabId: number, frameId: number, docId: string, pageUrl: string, username: string, password: string): Promise<void> {
  const host = hostOf(pageUrl);
  if (!host || !password || isServer(pageUrl)) return;
  const site = siteOf(host);
  let name = username.trim();
  const previous = await readCapture(tabId);
  const samePrevious = previous && siteOf(previous.host) === site ? previous : null;
  if (!name && samePrevious?.username) {
    if (SHORT_CODE.test(password)) return;
    name = samePrevious.username;
  }
  if (!name) {
    const ident = await readIdent(tabId);
    if (ident?.site === site) name = ident.username;
  }
  await writeCapture({
    id: crypto.randomUUID(),
    tabId,
    frameId,
    docId,
    origin: new URL(pageUrl).origin,
    host,
    username: name,
    password,
    at: Date.now(),
    confirmed: false,
  });
}

export async function notifyOffer(tabId: number) {
  await ext.tabs.sendMessage(tabId, { type: 'offer-ready' }, { frameId: 0 }).catch(() => {});
}

export async function confirmCapture(tabId: number, docId: string): Promise<void> {
  const c = await readCapture(tabId);
  if (!c || c.docId !== docId) return;
  await writeCapture({ ...c, confirmed: true, at: Date.now() });
  await notifyOffer(tabId);
}

async function ready(tabId: number, docId: string, loginVisible: boolean): Promise<Capture | null> {
  const c = await readCapture(tabId);
  if (!c) return null;
  if (c.confirmed) return c;
  if (c.frameId !== 0 || c.docId === docId || loginVisible) return null;
  const confirmed = { ...c, confirmed: true, at: Date.now() };
  await writeCapture(confirmed);
  return confirmed;
}

export async function lockedOffer(tabId: number, docId: string, loginVisible = false): Promise<LockedOffer | null> {
  const c = await ready(tabId, docId, loginVisible);
  return c && { locked: true, id: c.id, host: c.host, username: c.username };
}

const sameUser = (e: Entry, username: string) => (e.item.meta.fields.username ?? '').trim().toLowerCase() === username.trim().toLowerCase();

const forSite = (entries: Entry[], c: Capture) => entries.filter((e) => canFill(e) && (hostMatches(e.host, c.host) || hostMatches(c.host, e.host)));

async function planFor(session: Session, c: Capture): Promise<Plan> {
  const entries = forSite(await cachedEntries(session), c);
  const compared = (c.username ? entries.filter((e) => sameUser(e, c.username)) : entries).slice(0, MAX_COMPARE);
  for (const e of compared) {
    if ((await currentPassword(session, e).catch(() => '')) === c.password) return { kind: 'none' };
  }
  const editable = compared.filter((e) => can(e, 'edit'));
  if (c.username && editable[0]) return { kind: 'update', entryId: editable[0].item.id };
  if (!c.username && entries.length === 1 && editable[0]) return { kind: 'update', entryId: editable[0].item.id };
  return { kind: 'new' };
}

export async function offer(session: Session, tabId: number, docId: string, loginVisible = false): Promise<SaveOffer | null> {
  const c = await ready(tabId, docId, loginVisible);
  if (!c) return null;
  const plan = c.plan ?? (await planFor(session, c));
  if (plan.kind === 'none') {
    await drop(tabId);
    return null;
  }
  const existing = plan.entryId ? (await cachedEntries(session)).find((e) => e.item.id === plan.entryId) : undefined;
  const folders = existing ? [] : await writableFolders(session);
  if (!existing && !folders.length) {
    await drop(tabId);
    return null;
  }
  await writeCapture({ ...c, plan: existing ? plan : { kind: 'new' }, at: Date.now() });
  const { saveFolder } = await loadPrefs();
  return {
    id: c.id,
    kind: existing ? 'update' : 'new',
    host: c.host,
    username: existing && !c.username ? (existing.item.meta.fields.username ?? '') : c.username,
    locale: session.locale,
    folders: folders.map((f) => ({ id: f.project.id, name: f.project.name, org: f.state.org.name })),
    folderId: folders.find((f) => f.project.id === saveFolder)?.project.id ?? folders[0]?.project.id ?? null,
  };
}

export async function decide(session: Session, tabId: number, id: string, save: boolean, folderId?: string): Promise<SaveResult> {
  const c = await readCapture(tabId);
  if (!c || c.id !== id) return { ok: false };
  if (!save) {
    await drop(tabId);
    return { ok: true, pending: false };
  }
  const existing = c.plan?.entryId ? (await cachedEntries(session)).find((e) => e.item.id === c.plan!.entryId) : undefined;
  let pending: boolean;
  if (existing) {
    pending = await updatePassword(session, existing, c.password);
  } else {
    const folder = (await writableFolders(session)).find((f) => f.project.id === folderId);
    if (!folder) return { ok: false };
    pending = await saveNewLogin(session, folder.project, c);
    await ext.storage.local.set({ prefs: { ...(await loadPrefs()), saveFolder: folder.project.id } });
  }
  await drop(tabId);
  await ext.storage.session.remove(identKey(tabId));
  clearEntries();
  return { ok: true, pending };
}

export async function notifyAllPending(): Promise<void> {
  const all = (await ext.storage.session.get(null)) as Record<string, unknown>;
  for (const key of Object.keys(all)) {
    if (!key.startsWith('capture:')) continue;
    const c = await readCapture(Number(key.slice('capture:'.length)));
    if (c?.confirmed) await notifyOffer(c.tabId);
  }
}

export async function rememberOpener(tabId: number, openerTabId: number | undefined) {
  if (openerTabId !== undefined) await ext.storage.session.set({ [openerKey(tabId)]: openerTabId });
}

export async function tabClosed(tabId: number): Promise<void> {
  const c = await readCapture(tabId);
  const opener = await getKey<number>(openerKey(tabId));
  await ext.storage.session.remove([captureKey(tabId), identKey(tabId), openerKey(tabId)]);
  if (!c || opener === undefined) return;
  await writeCapture({ ...c, tabId: opener, frameId: 0, confirmed: true, at: Date.now() });
  await notifyOffer(opener);
}
