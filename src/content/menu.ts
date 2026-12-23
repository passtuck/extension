import { ext } from '../shared/browser';
import { DEFAULT_GENERATOR, generatePassword } from '../../../app/src/core/generator';
import { isNewPassword, visibleRect } from '../shared/fields';
import type { BackgroundRequest, FillReply, InlineItem, ListReply } from '../shared/messages';
import { s, setStringsLocale } from '../shared/strings';
import { rememberFilled } from './capture';
import { fillCredentials, fillNewPassword } from './fill';
import { h, layer, onTrustedClick } from './overlay';
import { conditionalRows } from './passkeys';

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

function generatorView(input: HTMLInputElement) {
  const password = generatePassword(DEFAULT_GENERATOR);
  const row = h('button', 'menu__item menu__item--generator');
  row.type = 'button';
  const info = h('span', 'menu__info');
  info.append(h('span', 'menu__name', s('generate')), h('span', 'menu__subtitle menu__subtitle--mono', password));
  row.append(h('span', 'menu__tile menu__tile--accent', '✱'), info);
  onTrustedClick(row, () => {
    fillNewPassword(input, password);
    closeMenu();
  });
  return row;
}

export async function openMenu(input: HTMLInputElement) {
  closeMenu();
  const box = h('div', 'menu');
  box.append(header(), h('div', 'menu__note', s('loading')));
  layer.append(box);
  current = { box, input };
  positionMenu();

  const [reply, passkeys] = await Promise.all([send<ListReply>({ type: 'list' }), conditionalRows(closeMenu)]);
  if (current?.box !== box) return;
  if (reply && !reply.locked) setStringsLocale(reply.locale);
  const generator = [...passkeys, ...(isNewPassword(input) ? [generatorView(input)] : [])];
  if (!reply || reply.locked) box.replaceChildren(header(), ...generator, ...lockedView());
  else if (!reply.items.length) box.replaceChildren(header(), ...generator, ...(generator.length ? [] : [h('div', 'menu__note', s('noItemsHere'))]));
  else box.replaceChildren(header(), ...generator, ...reply.items.map(itemView));
  positionMenu();
}
