# Changelog

## Unreleased

- Security: an entry whose address is a shared zone, such as `com` or `co.uk`, is no longer offered on other sites in that zone.
- Randomized tests for site matching and server addresses.
- Updated test dependencies with known vulnerabilities.

## 1.0.6

- Setting to turn off the password manager built into the browser.
- Security: credentials are no longer filled on plain `http://` pages unless the entry was saved with an `http://` address.
- The source code is open under AGPL-3.0.

## 1.0.5

- Select a 2FA QR code anywhere on the page with a guided overlay.

## 1.0.3

- Read 2FA codes from QR codes on the page.

## 1.0.2

- Stay signed in until the session is revoked.
- Save passwords from multi-step, scripted and iframe sign-ins, and only after a successful login.
- Always connect to app.passtuck.com.
