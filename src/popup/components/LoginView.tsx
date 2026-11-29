import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, errorMessage } from '../../../../app/src/api';
import { Mark, Wordmark } from '../../../../app/src/components/Brand';
import type { Session } from '../../../../app/src/session';
import { s } from '../../shared/strings';
import { loadPrefs, login } from '../../vault/session';

export function LoginView({ onSignedIn }: { onSignedIn: (session: Session) => void }) {
  const [server, setServer] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [needCode, setNeedCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPrefs().then((p) => {
      setServer(p.server);
      setEmail(p.email);
    });
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      onSignedIn(await login(server, email, password, needCode ? code : undefined));
    } catch (err) {
      if (err instanceof ApiError && err.code === 'totp_required') setNeedCode(true);
      else setError(errorMessage(err));
      if (err instanceof ApiError && err.code === 'invalid_totp') setCode('');
    } finally {
      setBusy(false);
    }
  }

  const back = () => {
    setNeedCode(false);
    setCode('');
  };

  return (
    <form className="login" onSubmit={submit}>
      <div className="login__brand">
        <Mark size={44} />
        <Wordmark height={30} title="Passtuck" />
      </div>
      <p className="login__lead">{needCode ? s('needTotp') : s('signInText')}</p>
      {needCode ? (
        <input
          className="login__code"
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="000000"
          aria-label={s('needTotp')}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
        />
      ) : (
        <>
          <label className="login__field">
            {s('email')}
            <input type="email" required autoComplete="username" autoFocus={!email} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="login__field">
            {s('password')}
            <input type="password" required autoComplete="current-password" autoFocus={!!email} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <label className="login__field">
            {s('server')}
            <input type="url" required value={server} onChange={(e) => setServer(e.target.value)} />
          </label>
        </>
      )}
      {error && <p className="error">{error}</p>}
      <button className="primary login__submit" disabled={busy || (needCode && code.length !== 6)}>
        {busy ? s('signingIn') : s('signIn')}
      </button>
      {needCode && (
        <button type="button" className="link login__back" onClick={back}>
          {s('back')}
        </button>
      )}
    </form>
  );
}
