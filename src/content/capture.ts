import { ext } from '../shared/browser';
import { hint, isAccountPassword, isEditable, isOneTimeCode, isPassword, isTextual, isUsername, notePasswordField, visibleRect } from '../shared/fields';
import type { BackgroundRequest, Credentials } from '../shared/messages';
import { isOverlayHost } from './overlay';

const DEDUPE_MS = 10_000;
const TYPED_TTL_MS = 60_000;
const INTERACTION_MS = 5_000;
const CONFIRM_STEP_MS = 500;
const CONFIRM_LIMIT_MS = 15_000;
const MAX_LABEL = 40;
const CONTROL_SELECTOR = 'button, input[type="submit"], input[type="image"], input[type="button"], [role="button"], a, [onclick], [tabindex]';
const SUBMIT_TEXT =
  /sign|log\s?in|log\s?on|register|create|join|continue|next|submit|proceed|unlock|^ok$|^go$|^→$|anmeld|einlogg|weiter|registrier|connexion|connecter|inscri|suivant|accéder|entrar|iniciar|acceder|registr|siguiente|accedi|accesso|avanti|zaloguj|dalej|inloggen|aanmelden|volgende|giriş|devam|ログイン|次へ|登录|登入|注册|下一步|увійти|зареєстр|створити|продовжити|далі|войти|вход|регистр|создать|продолжить|далее/i;
const NOT_SUBMIT =
  /show|hide|reveal|toggle|forgot|reset|cancel|back|google|apple|facebook|github|microsoft|twitter|linkedin|passkey|magic|subscribe|newsletter|показ|прихов|скрыть|забул|забыл|назад|скасув|отмен|підпис|подпис/i;
const NOT_USERNAME = /name|first|last|surname|captcha|search|coupon|promo|company|city|address|street|zip|post|ім.я|прізвищ|имя|фамил|компан|адрес|місто|город/i;
const PLAUSIBLE_ID = /^[^\s]{2,100}$/;
const TOKEN_LIKE = /^[a-f0-9-]{24,}$|^[A-Za-z0-9+/_=-]{40,}$/;

export const docId = Math.random().toString(36).slice(2) + Date.now().toString(36);

let filled: Pick<Credentials, 'username' | 'password'> | null = null;
let last = { key: '', at: 0 };
let typed: { input: HTMLInputElement; value: string; at: number } | null = null;
let interactedAt = 0;
let confirming = 0;

export function rememberFilled(credentials: Credentials) {
  filled = { username: credentials.username, password: credentials.password };
}

const send = (message: BackgroundRequest) => ext.runtime.sendMessage(message).catch(() => {});

function parentOf(node: Node): Element | null {
  if (node instanceof Element && node.parentElement) return node.parentElement;
  const root = node.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
}

function inputsIn(root: ParentNode): HTMLInputElement[] {
  const out: HTMLInputElement[] = [];
  const walk = (r: ParentNode) => {
    for (const el of r.querySelectorAll('*')) {
      if (isOverlayHost(el)) continue;
      if (el instanceof HTMLInputElement) out.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(root);
  return out;
}

export function notePasswordFields() {
  document.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach(notePasswordField);
}

const filledPasswords = (inputs: HTMLInputElement[]) => inputs.filter((i) => isAccountPassword(i) && i.value);

function scopeFor(origin: Element, wanted: (inputs: HTMLInputElement[]) => boolean): HTMLInputElement[] {
  const owner = origin instanceof HTMLButtonElement || origin instanceof HTMLInputElement ? origin.form : null;
  if (owner) {
    const inputs = inputsIn(owner);
    if (wanted(inputs)) return inputs;
  }
  for (let el: Element | null = origin; el; el = parentOf(el)) {
    const inputs = inputsIn(el);
    if (wanted(inputs)) return inputs;
  }
  return inputsIn(document);
}

function choosePassword(fields: HTMLInputElement[]): string {
  const marked = fields.find((i) => i.autocomplete === 'new-password');
  if (marked) return marked.value;
  const values = fields.map((i) => i.value);
  return values.find((v, i) => values.indexOf(v) !== i) ?? values.at(-1)!;
}

function usernameScore(input: HTMLInputElement): number {
  if (/username|email/.test(input.autocomplete)) return 3;
  if (input.type === 'email') return 2;
  return isUsername(input) ? 1 : 0;
}

function visibleUsername(scope: HTMLInputElement[], anchor: HTMLInputElement | undefined): string {
  const candidates = scope.filter(
    (i) => isEditable(i) && isTextual(i) && !isPassword(i) && !isOneTimeCode(i) && i.value.trim() && !(usernameScore(i) === 0 && NOT_USERNAME.test(hint(i))),
  );
  const at = anchor ? scope.indexOf(anchor) : scope.length;
  const best = Math.max(0, ...candidates.map(usernameScore));
  if (best > 0) {
    const top = candidates.filter((i) => usernameScore(i) === best);
    return (top.filter((i) => scope.indexOf(i) < at).at(-1) ?? top[0]!).value.trim();
  }
  const before = candidates.filter((i) => scope.indexOf(i) < at && i.type !== 'tel');
  return before.at(-1)?.value.trim() ?? '';
}

function hiddenUsername(scope: HTMLInputElement[]): string {
  const found = scope.find((i) => {
    if (isEditable(i) && i.type !== 'hidden') return false;
    if (i.type !== 'hidden' && !isTextual(i)) return false;
    const named = /username|email/.test(i.autocomplete) || i.type === 'email' || /user|login|email|account|identifier/i.test(`${i.name} ${i.id}`);
    const value = i.value.trim();
    return named && PLAUSIBLE_ID.test(value) && !TOKEN_LIKE.test(value);
  });
  return found?.value.trim() ?? '';
}

function read(scope: HTMLInputElement[]) {
  const fields = filledPasswords(scope);
  const usernameNear = (anchor: HTMLInputElement | undefined) => visibleUsername(scope, anchor) || hiddenUsername(scope) || hiddenUsername(inputsIn(document));
  if (fields.length) return { username: usernameNear(fields[0]), password: choosePassword(fields) };
  if (typed && Date.now() - typed.at < TYPED_TTL_MS && (!typed.input.isConnected || scope.includes(typed.input))) {
    return { username: usernameNear(typed.input.isConnected ? typed.input : undefined), password: typed.value };
  }
  return null;
}

export const anyVisiblePassword = () => inputsIn(document).some((i) => isAccountPassword(i) && visibleRect(i));

function watchOutcome() {
  clearInterval(confirming);
  const startHref = location.href;
  const started = Date.now();
  confirming = window.setInterval(() => {
    if (location.href !== startHref || !anyVisiblePassword()) {
      clearInterval(confirming);
      send({ type: 'capture-confirm', docId });
    } else if (Date.now() - started > CONFIRM_LIMIT_MS) {
      clearInterval(confirming);
    }
  }, CONFIRM_STEP_MS);
}

function report(origin: Element): boolean {
  const scope = scopeFor(origin, (inputs) => filledPasswords(inputs).length > 0);
  const values = read(scope);
  if (!values) return reportIdentifier(origin);
  if (filled && filled.password === values.password && (!values.username || filled.username.trim().toLowerCase() === values.username.toLowerCase())) return false;
  const key = `${values.username}\n${values.password}`;
  if (key === last.key && Date.now() - last.at < DEDUPE_MS) return false;
  last = { key, at: Date.now() };
  typed = null;
  send({ type: 'capture', docId, ...values });
  watchOutcome();
  return true;
}

function reportIdentifier(origin: Element): boolean {
  const scope = scopeFor(origin, (inputs) => inputs.some((i) => usernameScore(i) > 0 && isEditable(i) && i.value.trim()));
  if (filledPasswords(scope).length) return false;
  const strong = scope.filter((i) => isEditable(i) && !isPassword(i) && usernameScore(i) > 0 && i.value.trim());
  if (strong.length !== 1) return false;
  const username = strong[0]!.value.trim();
  if (!PLAUSIBLE_ID.test(username)) return false;
  send({ type: 'identifier', username });
  return false;
}

function controlOf(target: Element): Element | null {
  for (let el: Element | null = target, depth = 0; el && depth < 6; el = parentOf(el), depth++) {
    if (el.matches(CONTROL_SELECTOR)) return el;
  }
  return null;
}

function labelOf(control: Element): string {
  const value = control instanceof HTMLInputElement ? control.value : '';
  return [control.textContent ?? '', control.getAttribute('aria-label') ?? '', control.getAttribute('title') ?? '', value].join(' ').replace(/\s+/g, ' ').trim();
}

export function isSubmitControl(control: Element): boolean {
  const label = labelOf(control);
  if (label.length > MAX_LABEL || NOT_SUBMIT.test(label)) return false;
  if ((control instanceof HTMLButtonElement || control instanceof HTMLInputElement) && (control.type === 'submit' || control.type === 'image')) return true;
  return SUBMIT_TEXT.test(label);
}

const targetOf = (e: Event) => (e.composedPath()[0] as Element | undefined) ?? (e.target as Element | null);

export function watchSubmissions(onCaptured: () => void) {
  const handle = (origin: Element | null) => {
    if (!origin) return;
    interactedAt = Date.now();
    report(origin);
    onCaptured();
  };
  document.addEventListener('submit', (e) => handle(targetOf(e)), true);
  document.addEventListener(
    'click',
    (e) => {
      const target = targetOf(e);
      const control = target instanceof Element ? controlOf(target) : null;
      if (control && isSubmitControl(control)) handle(control);
      else interactedAt = Date.now();
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      const input = targetOf(e);
      if (e.key !== 'Enter' || e.isComposing || !(input instanceof HTMLInputElement)) return;
      if (isPassword(input) || isTextual(input)) handle(input);
    },
    true,
  );
  const remember = (e: Event) => {
    const input = targetOf(e);
    if (!(input instanceof HTMLInputElement)) return;
    notePasswordField(input);
    if (isAccountPassword(input) && input.value) typed = { input, value: input.value, at: Date.now() };
  };
  document.addEventListener('input', remember, true);
  document.addEventListener('change', remember, true);
  document.addEventListener('focusin', (e) => {
    const input = targetOf(e);
    if (input instanceof HTMLInputElement) notePasswordField(input);
  }, true);
  window.addEventListener('pagehide', () => {
    if (!typed || Date.now() - interactedAt > INTERACTION_MS || Date.now() - typed.at > TYPED_TTL_MS) return;
    const origin = typed.input.isConnected ? typed.input : document.body;
    if (origin) report(origin);
  });
}
