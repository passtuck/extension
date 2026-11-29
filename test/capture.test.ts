import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const sent: unknown[] = [];
vi.stubGlobal('chrome', { runtime: { sendMessage: async (m: unknown) => sent.push(m) } });
const { rememberFilled, watchSubmissions } = await import('../src/content/capture');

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
    expect(sent).toEqual([{ type: 'capture', username: 'max@example.com', password: 'N3w-pass!' }]);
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
