import { isLoginField, visibleRect } from '../shared/fields';
import { h, mountOverlay, onTrustedClick, layer } from './overlay';

const ICON_SIZE = 18;
const ICON_INSET = 8;
const MIN_FIELD_WIDTH = 60;

const icons = new Map<HTMLInputElement, HTMLButtonElement>();

export function syncFieldIcons(onActivate: (input: HTMLInputElement) => void) {
  for (const [input, icon] of icons) {
    if (input.isConnected && isLoginField(input)) continue;
    icon.remove();
    icons.delete(input);
  }
  for (const input of document.querySelectorAll('input')) {
    if (icons.has(input) || !isLoginField(input)) continue;
    const icon = h('button', 'field-icon');
    icon.type = 'button';
    icon.tabIndex = -1;
    icon.title = 'Passtuck';
    onTrustedClick(icon, () => onActivate(input));
    layer.append(icon);
    icons.set(input, icon);
  }
  if (icons.size) mountOverlay();
}

export function positionFieldIcons(active: HTMLInputElement | null) {
  for (const [input, icon] of icons) {
    const rect = visibleRect(input);
    const fits = !!rect && rect.width >= MIN_FIELD_WIDTH;
    icon.classList.toggle('field-icon--hidden', !fits);
    icon.classList.toggle('field-icon--active', input === active);
    if (!fits) continue;
    icon.style.left = `${rect.right - ICON_SIZE - ICON_INSET}px`;
    icon.style.top = `${rect.top + (rect.height - ICON_SIZE) / 2}px`;
  }
}
