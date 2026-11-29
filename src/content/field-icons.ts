import { isLoginField, visibleRect } from '../shared/fields';
import { h, isOverlayHost, layer, mountOverlay, onTrustedClick } from './overlay';

const ICON_SIZE = 18;
const ICON_INSET = 8;
const OBSTACLE_GAP = 6;
const OBSTACLE_SCAN = 96;
const SCAN_STEP = 6;
const MIN_FIELD_WIDTH = 60;

const icons = new Map<HTMLInputElement, HTMLButtonElement>();

export const hasFieldIcon = (node: EventTarget | null): node is HTMLInputElement => node instanceof HTMLInputElement && icons.has(node);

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

export function rightInset(input: HTMLInputElement, rect: DOMRect): number {
  let inset = ICON_INSET;
  const y = rect.top + rect.height / 2;
  for (let x = rect.right - 2; x > rect.right - OBSTACLE_SCAN && x > rect.left; x -= SCAN_STEP) {
    const top = document.elementFromPoint(x, y);
    if (!top || top === input || top.contains(input) || isOverlayHost(top)) continue;
    inset = Math.max(inset, rect.right - top.getBoundingClientRect().left + OBSTACLE_GAP);
  }
  return inset;
}

export function positionFieldIcons(shown: HTMLInputElement | null) {
  for (const [input, icon] of icons) {
    const rect = input === shown ? visibleRect(input) : null;
    const visible = !!rect && rect.width >= MIN_FIELD_WIDTH;
    icon.classList.toggle('field-icon--visible', visible);
    if (!visible) continue;
    icon.style.left = `${rect.right - ICON_SIZE - rightInset(input, rect)}px`;
    icon.style.top = `${rect.top + (rect.height - ICON_SIZE) / 2}px`;
  }
}
