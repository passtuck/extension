import { Wordmark } from '../../../../app/src/components/Brand';
import { Icon } from '../../../../app/src/components/Icon';
import { s } from '../../shared/strings';
import { useBuiltinPasswords } from '../hooks/useBuiltinPasswords';
import { usePasskeysPref } from '../hooks/usePasskeysPref';
import { usePopover } from '../hooks/usePopover';

interface Props {
  email: string;
  onOpenWeb: () => void;
  onLock: () => void;
}

export function MainMenu({ email, onOpenWeb, onLock }: Props) {
  const { open, setOpen, ref } = usePopover();
  const builtin = useBuiltinPasswords();
  const passkeys = usePasskeysPref();
  const run = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  return (
    <div className="popover" ref={ref}>
      <button className="icon-button" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} title={s('menu')} aria-label={s('menu')}>
        <Icon name="list" size={18} />
      </button>
      {open && (
        <div className="org-menu popover__panel" role="menu">
          <div className="popover__brand">
            <Wordmark height={22} title="Passtuck" />
          </div>
          <div className="select-group popover__account">{email}</div>
          <div className="org-menu-sep" />
          <button role="menuitem" onClick={run(onOpenWeb)}>
            <Icon name="external" size={15} />
            <span className="org-menu-name">{s('openWeb')}</span>
          </button>
          <button role="menuitem" onClick={run(onOpenWeb)}>
            <Icon name="settings" size={15} />
            <span className="org-menu-name">{s('settings')}</span>
          </button>
          <button role="menuitemcheckbox" aria-checked={builtin.off} onClick={builtin.toggle} title={s('builtinPasswordsHint')}>
            <Icon name="shield" size={15} />
            <span className="org-menu-name">{s('builtinPasswordsOff')}</span>
            {builtin.off && <Icon name="check" size={15} />}
          </button>
          <button role="menuitemcheckbox" aria-checked={passkeys.on} onClick={passkeys.toggle} title={s('passkeysHint')}>
            <Icon name="fingerprint" size={15} />
            <span className="org-menu-name">{s('passkeys')}</span>
            {passkeys.on && <Icon name="check" size={15} />}
          </button>
          <div className="org-menu-sep" />
          <button role="menuitem" onClick={run(onLock)}>
            <Icon name="lock" size={15} />
            <span className="org-menu-name">{s('lock')}</span>
          </button>
        </div>
      )}
    </div>
  );
}
