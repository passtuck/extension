import { fromB64, generateKeyPair, importPrivateKey, toB64, unseal } from '../../../app/src/core/index.js';
import { linkAad, linkHash, type LinkPayload, type LinkRequest, type LinkResponse } from '../../../app/src/extensionLink';
import { ext } from '../shared/browser';
import type { TabRequest } from '../shared/messages';
import { saveLinkedSession, serverOrigin } from '../vault/session';
import { clearEntries } from './entries-cache';

const LINK_TTL_MS = 10 * 60 * 1000;

interface PendingLink {
  server: string;
  state: string;
  publicKey: string;
  privateKey: string;
  tabId: number | null;
  createdTab: boolean;
  at: number;
}

async function readPending(): Promise<PendingLink | null> {
  const { link } = (await ext.storage.session.get('link')) as { link?: PendingLink };
  return link && Date.now() - link.at < LINK_TTL_MS ? link : null;
}

const randomState = () => toB64(crypto.getRandomValues(new Uint8Array(24))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function askExistingTab(server: string, request: LinkRequest): Promise<number | null> {
  const tabs = await ext.tabs.query({ url: `${server}/*` });
  for (const tab of tabs) {
    if (tab.id === undefined) continue;
    const message: TabRequest = { type: 'link-request', request };
    const delivered = await ext.tabs.sendMessage(tab.id, message, { frameId: 0 }).then(
      () => true,
      () => false,
    );
    if (!delivered) continue;
    await ext.tabs.update(tab.id, { active: true });
    if (tab.windowId !== undefined) await ext.windows.update(tab.windowId, { focused: true });
    return tab.id;
  }
  return null;
}

export async function startLink(serverInput: string): Promise<void> {
  const server = serverOrigin(serverInput);
  const pair = await generateKeyPair();
  const request: LinkRequest = { type: 'passtuck:link-request', state: randomState(), publicKey: pair.publicKey };
  const pending: PendingLink = {
    server,
    state: request.state,
    publicKey: pair.publicKey,
    privateKey: toB64(pair.privateKeyPkcs8),
    tabId: null,
    createdTab: false,
    at: Date.now(),
  };
  pair.privateKeyPkcs8.fill(0);
  await ext.storage.session.set({ link: pending });
  const existing = await askExistingTab(server, request);
  if (existing !== null) {
    await ext.storage.session.set({ link: { ...pending, tabId: existing } });
    return;
  }
  const tab = await ext.tabs.create({ url: `${server}/${linkHash(request)}` });
  await ext.storage.session.set({ link: { ...pending, tabId: tab.id ?? null, createdTab: true } });
}

export async function completeLink(response: LinkResponse, senderUrl: string, senderTabId: number | undefined): Promise<boolean> {
  const pending = await readPending();
  if (!pending || pending.state !== response.state || new URL(senderUrl).origin !== pending.server) return false;
  await ext.storage.session.remove('link');
  if ('cancelled' in response) return false;
  const privateKey = await importPrivateKey(fromB64(pending.privateKey));
  const plain = await unseal(privateKey, response.sealed, linkAad(pending.state));
  const payload = JSON.parse(new TextDecoder().decode(plain)) as LinkPayload;
  plain.fill(0);
  await saveLinkedSession(pending.server, payload);
  clearEntries();
  if (pending.createdTab && senderTabId !== undefined && senderTabId === pending.tabId) {
    setTimeout(() => ext.tabs.remove(senderTabId).catch(() => {}), 1500);
  }
  return true;
}
