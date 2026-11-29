import { EntryIcon } from '../../../../app/src/components/CardVisual';
import { Icon } from '../../../../app/src/components/Icon';
import { s } from '../../shared/strings';
import { entryName, entrySubtitle, type Entry } from '../../vault/entries';

interface Props {
  entry: Entry;
  selected: boolean;
  favorite: boolean;
  canFill: boolean;
  disabled: boolean;
  onSelect: () => void;
  onFill: () => void;
}

export function EntryItem({ entry, selected, favorite, canFill, disabled, onSelect, onFill }: Props) {
  return (
    <li className={`entry${selected ? ' entry--selected' : ''}`}>
      <button className="entry__main" onClick={onSelect} aria-current={selected || undefined}>
        <EntryIcon meta={entry.item.meta} />
        <span className="entry__info">
          <span className="entry__name">
            {entryName(entry)}
            {favorite && <Icon name="star" size={12} filled />}
          </span>
          <span className="entry__subtitle">{entrySubtitle(entry)}</span>
        </span>
      </button>
      {canFill && (
        <button className="primary entry__fill" disabled={disabled} onClick={onFill} title={s('fill')} aria-label={s('fill')}>
          <Icon name="wand" size={15} />
        </button>
      )}
    </li>
  );
}
