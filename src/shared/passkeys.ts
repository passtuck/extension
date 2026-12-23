import type { PasskeyAssertion, PasskeyRegistration } from '../../../app/src/core/passkey';
import { hostMatches } from './match';

export interface PasskeyCreateRequest {
  kind: 'create';
  rpId: string | null;
  challenge: string;
  userHandle: string;
  userName: string;
  displayName: string;
  exclude: string[];
}

export interface PasskeyGetRequest {
  kind: 'get';
  rpId: string | null;
  challenge: string;
  allow: string[];
}

export type PasskeyRequest = PasskeyCreateRequest | PasskeyGetRequest;

export interface PasskeyItem {
  id: string;
  passkeyId: string;
  name: string;
  userName: string;
}

export type PasskeyOffer =
  | { state: 'native' }
  | { state: 'locked'; host: string }
  | { state: 'exists'; host: string; locale: string | null }
  | {
      state: 'create';
      host: string;
      locale: string | null;
      userName: string;
      targets: { id: string; name: string; userName: string }[];
      targetId: string | null;
      folders: { id: string; name: string; org: string }[];
      folderId: string | null;
    }
  | { state: 'get'; host: string; locale: string | null; items: PasskeyItem[] };

export type PasskeyChoice = { kind: 'create'; targetId: string | null; folderId: string | null } | { kind: 'get'; id: string; passkeyId: string };

export type PasskeyResult =
  | { ok: true; kind: 'create'; registration: PasskeyRegistration }
  | { ok: true; kind: 'get'; assertion: PasskeyAssertion }
  | { ok: false };

export const PAGE_CHANNEL = 'passtuck:passkey';

export type FromPage =
  | { channel: typeof PAGE_CHANNEL; to: 'extension'; id: string; type: 'request'; conditional: boolean; request: PasskeyRequest }
  | { channel: typeof PAGE_CHANNEL; to: 'extension'; id: string; type: 'cancel' }
  | { channel: typeof PAGE_CHANNEL; to: 'extension'; id: string; type: 'available' };

export type PageAnswer =
  | { type: 'native' }
  | { type: 'dismissed' }
  | { type: 'exists' }
  | { type: 'available'; value: boolean }
  | { type: 'registration'; value: PasskeyRegistration }
  | { type: 'assertion'; value: PasskeyAssertion };

export type ToPage = { channel: typeof PAGE_CHANNEL; to: 'page' } & ({ type: 'ready' } | { type: 'answer'; id: string; answer: PageAnswer });

const MAX_LIST = 100;
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const b64url = (v: unknown, max: number): v is string => text(v, max) && /^[A-Za-z0-9_-]+$/.test(v);
const ids = (v: unknown): v is string[] => Array.isArray(v) && v.length <= MAX_LIST && v.every((x) => b64url(x, 1400));

export function isPasskeyRequest(v: unknown): v is PasskeyRequest {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  if ( !(r.rpId === null || text(r.rpId, 253)) || !b64url(r.challenge, 4096)) return false;
  if (r.kind === 'create') return b64url(r.userHandle, 88) && text(r.userName, 1000) && text(r.displayName, 1000) && ids(r.exclude);
  return r.kind === 'get' && ids(r.allow);
}

const IP = /^(\d+(\.\d+){3}|\[.*\])$/;

export function relyingParty(origin: string, rpId: string | null): string | null {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return null;
  }
  const host = url.hostname;
  if (url.origin !== origin || !host || IP.test(host) || host.endsWith('.')) return null;
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && host === 'localhost')) return null;
  if (rpId === null || rpId === host) return host;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(rpId) && hostMatches(rpId, host) ? rpId : null;
}

export function sameOriginFrame(win: Window): boolean {
  if (win.origin === 'null') return false;
  try {
    for (let w = win; w !== w.top; w = w.parent) if (w.parent.location.origin !== win.location.origin) return false;
    return true;
  } catch {
    return false;
  }
}
