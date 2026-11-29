import { describe, expect, it } from 'vitest';
import { applyFilters, initialFilters, suggestedFor, typeCounts } from '../src/popup/filters';
import type { Entry } from '../src/vault/entries';

function entry(id: string, type: string, host: string | null, extra: { username?: string; folder?: string; password?: boolean } = {}): Entry {
  return {
    item: {
      id,
      meta: { type, name: id, fields: { username: extra.username ?? '' }, secretKeys: extra.password === false ? [] : ['password'] },
      rotateAfter: null,
      createdAt: '',
      updatedAt: '',
    },
    project: { id: extra.folder ?? 'p1', name: extra.folder ?? 'Personal' },
    orgName: 'Team',
    host,
  } as unknown as Entry;
}

const entries = [
  entry('GitHub', 'login', 'github.com', { username: 'max' }),
  entry('Gist', 'login', 'gist.github.com'),
  entry('Visa', 'card', null, { password: false }),
  entry('Server', 'ssh', null, { folder: 'infra' }),
  entry('Wifi note', 'note', 'github.com', { password: false }),
];

describe('popup filters', () => {
  it('shows everything by default', () => {
    expect(applyFilters(entries, initialFilters)).toHaveLength(5);
  });

  it('filters by type, folder and text', () => {
    expect(applyFilters(entries, { ...initialFilters, type: 'card' }).map((e) => e.item.id)).toEqual(['Visa']);
    expect(applyFilters(entries, { ...initialFilters, folder: 'infra' }).map((e) => e.item.id)).toEqual(['Server']);
    expect(applyFilters(entries, { ...initialFilters, query: 'MAX' }).map((e) => e.item.id)).toEqual(['GitHub']);
  });

  it('suggests only fillable items for the current site', () => {
    expect(suggestedFor(entries, 'github.com').map((e) => e.item.id)).toEqual(['GitHub']);
    expect(suggestedFor(entries, 'gist.github.com').map((e) => e.item.id)).toEqual(['GitHub', 'Gist']);
  });

  it('counts types, most common first', () => {
    expect(typeCounts(entries)[0]).toEqual(['login', 2]);
  });
});
