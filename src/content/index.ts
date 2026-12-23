import { ext } from '../shared/browser';
import type { FillResult, TabRequest } from '../shared/messages';
import { positionFieldIcons, syncFieldIcons } from './field-icons';
import { fillCredentials } from './fill';
import { closeMenu, menuInput, openMenu, positionMenu } from './menu';
import { notePasswordFields, rememberFilled, watchSubmissions } from './capture';
import { forwardLinkRequest } from './link-bridge';
import { isInsideOverlay } from './overlay';
import { checkSaveOffer } from './save-prompt';
import { watchPasskeys } from './passkeys';
import { startQrSelect } from './qr-select';

const RESCAN_DELAY_MS = 250;
const OFFER_DELAY_MS = 800;

const focusedInput = () => (document.activeElement instanceof HTMLInputElement ? document.activeElement : null);

let frame = 0;
function schedulePosition() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    positionFieldIcons(menuInput() ?? focusedInput());
    positionMenu();
  });
}

function toggleMenu(input: HTMLInputElement) {
  if (menuInput() === input) closeMenu();
  else openMenu(input);
  schedulePosition();
}

function rescan() {
  notePasswordFields();
  syncFieldIcons(toggleMenu);
  schedulePosition();
}

let rescanTimer = 0;
new MutationObserver(() => {
  clearTimeout(rescanTimer);
  rescanTimer = window.setTimeout(rescan, RESCAN_DELAY_MS);
}).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['type', 'style', 'class', 'hidden'] });

document.addEventListener('mousedown', (e) => !isInsideOverlay(e) && closeMenu(), true);
document.addEventListener('keydown', (e) => e.key === 'Escape' && closeMenu(), true);
document.addEventListener('focusin', schedulePosition, true);
document.addEventListener('focusout', schedulePosition, true);
window.addEventListener('scroll', schedulePosition, { capture: true, passive: true });
window.addEventListener('resize', schedulePosition, { passive: true });

ext.runtime.onMessage.addListener((request: TabRequest, sender, reply: (r: FillResult | boolean) => void) => {
  if (sender.id !== ext.runtime.id || sender.tab || window !== window.top) return false;
  if (request.type === 'fill-credentials') {
    rememberFilled(request);
    reply(fillCredentials(request.host, request));
  }
  if (request.type === 'offer-ready') {
    checkSaveOffer();
    reply(true);
  }
  if (request.type === 'qr-select') {
    startQrSelect(request.locale);
    reply(true);
  }
  if (request.type === 'link-request') {
    forwardLinkRequest(request.request);
    reply(true);
  }
  return false;
});

watchSubmissions(() => setTimeout(checkSaveOffer, OFFER_DELAY_MS));

watchPasskeys();
rescan();
checkSaveOffer();
