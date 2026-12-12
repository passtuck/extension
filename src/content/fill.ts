import { hostMatches } from '../shared/match';
import { isDigitCell, isEditable, isNewPassword, isOneTimeCode, isPassword, isTextual, isUsername, visibleRect } from '../shared/fields';
import type { Credentials, FillResult } from '../shared/messages';

const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;

export function typeInto(input: HTMLInputElement, value: string) {
  input.focus();
  valueSetter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

export function fillNewPassword(input: HTMLInputElement, password: string): number {
  const root = input.form ?? document;
  const targets = [...root.querySelectorAll('input')].filter((i) => isPassword(i) && isEditable(i) && (i === input || isNewPassword(i)));
  targets.forEach((i) => typeInto(i, password));
  return targets.length;
}

export function fillCredentials(itemHost: string, { username, password, code, insecure }: Credentials): FillResult {
  const pageHost = location.hostname.toLowerCase().replace(/^www\./, '');
  const allowed = location.protocol === 'https:' || (insecure && location.protocol === 'http:');
  if (!allowed || !hostMatches(itemHost, pageHost)) return { ok: false, filled: 0 };

  const inputs = [...document.querySelectorAll('input')].filter((i) => isEditable(i) && visibleRect(i));
  const used = new Set<HTMLInputElement>();
  const put = (input: HTMLInputElement | undefined, value: string) => {
    if (!input || !value || used.has(input)) return;
    typeInto(input, value);
    used.add(input);
  };

  const passwordField = inputs.find(isPassword);
  if (passwordField) {
    put(passwordField, password);
    const scope = passwordField.form ? inputs.filter((i) => i.form === passwordField.form) : inputs;
    const before = scope.slice(0, scope.indexOf(passwordField)).filter((i) => isTextual(i) && !isOneTimeCode(i));
    put(before.find(isUsername) ?? before.at(-1), username);
  } else {
    put(inputs.find(isUsername), username);
  }
  const codeFields = inputs.filter((i) => isOneTimeCode(i) && !used.has(i));
  if (code && codeFields.length >= code.length && codeFields.slice(0, code.length).every(isDigitCell)) {
    [...code].forEach((digit, i) => put(codeFields[i], digit));
  } else {
    put(codeFields[0], code);
  }
  return { ok: true, filled: used.size };
}
