export interface FillResult {
  ok: boolean;
  filled: number;
}

export function fillPage(itemHost: string, username: string, password: string, code: string): FillResult {
  const here = location.hostname.toLowerCase().replace(/^www\./, '');
  if (location.protocol !== 'https:' && location.protocol !== 'http:') return { ok: false, filled: 0 };
  if (here !== itemHost && !here.endsWith('.' + itemHost)) return { ok: false, filled: 0 };

  const visible = (el: HTMLElement) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const textual = (el: HTMLInputElement) => ['text', 'email', 'tel', ''].includes(el.getAttribute('type')?.toLowerCase() ?? '');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  const used = new Set<HTMLInputElement>();
  const put = (el: HTMLInputElement | undefined, value: string) => {
    if (!el || !value || used.has(el)) return;
    el.focus();
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    used.add(el);
  };

  const inputs = [...document.querySelectorAll('input')].filter((i) => !i.disabled && !i.readOnly && visible(i));
  const pw = inputs.find((i) => i.type === 'password');
  const scope = pw?.form ? inputs.filter((i) => i.form === pw.form) : inputs;
  const isUser = (i: HTMLInputElement) => /username|email/.test(i.autocomplete) || i.type === 'email' || /user|login|email|mail/i.test(i.name + ' ' + i.id);
  const isOtp = (i: HTMLInputElement) => i.autocomplete === 'one-time-code' || /otp|totp|2fa|mfa|one.?time|verification/i.test(i.name + ' ' + i.id);

  if (pw) {
    put(pw, password);
    const before = scope.slice(0, scope.indexOf(pw)).filter((i) => textual(i) && !isOtp(i));
    put(before.find(isUser) ?? before.at(-1), username);
  } else {
    put(inputs.find((i) => textual(i) && isUser(i) && !isOtp(i)), username);
  }
  put(inputs.find((i) => textual(i) && isOtp(i)), code);
  return { ok: true, filled: used.size };
}
