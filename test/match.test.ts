import { describe, expect, it } from 'vitest';
import { hostMatches, hostOf } from '../src/shared/match';

describe('site matching', () => {
  it('normalizes item urls', () => {
    expect(hostOf('https://www.GitHub.com/login')).toBe('github.com');
    expect(hostOf('github.com')).toBe('github.com');
    expect(hostOf('ftp://files.example.com')).toBeNull();
    expect(hostOf('')).toBeNull();
  });

  it('matches the same site and its subdomains only', () => {
    expect(hostMatches('example.com', 'example.com')).toBe(true);
    expect(hostMatches('example.com', 'login.example.com')).toBe(true);
    expect(hostMatches('example.com', 'evilexample.com')).toBe(false);
    expect(hostMatches('example.com', 'example.com.evil.io')).toBe(false);
    expect(hostMatches('login.example.com', 'example.com')).toBe(false);
    expect(hostMatches(null, 'example.com')).toBe(false);
  });
});
