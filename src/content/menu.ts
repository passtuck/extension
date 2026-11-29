import { ext } from '../shared/browser';
import { visibleRect } from '../shared/fields';
import type { BackgroundRequest, FillReply, InlineItem, ListReply } from '../shared/messages';
import { s, setStringsLocale } from '../shared/strings';
import { rememberFilled } from './capture';
import { fillCredentials } from './fill';
import { h, layer, onTrustedClick } from './overlay';

const MENU_WIDTH = { min: 260, max: 360 };
const FLIP_SPACE = 220;
const GAP = 4;

let current: { box: HTMLDivElement; input: HTMLInputElement } | null = null;

const send = <T>(request: BackgroundRequest) => ext.runtime.sendMessage(request).catch(() => null) as Promise<T | null>;

export const menuInput = () => current?.input ?? null;

export function closeMenu() {
  current?.box.remove();
  current = null;
}

export function positionMenu() {
  if (!current) return;
  const rect = visibleRect(current.input);
  if (!rect) return closeMenu();
  const { box } = current;
  const below = window.innerHeight - rect.bottom > FLIP_SPACE || rect.top < FLIP_SPACE;
  box.style.width = `${Math.max(MENU_WIDTH.min, Math.min(rect.width, MENU_WIDTH.max))}px`;
  box.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - box.offsetWidth - 8))}px`;
  box.style.top = below ? `${rect.bottom + GAP}px` : `${Math.max(8, rect.top - box.offsetHeight - GAP)}px`;
}

function header() {
  const head = h('div', 'menu__head');
  head.append(h('span', 'menu__logo'), document.createTextNode('Passtuck'));
  return head;
}

function lockedView() {
  const note = h('div', 'menu__note');
  note.append(h('b', 'menu__title', s('locked')), document.createTextNode(s('lockedText')));
  const open = h('button', 'menu__action', s('open'));
  onTrustedClick(open, () => {
    send({ type: 'open-popup' });
    closeMenu();
  });
  return [note, open];
}

function itemView(item: InlineItem) {
  const row = h('button', 'menu__item');
  row.type = 'button';
  const info = h('span', 'menu__info');
  info.append(h('span', 'menu__name', item.name), h('span', 'menu__subtitle', item.subtitle));
  row.append(h('span', 'menu__tile', (item.name.trim()[0] ?? '?').toUpperCase()), info);
  onTrustedClick(row, () => fill(item.id));
  return row;
}

async function fill(id: string) {
  const reply = await send<FillReply>({ type: 'fill', id });
  closeMenu();
  if (!reply?.ok) return;
  rememberFilled(reply);
  fillCredentials(reply.host, reply);
}

export async function openMenu(input: HTMLInputElement) {
  closeMenu();
  const box = h('div', 'menu');
  box.append(header(), h('div', 'menu__note', s('loading')));
  layer.append(box);
  current = { box, input };
  positionMenu();

  const reply = await send<ListReply>({ type: 'list' });
  if (current?.box !== box) return;
  if (reply && !reply.locked) setStringsLocale(reply.locale);
  if (!reply || reply.locked) box.replaceChildren(header(), ...lockedView());
  else if (!reply.items.length) box.replaceChildren(header(), h('div', 'menu__note', s('noItemsHere')));
  else box.replaceChildren(header(), ...reply.items.map(itemView));
  positionMenu();
}
