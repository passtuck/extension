import { beforeEach, describe, expect, it, vi } from 'vitest';

const store: Record<string, unknown> = {};
const tabMessages: { tabId: number; message: unknown }[] = [];
vi.stubGlobal('chrome', {
  runtime: { getURL: (p: string) => p },
  storage: {
    session: {
      get: async (key: string | null) => (key === null ? { ...store } : { [key]: store[key] }),
      set: async (items: Record<string, unknown>) => Object.assign(store, items),
      remove: async (keys: string | string[]) => [keys].flat().forEach((k) => delete store[k]),
    },
    local: { get: async () => ({}), set: async () => {} },
  },
  action: { setBadgeText: async () => {} },
  tabs: { sendMessage: async (tabId: number, message: unknown) => tabMessages.push({ tabId, message }) },
});

vi.mock('../src/background/entries-cache', () => ({ cachedEntries: async () => [], clearEntries: () => {} }));
vi.mock('../src/vault/save', () => ({
  currentPassword: async () => '',
  updatePassword: async () => false,
  saveNewLogin: async () => false,
  writableFolders: async () => [{ project: { id: 'f1', name: 'Main' }, state: { org: { name: 'Org' } } }],
}));

const { siteOf } = await import('../src/shared/match');
const c = await import('../src/background/captures');
const session = { locale: null } as never;

beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  tabMessages.length = 0;
});

describe('siteOf', () => {
  it('groups subdomains of one site', () => {
    expect(siteOf('accounts.example.com')).toBe('example.com');
    expect(siteOf('login.bank.co.uk')).toBe('bank.co.uk');
    expect(siteOf('localhost')).toBe('localhost');
  });
});

describe('capture lifecycle', () => {
  it('uses the email from the first step of a two-step login', async () => {
    await c.rememberIdentifier(1, 'https://accounts.example.com/signin', 'max@example.com');
    await c.capture(1, 0, 'doc-a', 'https://login.example.com/pwd', '', 'pw');
    await c.confirmCapture(1, 'doc-a');
    expect((await c.offer(session, 1, 'doc-a'))?.username).toBe('max@example.com');
  });

  it('does not use an email remembered on another site', async () => {
    await c.rememberIdentifier(1, 'https://other.com/', 'max@other.com');
    await c.capture(1, 0, 'doc-a', 'https://example.com/', '', 'pw');
    await c.confirmCapture(1, 'doc-a');
    expect((await c.offer(session, 1, 'doc-a'))?.username).toBe('');
  });

  it('waits for a successful sign-in before offering', async () => {
    await c.capture(1, 0, 'doc-a', 'https://example.com/', 'max', 'typo');
    expect(await c.offer(session, 1, 'doc-a')).toBeNull();
    expect(await c.offer(session, 1, 'doc-b')).not.toBeNull();
  });

  it('does not offer when the reloaded page shows the login form again', async () => {
    await c.capture(1, 0, 'doc-a', 'https://example.com/login', 'max', 'typo');
    expect(await c.offer(session, 1, 'doc-b', true)).toBeNull();
    expect(await c.offer(session, 1, 'doc-c', false)).not.toBeNull();
  });

  it('asks the top frame to show the offer once an iframe login succeeds', async () => {
    await c.capture(1, 7, 'frame-doc', 'https://auth.example.com/', 'max', 'pw');
    expect(await c.offer(session, 1, 'top-doc')).toBeNull();
    await c.confirmCapture(1, 'frame-doc');
    expect(tabMessages).toEqual([{ tabId: 1, message: { type: 'offer-ready' } }]);
    expect(await c.offer(session, 1, 'top-doc')).not.toBeNull();
  });

  it('keeps the username when a code step follows', async () => {
    await c.capture(1, 0, 'doc-a', 'https://example.com/', 'max', 'pw');
    await c.capture(1, 0, 'doc-b', 'https://example.com/2fa', '', '123456');
    await c.confirmCapture(1, 'doc-a');
    const offer = await c.offer(session, 1, 'doc-c');
    expect(offer?.username).toBe('max');
  });

  it('offers sign-in when the extension is locked', async () => {
    await c.capture(1, 0, 'doc-a', 'https://example.com/', 'max', 'pw');
    expect(await c.lockedOffer(1, 'doc-b')).toMatchObject({ locked: true, host: 'example.com', username: 'max' });
  });

  it('moves a popup login to the tab that opened it', async () => {
    await c.rememberOpener(2, 1);
    await c.capture(2, 0, 'popup-doc', 'https://example.com/oauth', 'max', 'pw');
    await c.tabClosed(2);
    expect(tabMessages).toEqual([{ tabId: 1, message: { type: 'offer-ready' } }]);
    expect((await c.offer(session, 1, 'any'))?.username).toBe('max');
  });

  it('ignores the Passtuck server itself', async () => {
    await c.capture(1, 0, 'doc-a', 'https://app.passtuck.com/login', 'max', 'pw');
    expect(await c.hasCapture(1)).toBe(false);
  });

  it('keeps the capture when saving fails', async () => {
    await c.capture(1, 0, 'doc-a', 'https://example.com/', 'max', 'pw');
    const offer = (await c.offer(session, 1, 'doc-b'))!;
    expect(await c.decide(session, 1, offer.id, true, 'missing-folder')).toEqual({ ok: false });
    expect(await c.hasCapture(1)).toBe(true);
  });
});
