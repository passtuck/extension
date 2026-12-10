import { api } from '../../../../app/src/api';
import { Icon } from '../../../../app/src/components/Icon';
import { ItemDetails } from '../../../../app/src/components/ItemDetails';
import { ItemEditor, type EditorValue } from '../../../../app/src/components/ItemEditor';
import { Select } from '../../../../app/src/components/Select';
import type { Session } from '../../../../app/src/session';
import { revealSecret } from '../../../../app/src/workspace';
import { s } from '../../shared/strings';
import { can, type Entry, type Folder } from '../../vault/entries';

export type Mode = { kind: 'view' } | { kind: 'edit'; value: EditorValue } | { kind: 'new'; value: EditorValue; folderId: string };

interface Props {
  session: Session;
  mode: Mode;
  entry: Entry | null;
  favorite: boolean;
  fillHost: string | null;
  creatable: Folder[];
  knownTags: string[];
  busy: boolean;
  readOnly: boolean;
  onMode: (mode: Mode) => void;
  onFill: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onFavorite: () => void;
  onSave: (value: EditorValue, rotated: boolean) => void;
  onCopy: (text: string, label: string) => void;
  onScanTotp: (draft: EditorValue) => Promise<string | null>;
}

export function DetailPane(p: Props) {
  if (p.mode.kind !== 'view') {
    const mode = p.mode;
    const isNew = mode.kind === 'new';
    return (
      <section className="detail-pane">
        {isNew && p.creatable.length > 1 && (
          <label className="detail-pane__folder">
            {s('folder')}
            <Select
              value={mode.folderId}
              onChange={(folderId) => p.onMode({ ...mode, folderId })}
              options={p.creatable.map((f) => ({ value: f.project.id, label: f.project.name, group: f.state.org.name }))}
            />
          </label>
        )}
        <ItemEditor
          key={mode.value.id}
          initial={mode.value}
          isNew={isNew}
          saving={p.busy}
          knownTags={p.knownTags}
          onScanTotp={p.onScanTotp}
          onSave={p.onSave}
          onCancel={() => p.onMode({ kind: 'view' })}
        />
      </section>
    );
  }

  const entry = p.entry;
  if (!entry) {
    return (
      <section className="detail-pane detail-pane--empty">
        <Icon name="key" size={28} />
        <p>{s('selectItem')}</p>
      </section>
    );
  }

  return (
    <section className="detail-pane">
      <ItemDetails
        headExtra={
          p.fillHost && (
            <button className="primary detail-pane__fill" disabled={p.busy} onClick={p.onFill}>
              <Icon name="wand" size={15} />
              {s('fillOn', { host: p.fillHost })}
            </button>
          )
        }
        key={entry.item.id}
        item={entry.item}
        where={`${entry.state.org.name} / ${entry.project.name}`}
        loadSecret={(purpose) => revealSecret(p.session, entry.project, entry.item.id, purpose)}
        onEvent={(action, field) => api.itemEvent(p.session.token, entry.item.id, { action, field }).catch(() => {})}
        onBack={() => {}}
        onCopy={p.onCopy}
        onEdit={!p.readOnly && can(entry, 'edit') ? p.onEdit : undefined}
        onDelete={!p.readOnly && can(entry, 'delete') ? p.onDelete : undefined}
        favorite={p.favorite}
        onFavorite={p.readOnly ? undefined : p.onFavorite}
        pending={entry.item.pending ?? null}
      />
    </section>
  );
}
