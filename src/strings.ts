import { getLocale } from '../../app/src/i18n';

const uk = {
  server: 'Сервер',
  email: 'Email',
  password: 'Майстер-пароль',
  totp: 'Код 2FA',
  signIn: 'Увійти',
  signingIn: 'Відкриваємо сховище…',
  lock: 'Заблокувати',
  search: 'Пошук записів',
  forSite: 'Для цього сайту',
  all: 'Усі записи',
  nothingForSite: 'Немає записів для {host}',
  nothing: 'Нічого не знайдено',
  fill: 'Заповнити',
  copy: 'Копіювати пароль',
  copied: 'Пароль скопійовано',
  filled: 'Заповнено',
  noFields: 'На сторінці не знайдено полів для входу',
  wrongSite: 'Сторінка змінилась. Відкрийте розширення ще раз.',
  loading: 'Завантаження…',
  insecureServer: 'Сервер має працювати через https:// (http:// дозволено лише для localhost).',
  permissionDenied: 'Без доступу до сервера розширення не зможе працювати.',
  needTotp: 'Введіть код із застосунку автентифікації',
};

const en: typeof uk = {
  server: 'Server',
  email: 'Email',
  password: 'Master password',
  totp: '2FA code',
  signIn: 'Sign in',
  signingIn: 'Opening the vault…',
  lock: 'Lock',
  search: 'Search items',
  forSite: 'For this site',
  all: 'All items',
  nothingForSite: 'No items for {host}',
  nothing: 'Nothing found',
  fill: 'Fill',
  copy: 'Copy password',
  copied: 'Password copied',
  filled: 'Filled',
  noFields: 'No login fields found on this page',
  wrongSite: 'The page changed. Open the extension again.',
  loading: 'Loading…',
  insecureServer: 'The server must use https:// (http:// is allowed only for localhost).',
  permissionDenied: 'The extension cannot work without access to the server.',
  needTotp: 'Enter the code from your authenticator app',
};

export function s(key: keyof typeof uk, params: Record<string, string> = {}): string {
  const text = (getLocale() === 'uk' ? uk : en)[key];
  return text.replace(/\{(\w+)\}/g, (_, k: string) => params[k] ?? '');
}
