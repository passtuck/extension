const TEXTUAL = ['text', 'email', 'tel', ''];

const hint = (input: HTMLInputElement) => `${input.name} ${input.id}`;

export const isTextual = (input: HTMLInputElement) => TEXTUAL.includes(input.getAttribute('type')?.toLowerCase() ?? '');

export const isPassword = (input: HTMLInputElement) => input.type === 'password';

export const isUsername = (input: HTMLInputElement) =>
  isTextual(input) && (/username|email/.test(input.autocomplete) || input.type === 'email' || /user|login|email|mail/i.test(hint(input)));

export const isOneTimeCode = (input: HTMLInputElement) =>
  isTextual(input) && (input.autocomplete === 'one-time-code' || /otp|totp|2fa|mfa|one.?time|verification/i.test(hint(input)));

export const isEditable = (input: HTMLInputElement) => !input.disabled && !input.readOnly;

export const isLoginField = (input: HTMLInputElement) => isEditable(input) && (isPassword(input) || isUsername(input) || isOneTimeCode(input));

export function visibleRect(input: HTMLInputElement): DOMRect | null {
  if (!input.isConnected) return null;
  const rect = input.getBoundingClientRect();
  if (rect.width < 60 || rect.height < 16) return null;
  return getComputedStyle(input).visibility === 'hidden' ? null : rect;
}
