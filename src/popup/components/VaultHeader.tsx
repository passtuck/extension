import { Wordmark } from '../../../../app/src/components/Brand';
import { Icon } from '../../../../app/src/components/Icon';
import { s } from '../../shared/strings';

export function VaultHeader({ onOpenWeb, onLock }: { onOpenWeb: () => void; onLock: () => void }) {
  return (
    <header className="vault-header">
      <Wordmark height={28} title="Passtuck" />
      <div className="vault-header__actions">
        <button className="icon-button" onClick={onOpenWeb} title={s('openWeb')} aria-label={s('openWeb')}>
          <Icon name="external" size={16} />
        </button>
        <button className="icon-button" onClick={onLock} title={s('lock')} aria-label={s('lock')}>
          <Icon name="lock" size={16} />
        </button>
      </div>
    </header>
  );
}
