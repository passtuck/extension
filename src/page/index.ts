import { fromB64Url, PASSKEY_ALG, toB64Url, type PasskeyAssertion, type PasskeyRegistration } from '../../../app/src/core/passkey';
import { PAGE_CHANNEL, sameOriginFrame, type FromPage, type PageAnswer, type PasskeyRequest, type ToPage } from '../shared/passkeys';

const READY_TIMEOUT_MS = 5000;

type Pending = { resolve: (answer: PageAnswer) => void; message: FromPage };
type Without<T> = T extends unknown ? Omit<T, 'channel' | 'to' | 'id'> : never;

function install() {
  const container = navigator.credentials;
  const nativeCreate = container.create.bind(container);
  const nativeGet = container.get.bind(container);
  const pending = new Map<string, Pending>();
  let ready = false;

  const post = (message: FromPage) => window.postMessage(message, location.origin);

  window.addEventListener('message', (e: MessageEvent<ToPage>) => {
    const m = e.data;
    if (e.source !== window || e.origin !== location.origin || m?.channel !== PAGE_CHANNEL || m.to !== 'page') return;
    if (m.type === 'ready') {
      if (ready) return;
      ready = true;
      for (const p of pending.values()) post(p.message);
      return;
    }
    const waiting = pending.get(m.id);
    pending.delete(m.id);
    waiting?.resolve(m.answer);
  });

  function ask(body: Without<FromPage>, signal?: AbortSignal | null): Promise<PageAnswer> {
    const id = crypto.randomUUID();
    const message = { channel: PAGE_CHANNEL, to: 'extension', id, ...body } as FromPage;
    return new Promise((resolve, reject) => {
      const abort = () => {
        if (!pending.delete(id)) return;
        post({ channel: PAGE_CHANNEL, to: 'extension', id, type: 'cancel' });
        reject(signal!.reason);
      };
      const done = (answer: PageAnswer) => {
        signal?.removeEventListener('abort', abort);
        resolve(answer);
      };
      pending.set(id, { resolve: done, message });
      signal?.addEventListener('abort', abort, { once: true });
      if (ready) post(message);
      else
        setTimeout(() => {
          if (!ready && pending.delete(id)) done({ type: 'native' });
        }, READY_TIMEOUT_MS);
    });
  }

  const encode = (source: BufferSource) =>
    toB64Url(ArrayBuffer.isView(source) ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength) : new Uint8Array(source));
  const decode = (value: string) => fromB64Url(value).slice().buffer as ArrayBuffer;
  const ids = (list?: PublicKeyCredentialDescriptor[]) => (list ?? []).map((c) => encode(c.id));

  function build<T extends object>(proto: T, values: Record<string, unknown>): T {
    const target = Object.create(proto) as T;
    for (const [key, value] of Object.entries(values)) Object.defineProperty(target, key, { value, enumerable: typeof value !== 'function' });
    return target;
  }

  function credential(id: string, response: object, json: Record<string, unknown>, extensions: AuthenticationExtensionsClientOutputs) {
    return build(PublicKeyCredential.prototype, {
      id,
      rawId: decode(id),
      type: 'public-key',
      authenticatorAttachment: 'platform',
      response,
      getClientExtensionResults: () => extensions,
      toJSON: () => ({ id, rawId: id, type: 'public-key', authenticatorAttachment: 'platform', response: json, clientExtensionResults: extensions }),
    });
  }

  function registered(r: PasskeyRegistration, wantsProps: boolean) {
    const response = build(AuthenticatorAttestationResponse.prototype, {
      clientDataJSON: decode(r.clientDataJSON),
      attestationObject: decode(r.attestationObject),
      getAuthenticatorData: () => decode(r.authenticatorData),
      getPublicKey: () => decode(r.publicKey),
      getPublicKeyAlgorithm: () => PASSKEY_ALG,
      getTransports: () => ['internal'],
    });
    const { id: _, ...json } = r;
    return credential(r.id, response, { ...json, publicKeyAlgorithm: PASSKEY_ALG, transports: ['internal'] }, wantsProps ? { credProps: { rk: true } } : {});
  }

  function asserted(a: PasskeyAssertion) {
    const response = build(AuthenticatorAssertionResponse.prototype, {
      clientDataJSON: decode(a.clientDataJSON),
      authenticatorData: decode(a.authenticatorData),
      signature: decode(a.signature),
      userHandle: a.userHandle ? decode(a.userHandle) : null,
    });
    const { id: _, ...json } = a;
    return credential(a.id, response, json, {});
  }

  function creation(options?: CredentialCreationOptions): PasskeyRequest | null {
    const pk = options?.publicKey;
    if (!pk || (options as { mediation?: string }).mediation === 'conditional') return null;
    if (pk.authenticatorSelection?.authenticatorAttachment === 'cross-platform' || pk.attestation === 'enterprise') return null;
    if (pk.pubKeyCredParams.length && !pk.pubKeyCredParams.some((p) => p.type === 'public-key' && p.alg === PASSKEY_ALG)) return null;
    return {
      kind: 'create',
      rpId: pk.rp.id ?? null,
      challenge: encode(pk.challenge),
      userHandle: encode(pk.user.id),
      userName: String(pk.user.name ?? ''),
      displayName: String(pk.user.displayName ?? ''),
      exclude: ids(pk.excludeCredentials),
    };
  }

  function assertion(options?: CredentialRequestOptions): PasskeyRequest | null {
    const pk = options?.publicKey;
    if (!pk || options!.mediation === 'silent') return null;
    return { kind: 'get', rpId: pk.rpId ?? null, challenge: encode(pk.challenge), allow: ids(pk.allowCredentials) };
  }

  const attempt = <T>(read: () => T | null): T | null => {
    try {
      return read();
    } catch {
      return null;
    }
  };

  async function conditional(options: CredentialRequestOptions, request: PasskeyRequest): Promise<Credential | null> {
    const own = new AbortController();
    const native = new AbortController();
    const forward = () => {
      own.abort(options.signal!.reason);
      native.abort(options.signal!.reason);
    };
    options.signal?.addEventListener('abort', forward, { once: true });
    const fromBrowser = nativeGet({ ...options, signal: native.signal });
    const fromVault = ask({ type: 'request', conditional: true, request }, own.signal).then((answer) => (answer.type === 'assertion' ? asserted(answer.value) : fromBrowser));
    fromBrowser.catch(() => {});
    fromVault.catch(() => {});
    try {
      return await Promise.race([fromBrowser, fromVault]);
    } finally {
      options.signal?.removeEventListener('abort', forward);
      own.abort();
      native.abort();
    }
  }

  const denied = () => new DOMException('The operation either timed out or was not allowed.', 'NotAllowedError');

  async function create(options?: CredentialCreationOptions): Promise<Credential | null> {
    const request = options?.signal?.aborted ? null : attempt(() => creation(options));
    if (!request) return nativeCreate(options);
    const answer = await ask({ type: 'request', conditional: false, request }, options!.signal);
    if (answer.type === 'registration') return registered(answer.value, !!options!.publicKey!.extensions?.credProps);
    if (answer.type === 'exists') throw new DOMException('The authenticator was previously registered.', 'InvalidStateError');
    if (answer.type === 'dismissed') throw denied();
    return nativeCreate(options);
  }

  async function get(options?: CredentialRequestOptions): Promise<Credential | null> {
    const request = options?.signal?.aborted ? null : attempt(() => assertion(options));
    if (!request) return nativeGet(options);
    if (options!.mediation === 'conditional') return conditional(options!, request);
    const answer = await ask({ type: 'request', conditional: false, request }, options!.signal);
    if (answer.type === 'assertion') return asserted(answer.value);
    if (answer.type === 'dismissed') throw denied();
    return nativeGet(options);
  }

  Object.defineProperty(container, 'create', { value: create, configurable: true, writable: true });
  Object.defineProperty(container, 'get', { value: get, configurable: true, writable: true });

  const nativePlatform = PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.bind(PublicKeyCredential);
  if (nativePlatform) {
    PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => {
      if (await nativePlatform().catch(() => false)) return true;
      const answer = await ask({ type: 'available' });
      return answer.type === 'available' && answer.value;
    };
  }
}

if (window.isSecureContext && typeof PublicKeyCredential === 'function' && navigator.credentials && sameOriginFrame(window)) install();
