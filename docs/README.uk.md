<p align="center">
  <img src="assets/banner.png" alt="Passtuck на телефоні та в браузері" width="100%">
</p>

<p align="center">
  <b>Менеджер паролів для команд із наскрізним шифруванням.</b><br>
  У цьому репозиторії — розширення браузера для Chrome і Firefox.
</p>

<p align="center">
  <a href="../LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-8b74e8" alt="Ліцензія: AGPL-3.0"></a>
  <a href="https://www.bestpractices.dev/projects/18619"><img src="https://www.bestpractices.dev/projects/18619/badge" alt="OpenSSF Best Practices"></a>
  <img src="https://img.shields.io/badge/manifest-v3-8b74e8" alt="Manifest V3">
  <img src="https://img.shields.io/badge/version-1.0.7-8b74e8" alt="Версія 1.0.7">
</p>

<p align="center">
  <a href="../README.md">English</a> · <b>Українська</b>
</p>

<p align="center">
  📖 <a href="https://docs.passtuck.com/apps/extension.html"><b>Документація</b></a>
</p>

---

## Про розширення

Розширення підставляє логіни зі сховища Passtuck, пропонує зберегти новий пароль під час входу, генерує надійні паролі й зчитує QR-коди TOTP зі сторінки.

- Дані розшифровуються всередині розширення; вебсторінки не бачать сховища.
- Автозаповнення працює лише на сайті із запису, лише після вашого кліку, а на `http://` — тільки для записів з адресою `http://`.
- Розширення під’єднується до акаунта з вебзастосунку одноразовим обміном ключами; майстер-пароль у нього не вводиться.

## Збірка

Розширення використовує криптографію вебклієнта, тож клонуйте обидва репозиторії поруч:

```bash
git clone https://github.com/passtuck/app.git
git clone https://github.com/passtuck/extension.git
cd app && npm install && cd ../extension
npm install
npm run build
```

Потім завантажте `dist/`:

- **Chrome**: відкрийте `chrome://extensions`, увімкніть режим розробника, натисніть **Load unpacked** і виберіть `dist/`.
- **Firefox**: відкрийте `about:debugging#/runtime/this-firefox`, натисніть **Load Temporary Add-on** і виберіть `dist/manifest.json`.

| Команда | Що робить |
|---|---|
| `npm run build` | Перевірка типів і збірка в `dist/` |
| `npm run package` | Збірка й архів `passtuck.zip` для магазинів |
| `npm test` | Юніт-тести: пошук полів, автозаповнення, збіг сайтів |
| `npm run typecheck` | Перевірка TypeScript |

## Структура

```
src/
├── background/   Service worker: сеанс, запити автозаповнення, під’єднання акаунта
├── content/      Меню на сторінці, автозаповнення, збереження, вибір QR
├── popup/        Інтерфейс спливного вікна
├── vault/        Завантаження й розшифрування записів
└── shared/       Повідомлення, збіг сайтів, пошук полів
test/             Юніт-тести
```

## Репозиторії

| Репозиторій | Що це |
|---|---|
| [backend-go](https://github.com/passtuck/backend-go) | API-сервер на Go і PostgreSQL |
| [app](https://github.com/passtuck/app) | Вебклієнт і вся криптографія на боці клієнта |
| [extension](https://github.com/passtuck/extension) | Розширення браузера для Chrome і Firefox |
| [download](https://github.com/passtuck/download) | Десктопний застосунок для Windows, macOS і Linux |

## Участь у розробці

Повідомлення про помилки, ідеї та pull request вітаються. Див. [CONTRIBUTING.uk.md](CONTRIBUTING.uk.md) і [Кодекс поведінки](CODE_OF_CONDUCT.uk.md).

## Безпека

Не повідомляйте про вразливості в публічних issues. Як повідомити приватно — у [SECURITY.uk.md](SECURITY.uk.md).

## Ліцензія

Copyright © 2026 Passtuck.

Passtuck поширюється за ліцензією [GNU Affero General Public License v3.0](../LICENSE). Його можна використовувати, вивчати, змінювати й поширювати, зокрема запускати як сервіс. Якщо ви надаєте змінену версію іншим людям через мережу, ви маєте запропонувати їм її вихідний код на тих самих умовах. Юридично чинним є англійський текст ліцензії.

Назва «Passtuck» і логотип — торговельні марки проєкту, ліцензія на код на них не поширюється. Публічний форк або сервіс має називатися інакше.
