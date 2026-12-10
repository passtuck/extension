import { ext } from '../shared/browser';
import { QR_RESULT_KEY, QR_SHOT_KEY, scanShot, type QrRect, type QrShot } from '../shared/qr';
import { qrDemo } from '../shared/qr-demo';
import { s, setStringsLocale } from '../shared/strings';
import './qr.scss';

const MIN_SIZE = 12;

const stage = document.getElementById('stage')!;
const img = document.getElementById('shot') as HTMLImageElement;
const frame = document.getElementById('frame')!;
const hint = document.getElementById('hint')!;
const hintText = document.getElementById('hint-text')!;
document.getElementById('guide')!.prepend(qrDemo());

function say(text: string, error = false) {
  hintText.textContent = text;
  hint.classList.toggle('is-error', error);
}

async function leave(tabId: number | null, success: boolean) {
  const self = await ext.tabs.getCurrent();
  if (tabId !== null) await ext.tabs.update(tabId, { active: true }).catch(() => null);
  if (success) await ext.action.openPopup().catch(() => null);
  if (self?.id !== undefined) await ext.tabs.remove(self.id).catch(() => null);
  else window.close();
}

async function start() {
  const stored = (await ext.storage.session.get(QR_SHOT_KEY))[QR_SHOT_KEY] as QrShot | undefined;
  await ext.storage.session.remove(QR_SHOT_KEY);
  if (!stored) return leave(null, false);
  setStringsLocale(stored.locale);
  document.documentElement.lang = stored.locale ?? 'en';
  say(s('qrSelectHint'));

  img.src = stored.shot;
  await img.decode().catch(() => null);
  img.style.width = `${img.naturalWidth / window.devicePixelRatio}px`;

  let origin: { x: number; y: number } | null = null;
  let busy = false;

  const point = (e: PointerEvent) => {
    const box = stage.getBoundingClientRect();
    return { x: Math.min(Math.max(e.clientX - box.left, 0), box.width), y: Math.min(Math.max(e.clientY - box.top, 0), box.height) };
  };
  const rectTo = (p: { x: number; y: number }): QrRect => ({
    x: Math.min(origin!.x, p.x),
    y: Math.min(origin!.y, p.y),
    width: Math.abs(p.x - origin!.x),
    height: Math.abs(p.y - origin!.y),
  });
  const draw = (r: QrRect) => Object.assign(frame.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.width}px`, height: `${r.height}px` });
  const reset = () => {
    document.body.classList.remove('is-selecting');
  };

  async function submit(rect: QrRect) {
    busy = true;
    const box = stage.getBoundingClientRect();
    const result = await scanShot(stored!.shot, { rect, viewport: { width: box.width, height: box.height } });
    busy = false;
    if (result.kind === 'totp') {
      await ext.storage.session.set({ [QR_RESULT_KEY]: result.value });
      return leave(stored!.tabId, true);
    }
    reset();
    say(result.kind === 'other' ? s('qrNotTotp') : result.kind === 'none' ? s('qrNotFound') : s('qrFailed'), true);
  }

  stage.addEventListener('pointerdown', (e) => {
    if (busy || e.button !== 0) return;
    e.preventDefault();
    stage.setPointerCapture(e.pointerId);
    origin = point(e);
    draw({ ...origin, width: 0, height: 0 });
    document.body.classList.add('is-selecting');
  });
  stage.addEventListener('pointermove', (e) => {
    if (origin) draw(rectTo(point(e)));
  });
  stage.addEventListener('pointerup', (e) => {
    if (!origin) return;
    const rect = rectTo(point(e));
    origin = null;
    if (rect.width < MIN_SIZE || rect.height < MIN_SIZE) reset();
    else submit(rect);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') leave(stored.tabId, false);
  });
}

start();
