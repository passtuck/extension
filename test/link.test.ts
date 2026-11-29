import { describe, expect, it } from 'vitest';
import { generateKeyPair, importPrivateKey, seal, unseal, utf8Encoder } from '../../app/src/core/index.js';
import { isLinkRequest, isLinkResponse, LINK_RESPONSE, linkAad, linkHash, parseLinkHash } from '../../app/src/extensionLink';

describe('extension link protocol', () => {
  it('round-trips the request through the URL hash', async () => {
    const { publicKey } = await generateKeyPair();
    const state = 'abcdefghijklmnopqrstuvwxyz012345';
    const parsed = parseLinkHash(linkHash({ state, publicKey }));
    expect(parsed).toEqual({ type: 'passtuck:link-request', state, publicKey });
    expect(isLinkRequest(parsed)).toBe(true);
  });

  it('rejects malformed requests and responses', () => {
    expect(parseLinkHash('#extension-link=short&key=x')).toBeNull();
    expect(isLinkResponse({ type: LINK_RESPONSE, state: 'abcdefghijklmnopqrstuvwxyz', sealed: 1 })).toBe(false);
    expect(isLinkResponse({ type: LINK_RESPONSE, state: 'abcdefghijklmnopqrstuvwxyz', cancelled: true })).toBe(true);
  });

  it('only the extension key opens the payload, and only for its state', async () => {
    const pair = await generateKeyPair();
    const state = 'abcdefghijklmnopqrstuvwxyz012345';
    const sealed = await seal(pair.publicKey, utf8Encoder.encode('{"token":"t"}'), linkAad(state));
    const key = await importPrivateKey(pair.privateKeyPkcs8);
    expect(new TextDecoder().decode(await unseal(key, sealed, linkAad(state)))).toBe('{"token":"t"}');
    await expect(unseal(key, sealed, linkAad('zyxwvutsrqponmlkjihgfedcba'))).rejects.toThrow();
  });
});
