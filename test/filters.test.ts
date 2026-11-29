import { describe, expect, it } from 'vitest';
import { applyFilters, groupEntries, groupOf, initialFilters, suggestedFor, typeCounts } from '../src/popup/filters';
import type { Entry } from '../src/vault/entries';

const NOW = new Date('2026-11-29T15:00:00');

function entry(id: string, type: string, host: string | null, extra: { username?: string; folder?: string; password?: boolean; updated?: string; created?: string } = {}): Entry {
  return {
    item: {
      id,
      meta: { type, name: id, fields: { username: extra.username ?? '' }, secretKeys: extra.password === false ? [] : ['password'] },
      rotateAfter: null,
      createdAt: extra.created ?? '2026-01-01T00:00:00',
      updatedAt: extra.updated ?? '2026-11-29T10:00:00',
    },
    project: { id: extra.folder ?? 'p1', name: extra.folder ?? 'Personal' },
    state: { org: { id: 'o1', name: 'Team' } },
    host,
  } as unknown as Entry;
}

const entries = [
  entry('GitHub', 'login', 'github.com', { username: 'max', updated: '2026-11-29T12:00:00', created: '2026-03-01T00:00:00' }),
  entry('Gist', 'login', 'gist.github.com', { updated: '2026-11-28T09:00:00', created: '2026-05-01T00:00:00' }),
  entry('Visa', 'card', null, { password: false, updated: '2026-11-25T09:00:00', created: '2026-02-01T00:00:00' }),
  entry('Server', 'ssh', null, { folder: 'infra', updated: '2026-10-01T09:00:00' }),
  entry('Wifi note', 'note', 'github.com', { password: false, updated: '2025-01-01T09:00:00' }),
];
const ids = (list: Entry[]) => list.map((e) => e.item.id);

describe('popup filters', () => {
  it('sorts by most recent change by default', () => {
    expect(ids(applyFilters(entries, initialFilters))).toEqual(['GitHub', 'Gist', 'Visa', 'Server', 'Wifi note']);
  });

  it('sorts by name and by creation date', () => {
    expect(ids(applyFilters(entries, { ...initialFilters, sort: 'name' }))).toEqual(['Gist', 'GitHub', 'Server', 'Visa', 'Wifi note']);
    expect(ids(applyFilters(entries, { ...initialFilters, sort: 'newest' })).slice(0, 2)).toEqual(['Gist', 'GitHub']);
  });

  it('filters by type, folder and text', () => {
    expect(ids(applyFilters(entries, { ...initialFilters, type: 'card' }))).toEqual(['Visa']);
    expect(ids(applyFilters(entries, { ...initialFilters, folder: 'infra' }))).toEqual(['Server']);
    expect(ids(applyFilters(entries, { ...initialFilters, query: 'MAX' }))).toEqual(['GitHub']);
  });

  it('groups recent items by date', () => {
    expect(groupOf('2026-11-29T01:00:00', NOW)).toBe('today');
    expect(groupOf('2026-11-28T23:00:00', NOW)).toBe('yesterday');
    expect(groupOf('2026-11-25T09:00:00', NOW)).toBe('week');
    expect(groupOf('2026-11-01T09:00:00', NOW)).toBe('month');
    expect(groupOf('2025-01-01T09:00:00', NOW)).toBe('earlier');
    const groups = groupEntries(applyFilters(entries, initialFilters), 'recent', NOW);
    expect(groups.map((g) => [g.key, ids(g.entries)])).toEqual([
      ['today', ['GitHub']],
      ['yesterday', ['Gist']],
      ['week', ['Visa']],
      ['earlier', ['Server', 'Wifi note']],
    ]);
    expect(groupEntries(entries, 'name', NOW).map((g) => g.key)).toEqual(['all']);
  });

  it('suggests only fillable items for the current site', () => {
    expect(ids(suggestedFor(entries, 'github.com'))).toEqual(['GitHub']);
    expect(ids(suggestedFor(entries, 'gist.github.com'))).toEqual(['Gist', 'GitHub']);
  });

  it('counts types, most common first', () => {
    expect(typeCounts(entries)[0]).toEqual(['login', 2]);
  });
});
