import { Icon } from '../../../../app/src/components/Icon';
import { Select } from '../../../../app/src/components/Select';
import { typeLabel } from '../../../../app/src/i18n';
import { s } from '../../shared/strings';
import type { Entry } from '../../vault/entries';
import { ALL_FOLDERS, folders, typeCounts, type Filters } from '../filters';

interface Props {
  entries: Entry[];
  filters: Filters;
  onChange: (next: Filters) => void;
}

export function FilterBar({ entries, filters, onChange }: Props) {
  const types = typeCounts(entries);
  const folderList = folders(entries);
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });

  return (
    <div className="filter-bar">
      <div className="filter-bar__search">
        <Icon name="search" size={16} />
        <input type="search" autoFocus placeholder={s('search')} value={filters.query} onChange={(e) => set({ query: e.target.value })} />
      </div>
      {folderList.length > 1 && (
        <Select
          className="filter-bar__folder"
          ariaLabel={s('allFolders')}
          value={filters.folder}
          onChange={(folder) => set({ folder })}
          options={[
            { value: ALL_FOLDERS, label: s('allFolders') },
            ...folderList.map((f) => ({ value: f.id, label: f.name, group: f.org })),
          ]}
        />
      )}
      {types.length > 1 && (
        <div className="filter-bar__types" role="tablist">
          <button role="tab" aria-selected={filters.type === 'all'} className={`chip${filters.type === 'all' ? ' on' : ''}`} onClick={() => set({ type: 'all' })}>
            {s('allTypes')}
            <span className="filter-bar__count">{entries.length}</span>
          </button>
          {types.map(([type, count]) => (
            <button key={type} role="tab" aria-selected={filters.type === type} className={`chip${filters.type === type ? ' on' : ''}`} onClick={() => set({ type })}>
              {typeLabel(type)}
              <span className="filter-bar__count">{count}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
