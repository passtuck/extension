const uk = {
  server: 'Сервер',
  passwordLabel: 'Пароль',
  signIn: 'Увійти через веб-версію',
  signInText: 'Вхід відбувається у веб-версії Passtuck. Якщо ви вже увійшли там, достатньо підтвердити.',
  linkWaiting: 'Підтвердьте вхід у вкладці веб-версії.',
  linkFailed: 'Не вдалося відкрити веб-версію. Перевірте адресу сервера.',
  changeServer: 'Змінити',
  lock: 'Заблокувати',
  search: 'Пошук записів',
  forSite: 'Для цього сайту',
  all: 'Усі записи',
  nothingForSite: 'Немає записів для {host}',
  nothing: 'Нічого не знайдено',
  fill: 'Заповнити',
  copy: 'Копіювати пароль',
  copied: 'Пароль скопійовано',
  noFields: 'На сторінці не знайдено полів для входу',
  wrongSite: 'Сторінка змінилась. Відкрийте розширення ще раз.',
  loading: 'Завантаження…',
  insecureServer: 'Сервер має працювати через https:// (http:// дозволено лише для localhost).',
  locked: 'Сховище заблоковано',
  lockedText: 'Натисніть значок Passtuck на панелі браузера, щоб увійти.',
  open: 'Відкрити Passtuck',
  noItemsHere: 'Для цього сайту записів немає',
  failed: 'Не вдалося заповнити',
  reloadPage: 'Оновіть сторінку й спробуйте ще раз.',
  openWeb: 'Відкрити веб-версію',
  allTypes: 'Усі',
  allFolders: 'Усі папки',
  fillOn: 'Заповнити на {host}',
  copiedLabel: 'Скопійовано: {label}',
  empty: 'У сховищі ще немає записів',
};

const en: typeof uk = {
  server: 'Server',
  passwordLabel: 'Password',
  signIn: 'Sign in with the web app',
  signInText: 'You sign in through the Passtuck web app. If you are already signed in there, just confirm.',
  linkWaiting: 'Confirm the sign-in in the web app tab.',
  linkFailed: 'Could not open the web app. Check the server address.',
  changeServer: 'Change',
  lock: 'Lock',
  search: 'Search items',
  forSite: 'For this site',
  all: 'All items',
  nothingForSite: 'No items for {host}',
  nothing: 'Nothing found',
  fill: 'Fill',
  copy: 'Copy password',
  copied: 'Password copied',
  noFields: 'No login fields found on this page',
  wrongSite: 'The page changed. Open the extension again.',
  loading: 'Loading…',
  insecureServer: 'The server must use https:// (http:// is allowed only for localhost).',
  locked: 'Vault is locked',
  lockedText: 'Click the Passtuck icon in the browser toolbar to sign in.',
  open: 'Open Passtuck',
  noItemsHere: 'No items for this site',
  failed: 'Could not fill',
  reloadPage: 'Reload the page and try again.',
  openWeb: 'Open the web app',
  allTypes: 'All',
  allFolders: 'All folders',
  fillOn: 'Fill on {host}',
  copiedLabel: 'Copied: {label}',
  empty: 'Your vault has no items yet',
};

const browserLang = (navigator.languages ?? [navigator.language]).map((l) => l.toLowerCase().split('-')[0]).find((l) => l === 'uk' || l === 'en');
let dict = browserLang === 'uk' ? uk : en;

export function setStringsLocale(locale: string | null | undefined) {
  if (locale === 'uk') dict = uk;
  else if (locale === 'en') dict = en;
}

export function s(key: keyof typeof uk, params: Record<string, string> = {}): string {
  return dict[key].replace(/\{(\w+)\}/g, (_, k: string) => params[k] ?? '');
}
