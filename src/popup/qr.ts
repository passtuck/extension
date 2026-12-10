import jsQR from 'jsqr';
import { parseTotp } from '../../../app/src/core/index.js';
import { ext } from '../shared/browser';

async function capture(): Promise<ImageData> {
  const url = await ext.tabs.captureVisibleTab({ format: 'png' });
  const bitmap = await createImageBitmap(await (await fetch(url)).blob());
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export function findTotp(image: ImageData): string | null {
  const found = jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' });
  const text = found?.data.trim();
  return text && parseTotp(text) ? text : null;
}

export async function scanTotpOnPage(): Promise<string | null | 'failed'> {
  let image: ImageData;
  try {
    image = await capture();
  } catch {
    return 'failed';
  }
  return findTotp(image);
}
