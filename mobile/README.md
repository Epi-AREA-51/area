# Android client

Flutter app ([ADR 0003](../docs/adr/0003-flutter-for-android.md)). It lists, enables, disables and
monitors workflows; building them is web only (subject p.5). It only calls the application
server: no business logic lives here.

## Run

Install the Flutter version set by `FLUTTER` in `Dockerfile`, then in `mobile/`:

```bash
flutter pub get
flutter run                    # on a running emulator or a phone with USB debugging
flutter build apk --release    # build/app/outputs/flutter-apk/app-release.apk
```

In the full stack (`docker compose up`), the APK is served at <http://localhost:8081/client.apk>.

The server address is typed in the app ([ADR 0006](../docs/adr/0006-server-address-in-the-android-client.md),
#36). With the stack running on your computer:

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
lib/main.dart          entry point
test/                  unit and widget tests, one file per tested file
android/               Android project, committed: manifest, Gradle, launcher icons
Dockerfile             builds the release APK for Docker Compose
```

## Conventions

- **API**: `server/openapi.json` describes every endpoint. When the server's API changes, the
  client follows it.
- **Texts**: every visible text exists in French and English
  ([ADR 0006](../docs/adr/0006-server-address-in-the-android-client.md)).
- **Accessibility**: Material widgets, a visible label on every field, touch targets of at least
  48 dp, usable at 200 % text size. Widget tests check Flutter's accessibility guidelines.
- **Dependencies**: `flutter pub add <package>`, and say why in
  [docs/dependencies.md](../docs/dependencies.md) in the same commit.
