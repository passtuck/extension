import type { ItemType } from '../../../../app/src/core/index.js';
import { Icon } from '../../../../app/src/components/Icon';
import { Select } from '../../../../app/src/components/Select';
import { s } from '../../shared/strings';
import type { Folder } from '../../vault/entries';
import { ALL_FOLDERS } from '../filters';
import { CreateMenu } from './CreateMenu';
import { MainMenu } from './MainMenu';

interface Props {
  email: string;
  folders: Folder[];
  folder: string;
  query: string;
  canCreate: boolean;
  offline: boolean;
  onFolder: (id: string) => void;
  onQuery: (q: string) => void;
  onCreate: (type: ItemType) => void;
  onOpenWeb: () => void;
  onLock: () => void;
}

export function TopBar({ email, folders, folder, query, canCreate, offline, onFolder, onQuery, onCreate, onOpenWeb, onLock }: Props) {
  const multiOrg = new Set(folders.map((f) => f.state.org.id)).size > 1;
  return (
    <header className="top-bar">
      <MainMenu email={email} onOpenWeb={onOpenWeb} onLock={onLock} />
      <Select
        className="top-bar__folder"
        ariaLabel={s('allItems')}
        value={folder}
        onChange={onFolder}
        options={[
          { value: ALL_FOLDERS, label: s('allItems') },
          ...folders.map((f) => ({ value: f.project.id, label: f.project.name, group: multiOrg ? f.state.org.name : undefined })),
        ]}
      />
      <div className="top-bar__search">
        <Icon name="search" size={16} />
        <input type="search" autoFocus placeholder={s('search')} value={query} onChange={(e) => onQuery(e.target.value)} />
      </div>
      {offline && (
        <span className="top-bar__offline" title={s('offlineHint')}>
          <Icon name="alert" size={13} />
          {s('offline')}
        </span>
      )}
      <CreateMenu disabled={!canCreate} onCreate={onCreate} />
    </header>
  );
}
