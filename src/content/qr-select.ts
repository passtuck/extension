import { ext } from '../shared/browser';
import type { BackgroundRequest } from '../shared/messages';
import type { QrScan } from '../shared/qr';
import { qrDemo } from '../shared/qr-demo';
import { s, setStringsLocale } from '../shared/strings';
import { h, layer, mountOverlay } from './overlay';

const MIN_SIZE = 12;
const TOAST_MS = 6000;

let active: { root: HTMLElement; cleanup: () => void } | null = null;
let toast: HTMLElement | null = null;

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 30))));

function stop() {
  active?.cleanup();
  active?.root.remove();
  active = null;
}

function showToast(text: string) {
  toast?.remove();
  mountOverlay();
  const box = h('div', 'qr-toast');
  box.append(h('span', 'save-prompt__logo'), h('span', '', text));
  layer.append(box);
  toast = box;
  setTimeout(() => {
    if (toast === box) {
      box.remove();
      toast = null;
    }
  }, TOAST_MS);
}

export function startQrSelect(locale: string | null) {
  setStringsLocale(locale);
  stop();
  toast?.remove();
  mountOverlay();

  const root = h('div', 'qr-select');
  const frame = h('div', 'qr-select__frame');
  const guide = h('div', 'qr-select__guide');
  const hint = h('div', 'qr-hint');
  const hintText = h('span', '', s('qrSelectHint'));
  hint.append(h('span', 'save-prompt__logo'), hintText);
  guide.append(qrDemo(), hint);
  root.append(frame, guide);
  layer.append(root);

  let origin: { x: number; y: number } | null = null;
  let busy = false;

  const rectFrom = (e: PointerEvent) => {
    const x = Math.min(origin!.x, e.clientX);
    const y = Math.min(origin!.y, e.clientY);
    return { x, y, width: Math.abs(e.clientX - origin!.x), height: Math.abs(e.clientY - origin!.y) };
  };

  const draw = (r: { x: number; y: number; width: number; height: number }) => {
    Object.assign(frame.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.width}px`, height: `${r.height}px` });
  };

  const reset = (message?: string) => {
    root.classList.remove('is-selecting', 'is-hidden');
    if (message) {
      hintText.textContent = message;
      hint.classList.add('is-error');
    }
  };

  async function submit(rect: { x: number; y: number; width: number; height: number }) {
    busy = true;
    root.classList.add('is-hidden');
    await nextFrame();
    const request: BackgroundRequest = { type: 'qr-region', rect, viewport: { width: window.innerWidth, height: window.innerHeight } };
    const result = (await ext.runtime.sendMessage(request).catch(() => null)) as QrScan | null;
    busy = false;
    if (result?.kind === 'totp') {
      stop();
      showToast(s('qrRead'));
      return;
    }
    reset(result?.kind === 'other' ? s('qrNotTotp') : result?.kind === 'none' ? s('qrNotFound') : s('qrFailed'));
  }

  root.addEventListener('pointerdown', (e) => {
    if (!e.isTrusted || e.button !== 0 || busy) return;
    e.preventDefault();
    root.setPointerCapture(e.pointerId);
    origin = { x: e.clientX, y: e.clientY };
    draw({ ...origin, width: 0, height: 0 });
    root.classList.add('is-selecting');
  });
  root.addEventListener('pointermove', (e) => {
    if (origin) draw(rectFrom(e));
  });
  root.addEventListener('pointerup', (e) => {
    if (!origin) return;
    const rect = rectFrom(e);
    origin = null;
    if (rect.width < MIN_SIZE || rect.height < MIN_SIZE) reset();
    else submit(rect);
  });

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    stop();
  };
  window.addEventListener('keydown', onKey, true);
  active = { root, cleanup: () => window.removeEventListener('keydown', onKey, true) };
}
