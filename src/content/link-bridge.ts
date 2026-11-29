import { isLinkResponse, LINK_RESULT, type LinkRequest, type LinkResult } from '../../../app/src/extensionLink';
import { ext } from '../shared/browser';
import type { BackgroundRequest } from '../shared/messages';

const RESEND_DELAYS_MS = [0, 1000, 3000];

export function forwardLinkRequest(request: LinkRequest) {
  for (const delay of RESEND_DELAYS_MS) setTimeout(() => window.postMessage(request, location.origin), delay);
}

window.addEventListener('message', async (e) => {
  if (e.source !== window || e.origin !== location.origin || !isLinkResponse(e.data)) return;
  const message: BackgroundRequest = { type: 'link-complete', response: e.data };
  const ok = await ext.runtime.sendMessage(message).catch(() => false);
  const result: LinkResult = { type: LINK_RESULT, state: e.data.state, ok: ok === true };
  window.postMessage(result, location.origin);
});
