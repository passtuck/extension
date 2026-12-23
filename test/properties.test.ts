import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/shared/browser', () => ({ ext: { storage: { local: {}, session: {} }, i18n: { getUILanguage: () => 'en' } } }));

import { hostMatches, hostOf, siteOf } from '../src/shared/match';
import { serverOrigin } from '../src/vault/session';

const opts = { numRuns: Number(process.env.PROPERTY_RUNS ?? 300) };
const label = fc.stringMatching(/^[a-z][a-z0-9]{0,11}$/);
const zones = new Set(['com', 'org', 'net', 'edu', 'gov', 'co', 'ac', 'in', 'kiev', 'kyiv']);
const domain = fc.tuple(label.filter((l) => !zones.has(l)), fc.constantFrom('com', 'org', 'io', 'ua', 'co.uk', 'com.ua')).map(([a, b]) => `${a}.${b}`);

describe('site matching on random input', () => {
  it('never throws and returns a clean host or null', () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.webUrl(), fc.string({ unit: 'binary' })), (raw) => {
        const host = hostOf(raw);
        if (host !== null) {
          expect(host).toBe(host.toLowerCase());
          expect(host).not.toMatch(/[/?#@\s]/);
        }
      }),
      opts,
    );
  });

  it('accepts only http and https', () => {
    fc.assert(
      fc.property(fc.constantFrom('ftp', 'file', 'javascript', 'data', 'chrome', 'ws'), domain, (scheme, d) => {
        expect(hostOf(`${scheme}://${d}/`)).toBeNull();
      }),
      opts,
    );
  });

  it('offers a login on its own site and subdomains', () => {
    fc.assert(
      fc.property(domain, label, fc.webPath(), (d, sub, path) => {
        const item = hostOf(`https://${d}${path}`);
        expect(hostMatches(item, hostOf(`https://${d}`))).toBe(true);
        expect(hostMatches(item, hostOf(`https://${sub}.${d}`))).toBe(true);
      }),
      opts,
    );
  });

  it('never offers a login on a lookalike site', () => {
    fc.assert(
      fc.property(domain, label, domain, (d, x, evil) => {
        fc.pre(evil !== d && !evil.endsWith(`.${d}`));
        const item = hostOf(d);
        expect(hostMatches(item, hostOf(`https://${x}${d}`))).toBe(false);
        expect(hostMatches(item, hostOf(`https://${d}.${evil}`))).toBe(false);
        expect(hostMatches(item, hostOf(`https://${d}@${evil}/`))).toBe(false);
        expect(hostMatches(item, hostOf(`https://${evil}/${d}`))).toBe(false);
      }),
      opts,
    );
  });

  it('never matches a whole top-level domain', () => {
    fc.assert(
      fc.property(fc.constantFrom('com', 'org', 'io', 'ua', 'co.uk', 'com.ua'), label, (tld, name) => {
        fc.pre(name !== 'www');
        for (const url of [tld, `www.${tld}`, `https://www.${tld}/`]) expect(hostMatches(hostOf(url), `${name}.${tld}`)).toBe(false);
      }),
      opts,
    );
  });

  it('keeps the site part inside the host', () => {
    fc.assert(
      fc.property(domain, fc.array(label, { maxLength: 3 }), (d, subs) => {
        const host = [...subs, d].join('.');
        expect(host === siteOf(host) || host.endsWith(`.${siteOf(host)}`)).toBe(true);
        expect(siteOf(siteOf(host))).toBe(siteOf(host));
      }),
      opts,
    );
  });
});

describe('server address on random input', () => {
  it('returns a secure origin or refuses', () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.webUrl({ validSchemes: ['http', 'https', 'ftp'] })), (raw) => {
        let origin: string;
        try {
          origin = serverOrigin(raw);
        } catch {
          return;
        }
        const url = new URL(origin);
        expect(url.origin).toBe(origin);
        expect(url.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(url.hostname)).toBe(true);
      }),
      opts,
    );
  });
});
