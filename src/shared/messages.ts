import type { LinkRequest, LinkResponse } from '../../../app/src/extensionLink';
import type { PasskeyChoice, PasskeyRequest } from './passkeys';
import type { QrRegion } from './qr';

export interface Credentials {
  username: string;
  password: string;
  code: string;
  insecure?: boolean;
}

export interface InlineItem {
  id: string;
  name: string;
  subtitle: string;
}

export type BackgroundRequest =
  | { type: 'list' }
  | { type: 'fill'; id: string }
  | { type: 'open-popup' }
  | { type: 'link-start'; server: string }
  | { type: 'link-complete'; response: LinkResponse }
  | { type: 'capture'; docId: string; username: string; password: string }
  | { type: 'capture-confirm'; docId: string }
  | { type: 'identifier'; username: string }
  | { type: 'save-offer'; docId: string; loginVisible: boolean }
  | { type: 'save-decide'; id: string; save: boolean; folderId?: string }
  | { type: 'passkey-available' }
  | { type: 'passkey-offer'; request: PasskeyRequest }
  | { type: 'passkey-confirm'; request: PasskeyRequest; choice: PasskeyChoice }
  | ({ type: 'qr-region' } & QrRegion);

export interface SaveOffer {
  id: string;
  kind: 'new' | 'update';
  host: string;
  username: string;
  locale: string | null;
  folders: { id: string; name: string; org: string }[];
  folderId: string | null;
}

export interface LockedOffer {
  locked: true;
  id: string;
  host: string;
  username: string;
}

export type OfferReply = SaveOffer | LockedOffer | null;

export type SaveResult = { ok: true; pending: boolean } | { ok: false };

export type ListReply = { locked: true } | { locked: false; locale: string | null; items: InlineItem[] };

export type FillReply = ({ ok: true; host: string } & Credentials) | { ok: false };

export type TabRequest = ({ type: 'fill-credentials'; host: string } & Credentials) | { type: 'link-request'; request: LinkRequest } | { type: 'offer-ready' } | { type: 'qr-select'; locale: string | null };

export interface FillResult {
  ok: boolean;
  filled: number;
}
