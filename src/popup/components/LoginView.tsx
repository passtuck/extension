import { useEffect, useState, type FormEvent } from 'react';
import { errorMessage } from '../../../../app/src/api';
import { Wordmark } from '../../../../app/src/components/Brand';
import { Icon } from '../../../../app/src/components/Icon';
import { ext } from '../../shared/browser';
import type { BackgroundRequest } from '../../shared/messages';
import { s } from '../../shared/strings';
import { loadPrefs, serverOrigin } from '../../vault/session';

export function LoginView() {
  const [server, setServer] = useState('');
  const [editing, setEditing] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'waiting'>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPrefs().then((p) => setServer(p.server));
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const request: BackgroundRequest = { type: 'link-start', server: serverOrigin(server) };
      setPhase('waiting');
      if ((await ext.runtime.sendMessage(request)) !== true) throw new Error(s('linkFailed'));
    } catch (err) {
      setPhase('idle');
      setError(err instanceof Error && err.message === s('linkFailed') ? err.message : errorMessage(err));
    }
  }

  return (
    <form className="login" onSubmit={submit}>
      <div className="login__brand">
        <Wordmark height={44} title="Passtuck" />
      </div>
      <p className="login__lead">{phase === 'waiting' ? s('linkWaiting') : s('signInText')}</p>
      {editing ? (
        <label className="login__field">
          {s('server')}
          <input type="url" required autoFocus value={server} onChange={(e) => setServer(e.target.value)} />
        </label>
      ) : (
        <div className="login__server">
          <Icon name="server" size={14} />
          <span className="login__server-url">{server}</span>
          <button type="button" className="link" onClick={() => setEditing(true)}>
            {s('changeServer')}
          </button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      <button className="primary login__submit" disabled={phase === 'waiting' || !server}>
        <Icon name="external" size={16} />
        {s('signIn')}
      </button>
    </form>
  );
}
