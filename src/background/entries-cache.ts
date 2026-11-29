import type { Session } from '../../../app/src/session';
import { loadEntries, type Entry } from '../vault/entries';

const TTL_MS = 60_000;

let cached: { token: string; at: number; entries: Entry[] } | null = null;

export async function cachedEntries(session: Session): Promise<Entry[]> {
  if (cached?.token === session.token && Date.now() - cached.at < TTL_MS) return cached.entries;
  cached = { token: session.token, at: Date.now(), entries: await loadEntries(session) };
  return cached.entries;
}

export function clearEntries() {
  cached = null;
}
