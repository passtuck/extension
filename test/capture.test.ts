import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const sent: Record<string, unknown>[] = [];
vi.stubGlobal('chrome', { runtime: { getURL: (p: string) => p, sendMessage: async (m: Record<string, unknown>) => sent.push(m) } });
const { notePasswordFields, rememberFilled, watchSubmissions } = await import('../src/content/capture');

const captures = () => sent.filter((m) => m.type === 'capture').map(({ username, password }) => ({ username, password }));
const of = (type: string) => sent.filter((m) => m.type === type);

const onCaptured = vi.fn();
beforeAll(() => {
  watchSubmissions(onCaptured);
  document.addEventListener('submit', (e) => e.preventDefault());
});
beforeEach(() => {
  sent.length = 0;
  onCaptured.mockClear();
});

function form(html: string) {
  document.body.innerHTML = `<form>${html}</form>`;
  return document.querySelector('form')!;
}

describe('capturing submitted logins', () => {
  it('captures a registration with a confirm field', () => {
    const f = form(`<input type="email" name="email" value="max@example.com"><input type="password" value="N3w-pass!"><input type="password" value="N3w-pass!"><button>Create account</button>`);
    f.querySelector('button')!.click();
    expect(captures()).toEqual([{ username: 'max@example.com', password: 'N3w-pass!' }]);
    expect(onCaptured).toHaveBeenCalled();
  });

  it('ignores the show-password toggle', () => {
    const f = form(`<input name="login" value="max"><input type="password" value="secret-1"><button type="button" aria-label="Show">👁</button>`);
    f.querySelector('button')!.click();
    expect(sent).toEqual([]);
  });

  it('skips credentials Passtuck filled itself', () => {
    rememberFilled({ username: 'max', password: 'from-vault', code: '' });
    const f = form(`<input name="login" value="max"><input type="password" value="from-vault"><button type="submit">Sign in</button>`);
    f.querySelector('button')!.click();
    expect(sent).toEqual([]);
  });

  it('ignores forms without a password', () => {
    const f = form(`<input name="q" value="cats"><button type="submit">Search</button>`);
    f.querySelector('button')!.click();
    expect(sent).toEqual([]);
  });
});

function page(html: string) {
  document.body.innerHTML = html;
  return document.body;
}

describe('submission detection', () => {
  it('captures a type=button sign-in without a form', () => {
    page(`<div><input type="email" value="max@example.com"><input type="password" value="pw-1"><button type="button">Sign in</button></div>`);
    document.querySelector('button')!.click();
    expect(captures()).toEqual([{ username: 'max@example.com', password: 'pw-1' }]);
  });

  it('understands non-English buttons', () => {
    page(`<div><input name="benutzer" value="max"><input type="password" value="pw-2"><div role="button">Anmelden</div></div>`);
    (document.querySelector('[role="button"]') as HTMLElement).click();
    expect(captures()).toEqual([{ username: 'max', password: 'pw-2' }]);
  });

  it('captures a password revealed with the eye toggle', () => {
    const f = form(`<input name="login" value="max"><input type="password" value="pw-3"><button type="submit">Log in</button>`);
    notePasswordFields();
    f.querySelector<HTMLInputElement>('input[type="password"]')!.type = 'text';
    f.querySelector('button')!.click();
    expect(captures()).toEqual([{ username: 'max', password: 'pw-3' }]);
  });

  it('saves the new password on a change-password form', () => {
    const f = form(`<input type="password" value="old-pw"><input type="password" value="new-pw"><input type="password" value="new-pw"><button>Save</button>`);
    f.querySelector('button')!.click();
    expect(captures()).toEqual([{ username: '', password: 'new-pw' }]);
  });

  it('captures on Enter in an unhinted field', () => {
    const p = page(`<div><input name="acct" value="12345"><input type="password" value="pw-4"></div>`);
    p.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(captures()).toEqual([{ username: '12345', password: 'pw-4' }]);
  });

  it('finds password fields inside shadow DOM', () => {
    const host = page('<div id="host"></div>').querySelector('#host')!;
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<input type="email" value="max@example.com"><input type="password" value="pw-5"><button type="button">Continue</button>`;
    root.querySelector('button')!.click();
    expect(captures()).toEqual([{ username: 'max@example.com', password: 'pw-5' }]);
  });

  it('ignores PIN fields', () => {
    const f = form(`<input type="password" name="pin" value="1234"><button type="submit">Continue</button>`);
    f.querySelector('button')!.click();
    expect(captures()).toEqual([]);
  });

  it('ignores Sign in with Google', () => {
    const f = form(`<input name="login" value="max"><input type="password" value="pw-6"><button type="button">Sign in with Google</button>`);
    f.querySelector('button')!.click();
    expect(captures()).toEqual([]);
  });
});

describe('choosing the username', () => {
  it('remembers the email on the first step of a two-step login', () => {
    const f = form(`<input type="email" name="identifier" value="max@example.com"><button type="button">Next</button>`);
    f.querySelector('button')!.click();
    expect(of('identifier')).toEqual([{ type: 'identifier', username: 'max@example.com' }]);
    expect(captures()).toEqual([]);
  });

  it('reads a hidden username on the password step', () => {
    const f = form(`<input type="hidden" name="username" value="max@example.com"><input type="password" value="pw-7"><button type="submit">Sign in</button>`);
    f.querySelector('button')!.click();
    expect(captures()).toEqual([{ username: 'max@example.com', password: 'pw-7' }]);
  });

  it('reads a read-only email shown on the password step', () => {
    const f = form(`<input type="email" readonly value="max@example.com"><input type="password" value="pw-8"><button type="submit">Sign in</button>`);
    f.querySelector('button')!.click();
    expect(captures()).toEqual([{ username: 'max@example.com', password: 'pw-8' }]);
  });

  it('finds an email placed after the password', () => {
    const f = form(`<input name="first_name" value="Max"><input type="password" value="pw-9"><input type="email" value="max@example.com"><button>Create account</button>`);
    f.querySelector('button')!.click();
    expect(captures()).toEqual([{ username: 'max@example.com', password: 'pw-9' }]);
  });

  it('does not take a first name as the username', () => {
    const f = form(`<input name="first_name" value="Max"><input type="password" value="pw-10"><button>Create account</button>`);
    f.querySelector('button')!.click();
    expect(captures()).toEqual([{ username: '', password: 'pw-10' }]);
  });
});
