import { ext } from '../shared/browser';
import type { BackgroundRequest } from '../shared/messages';
import { isPasskeyRequest, PAGE_CHANNEL, sameOriginFrame, type FromPage, type PageAnswer, type PasskeyChoice, type PasskeyItem, type PasskeyOffer, type PasskeyRequest, type PasskeyResult, type ToPage } from '../shared/passkeys';
import { s, setStringsLocale } from '../shared/strings';
import { h, layer, mountOverlay, onTrustedClick } from './overlay';

const ARM_DELAY_MS = 350;
const UNLOCK_POLL_MS = 1500;
const UNLOCK_WAIT_MS = 5 * 60 * 1000;

const send = <T>(request: BackgroundRequest) => ext.runtime.sendMessage(request).catch(() => null) as Promise<T | null>;

let prompt: { id: string; dialog: HTMLDialogElement } | null = null;
let waiting: { id: string; request: PasskeyRequest } | null = null;

const post = (message: Record<string, unknown>) => window.postMessage({ channel: PAGE_CHANNEL, to: 'page', ...message } as ToPage, location.origin);

function answer(id: string, value: PageAnswer) {
  if (prompt?.id === id) closePrompt();
  if (waiting?.id === id) waiting = null;
  post({ type: 'answer', id, answer: value });
}

function closePrompt() {
  prompt?.dialog.remove();
  prompt = null;
}

const toAnswer = (r: Extract<PasskeyResult, { ok: true }>): PageAnswer =>
  r.kind === 'create' ? { type: 'registration', value: r.registration } : { type: 'assertion', value: r.assertion };

function openPrompt(id: string) {
  const dialog = h('dialog', 'passkey');
  dialog.setAttribute('aria-label', 'Passtuck');
  const shownAt = performance.now();
  dialog.addEventListener('click', (e) => performance.now() - shownAt < ARM_DELAY_MS && e.stopImmediatePropagation(), true);
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    answer(id, { type: 'dismissed' });
  });
  if (prompt) answer(prompt.id, { type: 'dismissed' });
  prompt = { id, dialog };
  mountOverlay();
  layer.append(dialog);
  dialog.showModal();
}

function button(label: string, onClick: () => void, primary = false) {
  const node = h('button', `save-prompt__button${primary ? ' save-prompt__button--primary' : ''}`, label);
  node.type = 'button';
  onTrustedClick(node, onClick);
  return node;
}

function picker(label: string, options: { value: string; label: string }[], value: string | null) {
  const field = h('label', 'save-prompt__field', label);
  const select = h('select', 'save-prompt__select');
  for (const o of options) {
    const option = h('option', '', o.label);
    option.value = o.value;
    option.selected = o.value === value;
    select.append(option);
  }
  field.append(select);
  return { field, select };
}

function draw(id: string, title: string, body: HTMLElement[], actions: HTMLElement[]) {
  if (prompt?.id !== id) return null;
  const head = h('div', 'save-prompt__head');
  const dismiss = h('button', 'save-prompt__close', '×');
  dismiss.type = 'button';
  dismiss.setAttribute('aria-label', s('notNow'));
  onTrustedClick(dismiss, () => answer(id, { type: 'dismissed' }));
  head.append(h('span', 'save-prompt__logo'), h('span', 'save-prompt__brand', 'Passtuck'), dismiss);
  const status = h('p', 'save-prompt__status');
  status.setAttribute('role', 'status');
  const row = h('div', 'save-prompt__actions');
  row.append(...actions);
  prompt.dialog.replaceChildren(head, h('p', 'save-prompt__title', title), ...body, status, row);
  return status;
}

const other = (id: string) => button(s('passkeyOther'), () => answer(id, { type: 'native' }));

async function confirm(id: string, request: PasskeyRequest, choice: PasskeyChoice, status: HTMLElement | null) {
  const controls = [...(prompt?.dialog.querySelectorAll<HTMLButtonElement | HTMLSelectElement>('.save-prompt__button, .passkey__item, select') ?? [])];
  for (const c of controls) c.disabled = true;
  if (status) {
    status.classList.remove('save-prompt__status--error');
    status.textContent = s('loading');
  }
  const result = await send<PasskeyResult>({ type: 'passkey-confirm', request, choice });
  if (prompt?.id !== id) return;
  if (result?.ok) return answer(id, toAnswer(result));
  for (const c of controls) c.disabled = false;
  if (!status) return;
  status.textContent = s(request.kind === 'create' ? 'passkeySaveFailed' : 'passkeyUseFailed');
  status.classList.add('save-prompt__status--error');
}

function drawCreate(id: string, request: PasskeyRequest, offer: Extract<PasskeyOffer, { state: 'create' }>) {
  const account = h('div', 'save-prompt__account');
  account.append(h('span', 'save-prompt__username', offer.userName || s('noUsername')), h('span', 'passkey__site', offer.host));
  const NEW = '';
  const target = picker(
    s('passkeyWhere'),
    [...(offer.folders.length ? [{ value: NEW, label: s('passkeyNew') }] : []), ...offer.targets.map((e) => ({ value: e.id, label: e.userName ? `${e.name} (${e.userName})` : e.name }))],
    offer.targetId ?? NEW,
  );
  const manyOrgs = offer.folders.some((f) => f.org !== offer.folders[0]!.org);
  const folder = picker(s('folder'), offer.folders.map((f) => ({ value: f.id, label: manyOrgs ? `${f.org} / ${f.name}` : f.name })), offer.folderId);
  const sync = () => (folder.field.hidden = target.select.value !== NEW || offer.folders.length < 2);
  target.select.addEventListener('change', sync);
  sync();
  const body = [account, ...(offer.targets.length ? [target.field] : []), folder.field];
  const status = draw(id, s('passkeySaveTitle', { host: offer.host }), body, [
    other(id),
    button(s('save'), () => confirm(id, request, { kind: 'create', targetId: target.select.value || null, folderId: folder.select.value || null }, status), true),
  ]);
}

function drawGet(id: string, request: PasskeyRequest, offer: Extract<PasskeyOffer, { state: 'get' }>) {
  const list = h('div', 'passkey__list');
  list.append(...offer.items.map((item) => passkeyRow(item, () => confirm(id, request, { kind: 'get', id: item.id, passkeyId: item.passkeyId }, status))));
  const status = draw(id, s('passkeyUseTitle', { host: offer.host }), [list], [other(id)]);
}

export function passkeyRow(item: PasskeyItem, onPick: () => void, className = 'passkey__item') {
  const row = h('button', `menu__item ${className}`);
  row.type = 'button';
  const info = h('span', 'menu__info');
  info.append(h('span', 'menu__name', item.userName || item.name), h('span', 'menu__subtitle', `Passkey · ${item.name}`));
  row.append(h('span', 'menu__tile menu__tile--accent', (item.name.trim()[0] ?? '?').toUpperCase()), info);
  onTrustedClick(row, onPick);
  return row;
}

async function waitForUnlock(id: string, request: PasskeyRequest) {
  const until = Date.now() + UNLOCK_WAIT_MS;
  while (prompt?.id === id && Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, UNLOCK_POLL_MS));
    if (prompt?.id !== id) return;
    const offer = await send<PasskeyOffer>({ type: 'passkey-offer', request });
    if (offer && offer.state !== 'locked') return show(id, request, offer);
  }
}

function show(id: string, request: PasskeyRequest, offer: PasskeyOffer | null) {
  if (!offer || offer.state === 'native') return answer(id, { type: 'native' });
  if (offer.state !== 'locked') setStringsLocale(offer.locale);
  if (prompt?.id !== id) openPrompt(id);
  if (offer.state === 'create') return drawCreate(id, request, offer);
  if (offer.state === 'get') return drawGet(id, request, offer);
  if (offer.state === 'exists') {
    draw(id, s('passkeyExists', { host: offer.host }), [], [other(id), button(s('passkeyOk'), () => answer(id, { type: 'exists' }), true)]);
    return;
  }
  draw(id, s('passkeyLocked', { host: offer.host }), [], [other(id), button(s('unlock'), () => send({ type: 'open-popup' }), true)]);
  void waitForUnlock(id, request);
}

export async function conditionalRows(onDone: () => void): Promise<HTMLElement[]> {
  const current = waiting;
  if (!current) return [];
  const offer = await send<PasskeyOffer>({ type: 'passkey-offer', request: current.request });
  if (offer?.state !== 'get' || waiting !== current) return [];
  return offer.items.map((item) =>
    passkeyRow(item, async () => {
      onDone();
      const result = await send<PasskeyResult>({ type: 'passkey-confirm', request: current.request, choice: { kind: 'get', id: item.id, passkeyId: item.passkeyId } });
      if (result?.ok && waiting === current) answer(current.id, toAnswer(result));
    }),
  );
}

const cancelled = new Set<string>();

async function handle(m: FromPage) {
  if (m.type === 'cancel') {
    if (prompt?.id === m.id) closePrompt();
    else if (waiting?.id === m.id) waiting = null;
    else cancelled.add(m.id);
    return;
  }
  if (m.type === 'available') {
    const value = await send<boolean>({ type: 'passkey-available' });
    return answer(m.id, { type: 'available', value: value === true });
  }
  if (!isPasskeyRequest(m.request)) return answer(m.id, { type: 'native' });
  if (m.conditional) {
    waiting = { id: m.id, request: m.request };
    return;
  }
  const offer = await send<PasskeyOffer>({ type: 'passkey-offer', request: m.request });
  if (cancelled.delete(m.id)) return;
  show(m.id, m.request, offer);
}

export function watchPasskeys() {
  if (!window.isSecureContext || !sameOriginFrame(window)) return;
  window.addEventListener('message', (e: MessageEvent<FromPage>) => {
    const m = e.data;
    if (e.source !== window || e.origin !== location.origin || m?.channel !== PAGE_CHANNEL || m.to !== 'extension' || typeof m.id !== 'string') return;
    void handle(m);
  });
  post({ type: 'ready' });
}
