<p align="center">
  <img src="docs/assets/banner.png" alt="Passtuck on a phone and in the browser" width="100%">
</p>

<p align="center">
  <b>End-to-end encrypted password manager for teams.</b><br>
  This repository contains the browser extension for Chrome and Firefox.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-8b74e8" alt="License: AGPL-3.0"></a>
  <a href="https://www.bestpractices.dev/projects/18619"><img src="https://www.bestpractices.dev/projects/18619/badge" alt="OpenSSF Best Practices"></a>
  <img src="https://img.shields.io/badge/manifest-v3-8b74e8" alt="Manifest V3">
  <img src="https://img.shields.io/badge/version-1.0.8-8b74e8" alt="Version 1.0.8">
</p>

<p align="center">
  <b>English</b> · <a href="docs/README.uk.md">Українська</a>
</p>

<p align="center">
  📖 <a href="https://docs.passtuck.com/en/apps/extension.html"><b>Documentation</b></a>
</p>

---

## About

The extension fills logins from your Passtuck vault, saves new passwords as you sign in, generates strong passwords and reads TOTP QR codes from the page.

- Credentials are decrypted inside the extension; web pages never see the vault.
- Autofill only works on the site saved in the entry, needs a click from you and, on plain `http://`, only fills entries saved with an `http://` address.
- The extension is linked to your account from the web app with a one-time key exchange; your master password is never typed into it.

## Build

The extension shares its cryptography with the web client, so clone both repositories next to each other:

```bash
git clone https://github.com/passtuck/app.git
git clone https://github.com/passtuck/extension.git
cd app && npm install && cd ../extension
npm install
npm run build
```

Then load `dist/`:

- **Chrome**: open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and pick `dist/`.
- **Firefox**: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and pick `dist/manifest.json`.

| Command | What it does |
|---|---|
| `npm run build` | Type-check and build into `dist/` |
| `npm run package` | Build and pack `passtuck.zip` for the stores |
| `npm test` | Unit tests: field detection, autofill, site matching |
| `npm run typecheck` | TypeScript check |

## Project structure

```
src/
├── background/   Service worker: session, autofill requests, account linking
├── content/      In-page menu, autofill, save prompt, QR selection
├── popup/        Popup UI
├── vault/        Loading and decrypting entries
└── shared/       Messages, site matching, field detection
test/             Unit tests
```

## Repositories

| Repository | What it is |
|---|---|
| [backend-go](https://github.com/passtuck/backend-go) | API server in Go and PostgreSQL |
| [app](https://github.com/passtuck/app) | Web client and all client-side cryptography |
| [extension](https://github.com/passtuck/extension) | Browser extension for Chrome and Firefox |
| [download](https://github.com/passtuck/download) | Desktop app for Windows, macOS and Linux |

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](docs/CONTRIBUTING.md) and the [Code of Conduct](docs/CODE_OF_CONDUCT.md).

## Security

Please do not report vulnerabilities in public issues. See [SECURITY.md](docs/SECURITY.md) for how to report them privately.

## License

Copyright © 2026 Passtuck.

Passtuck is licensed under the [GNU Affero General Public License v3.0](LICENSE). You may use, study, change and share it, including running it as a service. If you run a modified version for other people over a network, you must offer them its source code under the same license.

"Passtuck" and the Passtuck logo are trademarks of the project and are not covered by the code license. A public fork or hosted service needs its own name.
