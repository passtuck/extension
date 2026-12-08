import { fromB64, generateKeyPair, importPrivateKey, toB64, unseal } from '../../../app/src/core/index.js';
import { linkAad, type LinkPayload, type LinkRequest, type LinkResponse } from '../../../app/src/extensionLink';
import { ext } from '../shared/browser';
import type { TabRequest } from '../shared/messages';
import { saveLinkedSession, serverOrigin } from '../vault/session';
import { notifyAllPending } from './captures';
import { clearEntries } from './entries-cache';

const LINK_TTL_MS = 10 * 60 * 1000;
const DELIVERY_ATTEMPTS = 30;
const DELIVERY_INTERVAL_MS = 500;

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

const deliver = (tabId: number, request: LinkRequest) =>
  ext.tabs.sendMessage(tabId, { type: 'link-request', request } satisfies TabRequest, { frameId: 0 }).then(
    () => true,
    () => false,
  );

async function deliverWhenReady(tabId: number, request: LinkRequest): Promise<boolean> {
  for (let i = 0; i < DELIVERY_ATTEMPTS; i++) {
    if (await deliver(tabId, request)) return true;
    await new Promise((resolve) => setTimeout(resolve, DELIVERY_INTERVAL_MS));
  }
  return false;
}

async function askExistingTab(server: string, request: LinkRequest): Promise<number | null> {
  const tabs = await ext.tabs.query({ url: `${server}/*` });
  for (const tab of tabs) {
    if (tab.id === undefined) continue;
    if (!(await deliver(tab.id, request))) continue;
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
  const tab = await ext.tabs.create({ url: `${server}/` });
  await ext.storage.session.set({ link: { ...pending, tabId: tab.id ?? null, createdTab: true } });
  if (tab.id !== undefined) await deliverWhenReady(tab.id, request);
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
  notifyAllPending().catch(() => {});
  if (pending.createdTab && senderTabId !== undefined && senderTabId === pending.tabId) {
    setTimeout(() => ext.tabs.remove(senderTabId).catch(() => {}), 1500);
  }
  return true;
}
