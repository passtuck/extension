import type { ItemType } from '../../../../app/src/core/index.js';
import { Select } from '../../../../app/src/components/Select';
import { typeLabel } from '../../../../app/src/i18n';
import { s } from '../../shared/strings';
import type { Entry } from '../../vault/entries';
import { groupEntries, typeCounts, type Filters, type GroupKey, type SortMode } from '../filters';
import { EntryItem } from './EntryItem';

const GROUP_TITLE: Record<GroupKey | 'all', Parameters<typeof s>[0]> = {
  today: 'groupToday',
  yesterday: 'groupYesterday',
  week: 'groupWeek',
  month: 'groupMonth',
  earlier: 'groupEarlier',
  all: 'groupAll',
};

const SORTS: { value: SortMode; key: Parameters<typeof s>[0] }[] = [
  { value: 'recent', key: 'sortRecent' },
  { value: 'name', key: 'sortName' },
  { value: 'newest', key: 'sortNewest' },
  { value: 'oldest', key: 'sortOldest' },
];

interface Props {
  scope: Entry[];
  shown: Entry[];
  suggested: Entry[];
  host: string | null;
  filters: Filters;
  selectedId: string | null;
  favorites: Set<string>;
  busy: boolean;
  canFill: (e: Entry) => boolean;
  onFilters: (f: Filters) => void;
  onSelect: (e: Entry) => void;
  onFill: (e: Entry) => void;
}

export function ItemList({ scope, shown, suggested, host, filters, selectedId, favorites, busy, canFill, onFilters, onSelect, onFill }: Props) {
  const row = (entry: Entry) => (
    <EntryItem
      key={entry.item.id}
      entry={entry}
      selected={entry.item.id === selectedId}
      favorite={favorites.has(entry.item.id)}
      canFill={canFill(entry)}
      disabled={busy}
      onSelect={() => onSelect(entry)}
      onFill={() => onFill(entry)}
    />
  );
  const rest = shown.filter((e) => !suggested.includes(e));
  const groups = groupEntries(rest, filters.sort);

  return (
    <aside className="item-list">
      <div className="item-list__toolbar">
        <Select
          className="item-list__type"
          ariaLabel={s('type')}
          value={filters.type}
          onChange={(type) => onFilters({ ...filters, type: type as ItemType | 'all' })}
          options={[
            { value: 'all', label: `${s('allTypes')} (${scope.length})` },
            ...typeCounts(scope).map(([type, n]) => ({ value: type, label: `${typeLabel(type)} (${n})` })),
          ]}
        />
        <Select
          className="item-list__sort"
          ariaLabel={s('sort')}
          value={filters.sort}
          onChange={(sort) => onFilters({ ...filters, sort })}
          options={SORTS.map((o) => ({ value: o.value, label: s(o.key) }))}
        />
      </div>
      <div className="item-list__scroll">
        {suggested.length > 0 && (
          <section>
            <h3 className="item-list__group">
              {s('forSite')}
              <span className="item-list__host">{host}</span>
            </h3>
            <ul className="item-list__items">{suggested.map(row)}</ul>
          </section>
        )}
        {groups.map((g) => (
          <section key={g.key}>
            <h3 className="item-list__group">{s(GROUP_TITLE[g.key])}</h3>
            <ul className="item-list__items">{g.entries.map(row)}</ul>
          </section>
        ))}
        {!suggested.length && !groups.length && <p className="item-list__empty">{scope.length ? s('noResults') : s('empty')}</p>}
      </div>
    </aside>
  );
}
