import { EntryIcon } from '../../../../app/src/components/CardVisual';
import { Icon } from '../../../../app/src/components/Icon';
import { s } from '../../shared/strings';
import { entryName, entrySubtitle, hasPassword, type Entry } from '../../vault/entries';

interface Props {
  entry: Entry;
  canFill: boolean;
  disabled: boolean;
  onOpen: () => void;
  onFill: () => void;
  onCopy: () => void;
}

export function EntryItem({ entry, canFill, disabled, onOpen, onFill, onCopy }: Props) {
  return (
    <li className="entry">
      <button className="entry__main" onClick={onOpen}>
        <EntryIcon meta={entry.item.meta} />
        <span className="entry__info">
          <span className="entry__name">{entryName(entry)}</span>
          <span className="entry__subtitle">{entrySubtitle(entry)}</span>
        </span>
      </button>
      {canFill && (
        <button className="primary entry__fill" disabled={disabled} onClick={onFill}>
          {s('fill')}
        </button>
      )}
      {hasPassword(entry) && (
        <button className="icon-button" disabled={disabled} onClick={onCopy} title={s('copy')} aria-label={s('copy')}>
          <Icon name="copy" size={16} />
        </button>
      )}
    </li>
  );
}
