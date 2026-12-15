import { useEffect, useState } from 'react';
import { disableBuiltinPasswords, hasPrivacyAccess, requestPrivacyAccess, restoreBuiltinPasswords } from '../../shared/builtin-passwords';

export function useBuiltinPasswords() {
  const [off, setOff] = useState(false);

  useEffect(() => {
    void hasPrivacyAccess().then(setOff);
  }, []);

  const toggle = () => {
    if (off) {
      void restoreBuiltinPasswords().then(() => setOff(false));
      return;
    }
    void requestPrivacyAccess().then(async (granted) => {
      if (granted) setOff(await disableBuiltinPasswords());
    });
  };

  return { off, toggle };
}
