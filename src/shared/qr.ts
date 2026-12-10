import jsQR from 'jsqr';
import { parseTotp } from '../../../app/src/core/index.js';
import { ext } from './browser';

export type QrScan = { kind: 'totp'; value: string } | { kind: 'other' } | { kind: 'none' } | { kind: 'failed' };

export interface QrRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface QrRegion {
  rect: QrRect;
  viewport: { width: number; height: number };
}

const PADDING = 12;
const MIN_SIDE = 400;

export async function captureTab(windowId?: number): Promise<string | null> {
  try {
    return windowId === undefined ? await ext.tabs.captureVisibleTab({ format: 'png' }) : await ext.tabs.captureVisibleTab(windowId, { format: 'png' });
  } catch {
    return null;
  }
}

function decode(bitmap: ImageBitmap, region?: QrRegion): QrScan {
  let sx = 0;
  let sy = 0;
  let sw = bitmap.width;
  let sh = bitmap.height;
  if (region) {
    const scale = bitmap.width / region.viewport.width;
    sx = Math.max(0, Math.floor((region.rect.x - PADDING) * scale));
    sy = Math.max(0, Math.floor((region.rect.y - PADDING) * scale));
    sw = Math.min(bitmap.width - sx, Math.ceil((region.rect.width + PADDING * 2) * scale));
    sh = Math.min(bitmap.height - sy, Math.ceil((region.rect.height + PADDING * 2) * scale));
  }
  if (sw <= 0 || sh <= 0) return { kind: 'none' };
  const zoom = region ? Math.max(1, MIN_SIDE / Math.min(sw, sh)) : 1;
  const width = Math.round(sw * zoom);
  const height = Math.round(sh * zoom);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, width, height);
  const image = ctx.getImageData(0, 0, width, height);
  const text = jsQR(image.data, width, height, { inversionAttempts: 'attemptBoth' })?.data.trim();
  if (!text) return { kind: 'none' };
  return parseTotp(text) ? { kind: 'totp', value: text } : { kind: 'other' };
}

export async function scanShot(shot: string, region?: QrRegion): Promise<QrScan> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(await (await fetch(shot)).blob());
  } catch {
    return { kind: 'failed' };
  }
  try {
    return decode(bitmap, region);
  } finally {
    bitmap.close();
  }
}

export async function scanVisibleTab(windowId?: number, region?: QrRegion): Promise<QrScan> {
  const shot = await captureTab(windowId);
  return shot ? scanShot(shot, region) : { kind: 'failed' };
}

export const QR_DRAFT_KEY = 'qrDraft';
export const QR_RESULT_KEY = 'qrResult';
export const QR_SHOT_KEY = 'qrShot';

export interface QrShot {
  shot: string;
  tabId: number;
  locale: string | null;
}
