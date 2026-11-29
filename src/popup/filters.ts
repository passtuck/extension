import type { ItemType } from '../../../app/src/core/index.js';
import { hostMatches } from '../shared/match';
import { canFill, entryName, entrySubtitle, type Entry } from '../vault/entries';

export interface Filters {
  query: string;
  type: ItemType | 'all';
  folder: string;
}

export const ALL_FOLDERS = 'all';

export const initialFilters: Filters = { query: '', type: 'all', folder: ALL_FOLDERS };

export const isDefault = (f: Filters) => !f.query.trim() && f.type === 'all' && f.folder === ALL_FOLDERS;

export function applyFilters(entries: Entry[], f: Filters): Entry[] {
  const q = f.query.trim().toLowerCase();
  return entries.filter(
    (e) =>
      (f.type === 'all' || e.item.meta.type === f.type) &&
      (f.folder === ALL_FOLDERS || e.project.id === f.folder) &&
      (!q || [entryName(e), entrySubtitle(e), e.host ?? '', e.project.name, ...(e.item.meta.tags ?? [])].some((v) => v.toLowerCase().includes(q))),
  );
}

export const suggestedFor = (entries: Entry[], host: string | null) => entries.filter((e) => canFill(e) && hostMatches(e.host, host));

export function typeCounts(entries: Entry[]): [ItemType, number][] {
  const counts = new Map<ItemType, number>();
  for (const e of entries) counts.set(e.item.meta.type, (counts.get(e.item.meta.type) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

export function folders(entries: Entry[]) {
  const seen = new Map<string, { id: string; name: string; org: string }>();
  for (const e of entries) seen.set(e.project.id, { id: e.project.id, name: e.project.name, org: e.orgName });
  return [...seen.values()].sort((a, b) => a.org.localeCompare(b.org) || a.name.localeCompare(b.name));
}
