import { ext } from '../shared/browser';
import type { BackgroundRequest, SaveOffer, SaveResult } from '../shared/messages';
import { s, setStringsLocale } from '../shared/strings';
import { h, layer, mountOverlay, onTrustedClick } from './overlay';

const send = <T>(request: BackgroundRequest) => ext.runtime.sendMessage(request).catch(() => null) as Promise<T | null>;

let shown: { box: HTMLElement; id: string } | null = null;

function close() {
  shown?.box.remove();
  shown = null;
}

function render(offer: SaveOffer) {
  setStringsLocale(offer.locale);
  const box = h('section', 'save-prompt');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Passtuck');

  const head = h('div', 'save-prompt__head');
  const dismiss = h('button', 'save-prompt__close', '×');
  dismiss.setAttribute('aria-label', s('notNow'));
  head.append(h('span', 'save-prompt__logo'), h('span', 'save-prompt__brand', 'Passtuck'), dismiss);

  const title = h('p', 'save-prompt__title', offer.kind === 'new' ? s('saveTitle', { host: offer.host }) : s('updateTitle', { host: offer.host }));
  const account = h('div', 'save-prompt__account');
  account.append(h('span', 'save-prompt__username', offer.username || s('noUsername')), h('span', 'save-prompt__password', '••••••••'));

  const body: HTMLElement[] = [head, title, account];
  let select: HTMLSelectElement | null = null;
  if (offer.kind === 'new' && offer.folders.length > 1) {
    const field = h('label', 'save-prompt__field', s('folder'));
    select = h('select', 'save-prompt__select');
    for (const f of offer.folders) {
      const option = h('option', '', offer.folders.some((o) => o.org !== f.org) ? `${f.org} / ${f.name}` : f.name);
      option.value = f.id;
      option.selected = f.id === offer.folderId;
      select.append(option);
    }
    field.append(select);
    body.push(field);
  }

  const status = h('p', 'save-prompt__status');
  const actions = h('div', 'save-prompt__actions');
  const later = h('button', 'save-prompt__button', s('notNow'));
  const confirm = h('button', 'save-prompt__button save-prompt__button--primary', offer.kind === 'new' ? s('save') : s('update'));
  actions.append(later, confirm);
  body.push(status, actions);
  box.append(...body);

  const decide = async (save: boolean) => {
    confirm.disabled = later.disabled = true;
    const result = await send<SaveResult>({ type: 'save-decide', id: offer.id, save, folderId: select?.value ?? offer.folderId ?? undefined });
    if (!save) return close();
    if (!result?.ok) {
      status.textContent = s('saveFailed');
      status.classList.add('save-prompt__status--error');
      confirm.disabled = later.disabled = false;
      return;
    }
    status.textContent = result.pending ? s('savedPending') : s('saved');
    actions.remove();
    setTimeout(close, 2500);
  };
  onTrustedClick(dismiss, () => decide(false));
  onTrustedClick(later, () => decide(false));
  onTrustedClick(confirm, () => decide(true));
  return box;
}

export async function checkSaveOffer() {
  if (window !== window.top) return;
  const offer = await send<SaveOffer>({ type: 'save-offer' });
  if (!offer || shown?.id === offer.id) return;
  close();
  const box = render(offer);
  mountOverlay();
  layer.append(box);
  shown = { box, id: offer.id };
}
