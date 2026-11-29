import { ext } from '../shared/browser';
import css from './inline.scss?inline';

const host = document.createElement('passtuck-ui');
const shadow = host.attachShadow({ mode: 'closed' });

export const layer = document.createElement('div');
layer.className = 'inline';
layer.style.setProperty('--logo', `url(${ext.runtime.getURL('icon.png')})`);

const style = document.createElement('style');
style.textContent = css;
shadow.append(style, layer);

export function mountOverlay() {
  if (!host.isConnected) document.documentElement.append(host);
}

export const isInsideOverlay = (event: Event) => event.composedPath().includes(host);

export const isOverlayHost = (node: Element) => node === host;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function onTrustedClick(node: HTMLElement, handler: () => void) {
  node.addEventListener('mousedown', (e) => e.preventDefault());
  node.addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    e.preventDefault();
    e.stopPropagation();
    handler();
  });
}
