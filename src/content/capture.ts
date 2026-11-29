import { ext } from '../shared/browser';
import { isEditable, isOneTimeCode, isPassword, isTextual, isUsername } from '../shared/fields';
import type { BackgroundRequest, Credentials } from '../shared/messages';

const DEDUPE_MS = 10_000;
const SUBMIT_SELECTOR = 'button, input[type="submit"], input[type="image"], [role="button"]';
const SUBMIT_TEXT = /sign|log\s?in|register|create|join|continue|next|submit|увійти|зареєстр|створити|продовжити|далі|войти|регистр|продолжить/i;

function isSubmitControl(node: Element): boolean {
  if (node instanceof HTMLButtonElement || node instanceof HTMLInputElement) return node.type === 'submit' || node.type === 'image';
  return SUBMIT_TEXT.test(node.textContent ?? '');
}

let filled: Pick<Credentials, 'username' | 'password'> | null = null;
let last = { key: '', at: 0 };

export function rememberFilled(credentials: Credentials) {
  filled = { username: credentials.username, password: credentials.password };
}

function scopeOf(node: Element): HTMLInputElement[] {
  const root = node.closest('form') ?? document;
  return [...root.querySelectorAll('input')].filter(isEditable);
}

function read(scope: HTMLInputElement[]) {
  const passwordField = scope.find((i) => isPassword(i) && i.value);
  if (!passwordField) return null;
  const before = scope.slice(0, scope.indexOf(passwordField)).filter((i) => isTextual(i) && !isOneTimeCode(i) && i.value.trim());
  const username = (before.filter(isUsername).at(-1) ?? before.at(-1))?.value ?? '';
  return { username: username.trim(), password: passwordField.value };
}

function report(origin: Element) {
  const values = read(scopeOf(origin));
  if (!values) return;
  if (filled && filled.password === values.password && filled.username.trim().toLowerCase() === values.username.toLowerCase()) return;
  const key = `${values.username}\n${values.password}`;
  if (key === last.key && Date.now() - last.at < DEDUPE_MS) return;
  last = { key, at: Date.now() };
  const message: BackgroundRequest = { type: 'capture', ...values };
  ext.runtime.sendMessage(message).catch(() => {});
}

export function watchSubmissions(onCaptured: () => void) {
  const handle = (origin: Element | null) => {
    if (!origin) return;
    report(origin);
    onCaptured();
  };
  document.addEventListener('submit', (e) => handle(e.target as Element), true);
  document.addEventListener(
    'click',
    (e) => {
      const target = (e.target as Element | null)?.closest(SUBMIT_SELECTOR);
      if (target && isSubmitControl(target) && scopeOf(target).some((i) => isPassword(i) && i.value)) handle(target);
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      const input = e.target as HTMLInputElement;
      if (e.key === 'Enter' && input instanceof HTMLInputElement && (isPassword(input) || isUsername(input))) handle(input);
    },
    true,
  );
}
