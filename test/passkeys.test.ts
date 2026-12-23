import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/shared/browser', () => ({ ext: { storage: { local: { get: async () => ({}), set: async () => {} }, session: { get: async () => ({}) } } } }));

const { siteFor } = await import('../src/background/passkeys');
const { isPasskeyRequest, relyingParty } = await import('../src/shared/passkeys');
const { attachTargets, needsApproval, passkeysFor } = await import('../src/vault/passkeys');

const get = { kind: 'get' as const, rpId: null, challenge: 'abcd', allow: [] };

describe('relying party', () => {
  it('accepts the host and its parents only', () => {
    expect(relyingParty('https://login.example.com', null)).toBe('login.example.com');
    expect(relyingParty('https://login.example.com', 'example.com')).toBe('example.com');
    expect(relyingParty('https://www.example.com', 'www.example.com')).toBe('www.example.com');
    for (const bad of ['com', 'ample.com', 'evil.com', 'a.login.example.com', '', 'EXAMPLE.com', 'example.com.', '.example.com', 'https://example.com']) {
      expect(relyingParty('https://login.example.com', bad), bad).toBeNull();
    }
    expect(relyingParty('https://shop.co.uk', 'co.uk')).toBeNull();
    expect(relyingParty('https://notexample.com', 'example.com')).toBeNull();
  });

  it('needs a secure named origin', () => {
    expect(relyingParty('http://localhost:3000', null)).toBe('localhost');
    for (const bad of ['http://example.com', 'https://127.0.0.1', 'https://[::1]', 'null', 'file://', 'https://example.com/path']) expect(relyingParty(bad, null), bad).toBeNull();
  });

  it('takes the origin from the browser, not from the page', () => {
    expect(siteFor({ url: 'https://a.example.com/x', origin: 'https://a.example.com' }, get)).toEqual({ rpId: 'a.example.com', origin: 'https://a.example.com' });
    expect(siteFor({ url: 'https://a.example.com/x', origin: 'null' }, get)).toBeNull();
    expect(siteFor({ url: 'https://evil.com/', origin: 'https://evil.com' }, { ...get, rpId: 'example.com' })).toBeNull();
    expect(siteFor({ url: 'https://app.passtuck.com/' }, get)).toBeNull();
    expect(siteFor({ url: 'http://localhost:1/' }, get, 'http://localhost:1')).toBeNull();
  });
});

describe('requests', () => {
  it('rejects malformed input', () => {
    expect(isPasskeyRequest(get)).toBe(true);
    const create = { kind: 'create', rpId: null, challenge: 'aa', userHandle: 'aa', userName: '', displayName: '', exclude: [] };
    expect(isPasskeyRequest(create)).toBe(true);
    for (const bad of [null, 'x', {}, { ...get, challenge: '' }, { ...get, allow: 'x' }, { ...get, allow: Array(101).fill('a') }, { ...get, kind: 'other' }, { ...create, userName: 5 }, { ...create, userHandle: 'a'.repeat(89) }])
      expect(isPasskeyRequest(bad)).toBe(false);
  });
});

const entry = (over: object = {}, org: object = {}) =>
  ({
    host: 'example.com',
    project: { perms: ['view', 'edit'] },
    state: { org: { requireApproval: false, role: 'member', perms: [], ...org } },
    item: { id: '1', meta: { type: 'login', name: 'x', fields: {}, passkeys: [{ id: 'k1', rpId: 'example.com' }, { id: 'k2', rpId: 'other.com' }] } },
    ...over,
  }) as never;

describe('vault passkeys', () => {
  it('offers only passkeys of the same relying party', () => {
    expect(passkeysFor([entry()], 'example.com').map((p) => p.passkey.id)).toEqual(['k1']);
    expect(passkeysFor([entry()], 'login.example.com')).toEqual([]);
    expect(passkeysFor([entry()], 'example.com', ['k2'])).toEqual([]);
  });

  it('never stores into folders that wait for approval or are read-only', () => {
    expect(needsApproval(entry({}, { requireApproval: true }))).toBe(true);
    expect(needsApproval(entry({}, { requireApproval: true, role: 'owner' }))).toBe(false);
    expect(attachTargets([entry()], 'example.com')).toHaveLength(1);
    expect(attachTargets([entry({}, { requireApproval: true })], 'example.com')).toEqual([]);
    expect(attachTargets([entry({ project: { perms: ['view'] } })], 'example.com')).toEqual([]);
    expect(attachTargets([entry()], 'evil.com')).toEqual([]);
  });
});
