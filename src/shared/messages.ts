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

export type BackgroundRequest = { type: 'list' } | { type: 'fill'; id: string } | { type: 'open-popup' };

export type ListReply = { locked: true } | { locked: false; items: InlineItem[] };

export type FillReply = ({ ok: true; host: string } & Credentials) | { ok: false };

export type TabRequest = { type: 'fill-credentials'; host: string } & Credentials;

export interface FillResult {
  ok: boolean;
  filled: number;
}
