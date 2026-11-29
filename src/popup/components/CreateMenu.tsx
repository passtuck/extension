import type { ItemType } from '../../../../app/src/core/index.js';
import { TEMPLATES } from '../../../../app/src/core/index.js';
import { Icon, type IconName } from '../../../../app/src/components/Icon';
import { typeLabel } from '../../../../app/src/i18n';
import { s } from '../../shared/strings';
import { usePopover } from '../hooks/usePopover';

const TYPES = Object.keys(TEMPLATES) as ItemType[];

export function CreateMenu({ disabled, onCreate }: { disabled: boolean; onCreate: (type: ItemType) => void }) {
  const { open, setOpen, ref } = usePopover();
  return (
    <div className="popover popover--end" ref={ref}>
      <button
        className="primary create-button"
        disabled={disabled}
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={s('create')}
        aria-label={s('create')}
      >
        <Icon name="plus" size={18} />
      </button>
      {open && (
        <div className="org-menu popover__panel" role="menu">
          <div className="select-group">{s('create')}</div>
          {TYPES.map((type) => (
            <button
              key={type}
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onCreate(type);
              }}
            >
              <Icon name={TEMPLATES[type].icon as IconName} size={15} />
              <span className="org-menu-name">{typeLabel(type)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
