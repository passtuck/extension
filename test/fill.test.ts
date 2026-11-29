import { beforeEach, describe, expect, it } from 'vitest';
import { fillCredentials } from '../src/content/fill';
import { isLoginField, isOneTimeCode, isUsername } from '../src/shared/fields';

const creds = { username: 'max@example.com', password: 'hunter2', code: '123456' };
const inputs = () => [...document.querySelectorAll('input')];
const values = () => inputs().map((i) => i.value);

beforeEach(() => {
  window.happyDOM.setURL('https://github.com/login');
  HTMLElement.prototype.getBoundingClientRect = function () {
    return { width: 200, height: 32, top: 0, left: 0, right: 200, bottom: 32, x: 0, y: 0, toJSON() {} } as DOMRect;
  };
});

describe('field detection', () => {
  it('recognizes common one-time code fields', () => {
    document.body.innerHTML = `
      <input id="app_totp" name="app_otp" autocomplete="one-time-code">
      <input name="verification_code">
      <input type="number" placeholder="Authentication code">
      <label for="c">Код підтвердження</label><input id="c">
      <input name="zipcode">
      <input name="promo_code">`;
    expect(inputs().map(isOneTimeCode)).toEqual([true, true, true, true, false, false]);
  });

  it('does not treat code fields as usernames', () => {
    document.body.innerHTML = `<input name="login"><input type="email"><input name="otp_login_code">`;
    expect(inputs().map(isUsername)).toEqual([true, true, false]);
    expect(inputs().every(isLoginField)).toBe(true);
  });
});

describe('filling', () => {
  it('fills login, password and code on one form', () => {
    document.body.innerHTML = `<form><input name="login"><input type="password"><input name="otp"></form>`;
    expect(fillCredentials('github.com', creds)).toEqual({ ok: true, filled: 3 });
    expect(values()).toEqual(['max@example.com', 'hunter2', '123456']);
  });

  it('fills a separate 2FA step', () => {
    document.body.innerHTML = `<form><input id="app_totp" autocomplete="one-time-code"></form>`;
    expect(fillCredentials('github.com', creds)).toEqual({ ok: true, filled: 1 });
    expect(values()).toEqual(['123456']);
  });

  it('spreads the code over split digit cells', () => {
    document.body.innerHTML = `<form>${'<input maxlength="1" inputmode="numeric">'.repeat(6)}</form>`;
    expect(fillCredentials('github.com', creds).filled).toBe(6);
    expect(values().join('')).toBe('123456');
  });

  it('refuses to fill another site', () => {
    document.body.innerHTML = `<input name="login"><input type="password">`;
    expect(fillCredentials('gitlab.com', creds)).toEqual({ ok: false, filled: 0 });
    expect(values()).toEqual(['', '']);
  });
});
