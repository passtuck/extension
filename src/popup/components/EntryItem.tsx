import { Icon } from '../../../../app/src/components/Icon';
import { SiteIcon } from '../../../../app/src/components/SiteIcon';
import { s } from '../../shared/strings';
import { entryName, entrySubtitle, type Entry } from '../../vault/entries';

interface Props {
  entry: Entry;
  canFill: boolean;
  disabled: boolean;
  onFill: () => void;
  onCopy: () => void;
}

export function EntryItem({ entry, canFill, disabled, onFill, onCopy }: Props) {
  return (
    <li className="entry">
      <SiteIcon name={entryName(entry)} url={entry.host ? `https://${entry.host}` : ''} />
      <span className="entry__info">
        <span className="entry__name">{entryName(entry)}</span>
        <span className="entry__subtitle">{entrySubtitle(entry)}</span>
      </span>
      {canFill && (
        <button className="primary entry__fill" disabled={disabled} onClick={onFill}>
          {s('fill')}
        </button>
      )}
      <button className="icon-button" disabled={disabled} onClick={onCopy} title={s('copy')} aria-label={s('copy')}>
        <Icon name="copy" size={16} />
      </button>
    </li>
  );
}
