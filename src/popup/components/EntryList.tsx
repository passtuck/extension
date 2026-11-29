import type { Entry } from '../../vault/entries';
import { EntryItem } from './EntryItem';

interface Props {
  title: string;
  hint?: string | null;
  entries: Entry[];
  empty?: string;
  busy: boolean;
  canFill: (entry: Entry) => boolean;
  onOpen: (entry: Entry) => void;
  onFill: (entry: Entry) => void;
  onCopy: (entry: Entry) => void;
}

export function EntryList({ title, hint, entries, empty, busy, canFill, onOpen, onFill, onCopy }: Props) {
  if (!entries.length && !empty) return null;
  return (
    <section className="entry-list">
      <h3 className="entry-list__title">
        {title}
        {hint && <span className="entry-list__hint">{hint}</span>}
      </h3>
      {entries.length ? (
        <ul className="entry-list__items">
          {entries.map((entry) => (
            <EntryItem
              key={entry.item.id}
              entry={entry}
              canFill={canFill(entry)}
              disabled={busy}
              onOpen={() => onOpen(entry)}
              onFill={() => onFill(entry)}
              onCopy={() => onCopy(entry)}
            />
          ))}
        </ul>
      ) : (
        <p className="entry-list__empty">{empty}</p>
      )}
    </section>
  );
}
