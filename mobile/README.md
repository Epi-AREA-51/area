# Android client

Flutter app ([ADR 0003](../docs/adr/0003-flutter-for-android.md)). It lists, enables, disables and
monitors workflows; building them is web only (subject p.5). It only calls the application
server: no business logic lives here.

## Run

Install the Flutter version set by `FLUTTER` in `Dockerfile`, then in `mobile/`:

```bash
flutter pub get                # also generates the translations from lib/l10n/*.arb
flutter run                    # on a running emulator or a phone with USB debugging
flutter build apk --release    # build/app/outputs/flutter-apk/app-release.apk
```

In the full stack (`docker compose up`), the APK is served at <http://localhost:8081/client.apk>.

The server address is typed in the app on first launch, then changed from the home screen
([ADR 0006](../docs/adr/0006-server-address-in-the-android-client.md)). It is checked with
`GET /health` before it is saved. With the stack running on your computer:

| Device | Address |
| --- | --- |
| Android emulator | `http://10.0.2.2:8080`: the emulator's alias for the host's `localhost` |
| Phone on the same network | `http://<your computer's LAN address>:8080`, e.g. from `ip -4 addr` |

## Checks

The same as the CI's `ci/mobile` status, from `mobile/`:

| Command | What |
| --- | --- |
| `dart format --output=none --set-exit-if-changed lib test` | Formatting |
| `flutter analyze` | Lint, rules in `analysis_options.yaml` (`flutter_lints`) |
| `flutter test` | Unit and widget tests in `test/`, no device needed |

## Layout

```
lib/
  main.dart            entry point: loads the saved address, starts the app
  app.dart             MaterialApp: languages, light and dark theme, first screen
  screens/             one file per screen, presentation only
  widgets/             small pieces shared by the screens
  server/              server address: parsing, health check, saved setting (plain Dart)
  auth/                account: sign-in and sign-up calls, the session and where it is kept
  workflows/           workflow calls (list, turn on or off) and how services are shown
  l10n/                app_fr.arb and app_en.arb, server_messages.dart
test/                  unit and widget tests, same layout as lib/
android/               Android project, committed: manifest, Gradle, launcher icons
l10n.yaml              translation generator settings
Dockerfile             builds the release APK for Docker Compose
```

## Conventions

- **API**: `server/openapi.json` describes every endpoint. When the server's API changes, the
  client follows it.
- **Texts**: every visible text goes in `lib/l10n/app_en.arb` and `app_fr.arb`, then
  `AppLocalizations.of(context).<key>`. `flutter pub get` generates the Dart classes, which are
  not committed. A key missing from one file fails `test/l10n/arb_test.dart`. The phone's
  language is used, French when it is neither.
- **Accessibility**: Material widgets, a visible label on every field, touch targets of at least
  48 dp, usable at 200 % text size, and messages announced to screen readers. `test/app_test.dart`
  checks Flutter's tap target, label and contrast guidelines in light and dark themes.
- **Network**: the server is reached through `ServerChecker`, `AuthClient`, `WorkflowApi` and
  the address in `ServerSettings`; screens receive them from `AreaApp`, so tests pass a
  `MockClient` (see `test/fake_area_server.dart`), in-memory preferences and a mock secure
  storage.
- **Account**: the app signs in with the server's `/auth` routes, like the web client. It keeps
  the session cookie in the Android Keystore (`SessionVault`) and sends it itself, with the
  `Origin: area://app` the server trusts. A session belongs to one server: changing server asks to
  sign in again. A `401` from another route ends the session the same way (`Session.expire`).
- **Workflows**: the phone lists the workflows and turns them on or off; they are built and edited
  on the website. A switch moves at once and goes back, with a message, if the server refuses.
- **Dependencies**: `flutter pub add <package>`, and say why in
  [docs/dependencies.md](../docs/dependencies.md) in the same commit.
