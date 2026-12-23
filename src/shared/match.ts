export function hostOf(url: string): string | null {
  if (!url.trim()) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.hostname.toLowerCase().replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

const SECOND_LEVEL = new Set(['co', 'com', 'org', 'net', 'gov', 'edu', 'ac', 'in', 'kiev', 'kyiv']);

const SHARED_SUFFIX = /^(?:[^.]+|(?:com|org|net|edu|gov)\.[a-z]{2}|(?:co|ac)\.(?:uk|jp|kr|nz|za|il|in|id|th|ua|at|ke|tz|ug|zw|cr|hu|ve)|(?:in|kiev|kyiv)\.ua)$/;

export const hostMatches = (itemHost: string | null, pageHost: string | null): boolean =>
  !!itemHost && !!pageHost && (pageHost === itemHost || (!SHARED_SUFFIX.test(itemHost) && pageHost.endsWith('.' + itemHost)));

export function siteOf(host: string): string {
  if (/^\d+(\.\d+){3}$/.test(host) || !host.includes('.')) return host;
  const labels = host.split('.');
  const take = labels.length > 2 && labels.at(-1)!.length === 2 && SECOND_LEVEL.has(labels.at(-2)!) ? 3 : 2;
  return labels.slice(-take).join('.');
}
