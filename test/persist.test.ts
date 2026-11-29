import { beforeEach, describe, expect, it, vi } from 'vitest';

const local = new Map<string, unknown>();
const serverKeys = new Map<string, string>();
vi.stubGlobal('chrome', {
  storage: {
    local: {
      get: async (k: string) => (local.has(k) ? { [k]: local.get(k) } : {}),
      set: async (o: Record<string, unknown>) => Object.entries(o).forEach(([k, v]) => local.set(k, v)),
      remove: async (k: string) => void local.delete(k),
    },
  },
});

const { ApiError } = await import('../../app/src/api');
let failWith: InstanceType<typeof ApiError> | null = null;
vi.mock('../../app/src/api', async (orig) => {
  const real = await orig<typeof import('../../app/src/api')>();
  return {
    ...real,
    setApiBase: () => {},
    api: {
      setSessionKey: async (token: string, key: string) => void serverKeys.set(token, key),
      sessionKey: async (token: string) => {
        if (failWith) throw failWith;
        const key = serverKeys.get(token);
        if (!key) throw new real.ApiError(401, 'unauthorized');
        return { key };
      },
    },
  };
});
const { persistSession, resumeSession } = await import('../src/vault/persist');

const session = { server: 'http://localhost:8080', token: 'tok-1', privateKey: 'PRIVATE-KEY-PKCS8', email: 'max@example.com' };

beforeEach(() => {
  local.clear();
  serverKeys.clear();
  failWith = null;
});

describe('persisted extension session', () => {
  it('stores only ciphertext on disk and keeps the key on the server', async () => {
    await persistSession(session);
    const disk = JSON.stringify([...local.values()]);
    expect(disk).not.toContain('PRIVATE-KEY-PKCS8');
    expect(disk).not.toContain(serverKeys.get('tok-1'));
    expect(await resumeSession(60_000)).toEqual(session);
  });

  it('forgets the copy when the session was revoked', async () => {
    await persistSession(session);
    serverKeys.clear();
    expect(await resumeSession(60_000)).toBeNull();
    expect(local.size).toBe(0);
  });

  it('forgets the copy after the idle limit', async () => {
    await persistSession(session);
    expect(await resumeSession(-1)).toBeNull();
    expect(local.size).toBe(0);
  });

  it('keeps the copy when the server is unreachable', async () => {
    await persistSession(session);
    failWith = new ApiError(0, 'network_error');
    expect(await resumeSession(60_000)).toBeNull();
    expect(local.size).toBe(1);
  });
});
