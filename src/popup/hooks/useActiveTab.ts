import { useEffect, useState } from 'react';
import { ext } from '../../shared/browser';
import { hostOf } from '../../shared/match';

export function useActiveTab() {
  const [tab, setTab] = useState<chrome.tabs.Tab | null>(null);
  useEffect(() => {
    ext.tabs.query({ active: true, currentWindow: true }).then(([t]) => setTab(t ?? null));
  }, []);
  return { tabId: tab?.id ?? null, host: tab?.url ? hostOf(tab.url) : null };
}
