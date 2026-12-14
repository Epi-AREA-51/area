# 0006. Server address in the Android client

Date: 2026-12-13

## Status

Accepted, implemented in #36. Builds on [ADR 0003](0003-flutter-for-android.md) (Flutter for Android).

## Context

The subject (p.7) asks that the mobile client lets the user configure the application server's
network address. The APK is built once by Docker Compose and installed on any phone, so the
address cannot be fixed at build time: it is typed in the app.

What the APK does today (`mobile/` on `dev`, 2026-12-13):

- one screen showing "AREA", no network code;
- no `INTERNET` permission in the release manifest, and Android blocks `http://` since API 28,
  so the release APK cannot reach any server ([spike](../tech-selection/frontend.md));
- only `GET /health` exists on the server, answering `{"status": "ok"}`.

The address screen is the first screen of the main flow, before registration, so it must already
meet WCAG AA and exist in French and English (subject p.7).

## Decision

**The address is a base URL.** The user types scheme, host, optional port and optional path, e.g.
`http://192.168.1.10:8080`. The app appends API paths to it (`<base>/health`). A path prefix is
kept, so `http://192.168.1.10:8081/api`, through the web client's nginx, works too.

| Input | Result |
| --- | --- |
| `http://192.168.1.10:8080` | accepted |
| `https://area.example.com/api/` | accepted, stored without the final `/` |
| `192.168.1.10:8080` | rejected: scheme missing. The error says to start with `http://` or `https://` |
| `ftp://…`, a query string, a fragment, no host, a port above 65535 | rejected |
| `http://user:secret@host` | rejected: a password would be stored in clear on the phone |

**The address is checked before it is saved.** The app calls `GET <base>/health` with a 5 s
timeout. It saves the address only if the answer is a Health object (`{"status": ...}`):

| Answer | Shown to the user | Saved |
| --- | --- | --- |
| `200` and a Health object | Connected | yes |
| `503` and a Health object (SYS-HEALTH, #104) | Connected, but the server reports a failing dependency | yes |
| Anything else (HTML page, other JSON, other status) | This is not an AREA server | no |
| Timeout, refused connection, unknown host | Server unreachable, with the address tried | no |

**The address is stored on the phone** with `shared_preferences`, so it survives a restart. With no
saved address, the app opens on the address screen. Later the address can be changed from the
login screen and the settings; changing it signs the user out, since a session belongs to one
server.

**Plain `http://` is allowed to any host.** The release manifest gets the `INTERNET` permission and
`android:usesCleartextTraffic="true"`. A LAN server has no certificate, and the address is not
known at build time, so a per-domain network security config cannot list it.

**Texts in French and English from the first screen**, with Flutter's own localization
(`flutter_localizations` and `gen-l10n`, ARB files in `lib/l10n/`). The phone's language is used,
French when it is neither, like the web client.

**Accessibility from the first screen.** The field has a visible label, not only a hint; the
check result is announced to screen readers; touch targets are at least 48 dp; the screen works
at 200 % text size. Widget tests check Flutter's `androidTapTargetGuideline`,
`labeledTapTargetGuideline` and `textContrastGuideline`.

## Dependencies

Listed in [dependencies.md](../dependencies.md).

| Package | Publisher | Why | Alternative |
| --- | --- | --- | --- |
| `shared_preferences` | flutter.dev | Keeps the address across restarts | A file through `path_provider`: also a package, and more code |
| `http` | dart.dev | Calls the server. `MockClient` tests the check without a server | `dart:io` `HttpClient`: no package, but harder to replace in tests |
| `flutter_localizations` | Flutter SDK | French and English | None: required by the subject |
| `intl` | dart.dev | Brought by `gen-l10n` for plurals and dates | None |
| `shared_preferences_platform_interface` (tests only) | flutter.dev | In-memory preferences, so tests run without a phone | A hand-written fake of the preferences |

## Consequences

- The release APK sends requests in clear text when the user types `http://`. Tokens sent later
  (#12, SEC-AUTH) are readable on that network. The address screen says so when the address is
  `http://`, and `https://` works without change.
- From the Android emulator, the host computer is `10.0.2.2`, not `localhost`. From a phone, it is
  the computer's address on the same network, as the README says.
- `GET /health` becomes part of what the Android client relies on: its path and the `status` field
  stay stable when SYS-HEALTH (#104) adds per-dependency detail.
- The address check and parsing are plain Dart, unit tested without a device. The screen is
  covered by widget tests, so `flutter test` in the CI (#42) covers it with no emulator.
