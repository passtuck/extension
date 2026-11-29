import { api } from '../../../../app/src/api';
import { ItemDetails } from '../../../../app/src/components/ItemDetails';
import type { Session } from '../../../../app/src/session';
import { revealSecret } from '../../../../app/src/workspace';
import { s } from '../../shared/strings';
import type { Entry } from '../../vault/entries';

interface Props {
  session: Session;
  entry: Entry;
  fillHost: string | null;
  busy: boolean;
  onBack: () => void;
  onFill: () => void;
  onCopy: (text: string, label: string) => void;
}

export function ItemScreen({ session, entry, fillHost, busy, onBack, onFill, onCopy }: Props) {
  const { item, project } = entry;
  return (
    <div className="item-screen">
      {fillHost && (
        <div className="item-screen__fill">
          <button className="primary" disabled={busy} onClick={onFill}>
            {s('fillOn', { host: fillHost })}
          </button>
        </div>
      )}
      <ItemDetails
        key={item.id}
        item={item}
        where={`${entry.orgName} / ${project.name}`}
        loadSecret={(purpose) => revealSecret(session, project, item.id, purpose)}
        onEvent={(action, field) => api.itemEvent(session.token, item.id, { action, field }).catch(() => {})}
        onBack={onBack}
        onCopy={onCopy}
      />
    </div>
  );
}
