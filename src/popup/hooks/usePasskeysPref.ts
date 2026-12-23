import { useEffect, useState } from 'react';
import { loadPrefs, savePrefs } from '../../vault/session';

export function usePasskeysPref() {
  const [on, setOn] = useState(true);

  useEffect(() => {
    void loadPrefs().then((prefs) => setOn(prefs.passkeys !== false));
  }, []);

  const toggle = () => {
    void savePrefs({ passkeys: !on }).then(() => setOn(!on));
  };

  return { on, toggle };
}
