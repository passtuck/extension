const TEXTUAL = ['text', 'email', 'tel', ''];
const OTP_HINT = /otp|totp|2fa|mfa|one.?time|verification|two.?factor|2.?step|authenticat|security.?code|passcode|(^|[^a-z])code([^a-z]|$)|код/i;
const NOT_OTP = /zip|post|promo|coupon|country|phone|captcha|invite|referral|discount/i;
const USER_HINT = /user|login|logon|email|e-mail|mail|account|identifier|benutzer|identifiant|usuario|utente|correo|логін|логин|пошт|почт/i;
const SECRET_NOT_PASSWORD = /pin|cvv|cvc|csc|card|otp|one.?time|verification|security.?code|код/i;

export function hint(input: HTMLInputElement): string {
  const labels = [...(input.labels ?? [])].map((l) => l.textContent ?? '');
  return [input.name, input.id, input.placeholder, input.getAttribute('aria-label') ?? '', ...labels].join(' ');
}

const typeOf = (input: HTMLInputElement) => input.getAttribute('type')?.toLowerCase() ?? '';

export const isTextual = (input: HTMLInputElement) => TEXTUAL.includes(typeOf(input));

const seenPasswords = new WeakSet<HTMLInputElement>();

export function notePasswordField(input: HTMLInputElement) {
  if (input.type === 'password') seenPasswords.add(input);
}

export const isPassword = (input: HTMLInputElement) =>
  input.type === 'password' || seenPasswords.has(input) || /(^|\s)(current|new)-password$/.test(input.autocomplete);

export const isAccountPassword = (input: HTMLInputElement) =>
  isPassword(input) && input.autocomplete !== 'one-time-code' && !input.autocomplete.startsWith('cc-') && !SECRET_NOT_PASSWORD.test(hint(input));

export const isDigitCell = (input: HTMLInputElement) => input.maxLength === 1 && (isTextual(input) || typeOf(input) === 'number');

export function isOneTimeCode(input: HTMLInputElement): boolean {
  if (isPassword(input) || (!isTextual(input) && typeOf(input) !== 'number')) return false;
  if (input.autocomplete === 'one-time-code') return true;
  const text = hint(input);
  return (OTP_HINT.test(text) && !NOT_OTP.test(text)) || (isDigitCell(input) && input.inputMode === 'numeric');
}

export const isUsername = (input: HTMLInputElement) =>
  isTextual(input) && !isPassword(input) && !isOneTimeCode(input) && (/username|email/.test(input.autocomplete) || typeOf(input) === 'email' || USER_HINT.test(hint(input)));

const NEW_PASSWORD_HINT = /new|confirm|repeat|retype|again|signup|sign-up|register|create|нов|повтор|підтвер|регістр/i;

export function isNewPassword(input: HTMLInputElement): boolean {
  if (!isPassword(input)) return false;
  if (input.autocomplete === 'new-password') return true;
  if (input.autocomplete === 'current-password') return false;
  const root = input.form ?? document;
  return root.querySelectorAll('input[type="password"]').length > 1 || NEW_PASSWORD_HINT.test(hint(input));
}

export const isEditable = (input: HTMLInputElement) => !input.disabled && !input.readOnly;

export const isLoginField = (input: HTMLInputElement) => isEditable(input) && (isPassword(input) || isUsername(input) || isOneTimeCode(input));

export function visibleRect(input: HTMLInputElement): DOMRect | null {
  if (!input.isConnected) return null;
  const rect = input.getBoundingClientRect();
  if (rect.width < 16 || rect.height < 16) return null;
  return getComputedStyle(input).visibility === 'hidden' ? null : rect;
}
