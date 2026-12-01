import type { PlanInfo } from '../../../../app/src/api';
import type { ItemType } from '../../../../app/src/core/index.js';
import { Icon } from '../../../../app/src/components/Icon';
import { PRICING_URL } from '../../../../app/src/config';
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

const RANK = { free: 0, pro: 1, agency: 2 } as const;
const LABEL = { free: 'Free', pro: 'Pro', agency: 'Agency' } as const;

function currentPlan(folders: Folder[], folder: string): PlanInfo | undefined {
  const picked = folders.find((f) => f.project.id === folder)?.state.org.plan;
  if (picked) return picked;
  return folders.reduce<PlanInfo | undefined>((best, f) => {
    const p = f.state.org.plan;
    return p && (!best || RANK[p.plan] > RANK[best.plan]) ? p : best;
  }, undefined);
}

export function TopBar({ email, folders, folder, query, canCreate, offline, onFolder, onQuery, onCreate, onOpenWeb, onLock }: Props) {
  const multiOrg = new Set(folders.map((f) => f.state.org.id)).size > 1;
  const plan = currentPlan(folders, folder);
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
      {plan && (
        <a className={`top-bar__plan is-${plan.plan}`} href={PRICING_URL} target="_blank" rel="noopener noreferrer" title={s('planHint')}>
          <Icon name="star" size={12} />
          {LABEL[plan.plan]}
        </a>
      )}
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
