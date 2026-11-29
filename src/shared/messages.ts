import type { LinkRequest, LinkResponse } from '../../../app/src/extensionLink';

export interface Credentials {
  username: string;
  password: string;
  code: string;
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
  | { type: 'link-complete'; response: LinkResponse };

export type ListReply = { locked: true } | { locked: false; locale: string | null; items: InlineItem[] };

export type FillReply = ({ ok: true; host: string } & Credentials) | { ok: false };

export type TabRequest = ({ type: 'fill-credentials'; host: string } & Credentials) | { type: 'link-request'; request: LinkRequest };

export interface FillResult {
  ok: boolean;
  filled: number;
}
