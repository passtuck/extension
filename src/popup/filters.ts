import type { ItemType } from '../../../app/src/core/index.js';
import { hostMatches } from '../shared/match';
import { byName, canFill, entryName, entrySubtitle, type Entry } from '../vault/entries';

export type SortMode = 'recent' | 'name' | 'newest' | 'oldest';
export type GroupKey = 'today' | 'yesterday' | 'week' | 'month' | 'earlier';

export interface Filters {
  query: string;
  type: ItemType | 'all';
  folder: string;
  sort: SortMode;
}

export const ALL_FOLDERS = 'all';

export const initialFilters: Filters = { query: '', type: 'all', folder: ALL_FOLDERS, sort: 'recent' };

export const isDefault = (f: Filters) => !f.query.trim() && f.type === 'all' && f.folder === ALL_FOLDERS;

const time = (iso: string) => Date.parse(iso) || 0;

const SORTERS: Record<SortMode, (a: Entry, b: Entry) => number> = {
  recent: (a, b) => time(b.item.updatedAt) - time(a.item.updatedAt) || byName(a, b),
  name: byName,
  newest: (a, b) => time(b.item.createdAt) - time(a.item.createdAt) || byName(a, b),
  oldest: (a, b) => time(a.item.createdAt) - time(b.item.createdAt) || byName(a, b),
};

export function matchesQuery(e: Entry, query: string): boolean {
  const q = query.trim().toLowerCase();
  return !q || [entryName(e), entrySubtitle(e), e.host ?? '', e.project.name, ...(e.item.meta.tags ?? [])].some((v) => v.toLowerCase().includes(q));
}

export function applyFilters(entries: Entry[], f: Filters): Entry[] {
  return entries
    .filter((e) => (f.type === 'all' || e.item.meta.type === f.type) && (f.folder === ALL_FOLDERS || e.project.id === f.folder) && matchesQuery(e, f.query))
    .sort(SORTERS[f.sort]);
}

export const suggestedFor = (entries: Entry[], host: string | null) => entries.filter((e) => canFill(e) && hostMatches(e.host, host)).sort(byName);

export function typeCounts(entries: Entry[]): [ItemType, number][] {
  const counts = new Map<ItemType, number>();
  for (const e of entries) counts.set(e.item.meta.type, (counts.get(e.item.meta.type) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

export function groupOf(iso: string, now = new Date()): GroupKey {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const t = time(iso);
  const day = 86_400_000;
  if (t >= startOfToday) return 'today';
  if (t >= startOfToday - day) return 'yesterday';
  if (t >= startOfToday - 7 * day) return 'week';
  if (t >= startOfToday - 30 * day) return 'month';
  return 'earlier';
}

export function groupEntries(list: Entry[], sort: SortMode, now = new Date()): { key: GroupKey | 'all'; entries: Entry[] }[] {
  if (sort !== 'recent') return list.length ? [{ key: 'all', entries: list }] : [];
  const groups: { key: GroupKey; entries: Entry[] }[] = [];
  for (const e of list) {
    const key = groupOf(e.item.updatedAt, now);
    const last = groups.at(-1);
    if (last?.key === key) last.entries.push(e);
    else groups.push({ key, entries: [e] });
  }
  return groups;
}
