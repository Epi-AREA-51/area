# 0003. Flutter for the Android client

Date: 2026-12-12

## Status

Accepted. Replaces the Android part of [ADR 0002](0002-react-and-expo-for-clients.md). The web
client stays React 19 + Vite.

## Context

ADR 0002 chose React Native + Expo for Android so that both clients would share one component
model. Building the Docker Compose stack (#39, #40) on that choice showed what Expo costs here: a
long APK build, a generated native project, and Node, pnpm and the NDK in the mobile image.

The [decision matrix](../../decision/MATRIX.md) compared React + Expo with Flutter for both
clients. Every criterion Flutter lost there is about the web: accessibility, CSP, page weight
and builder libraries. On the Android criteria it scored higher: APK built in a container (5
against 4) and the same features for little effort (5 against 3). The web client stays in React,
so those losses do not apply. The spike dropped "React on the web, Flutter for Android" for one
reason only: a second language to learn ([details](../tech-selection/frontend.md)).

## Decision

Flutter 3.50 (Dart 3.14) for the Android client. The `mobile/android/` project is committed. The
web client stays React 19 + Vite, as in ADR 0002.

## Reasons

- **Five times faster to rebuild.** Release APK for arm64-v8a and x86_64, built from each
  `mobile/Dockerfile` with podman on the same 12-thread laptop, base images already pulled:

  | | Expo SDK 58 | Flutter 3.50 |
  | --- | --- | --- |
  | Rebuild after a one-line change | 404 s | 82 s |
  | Cold build | 7 to 9 min | 400 s |
  | APK size | 37 MB | 30 MB |

  `expo prebuild` regenerates the native project in each build, so React Native's C++ is
  compiled again for every change. Flutter ships its engine precompiled and only compiles the
  Dart code. Cold builds are close because both are mostly downloads (SDK, NDK, Gradle). The
  spike found the same gap (46 MB against 66 MB, 3.5 to 4.5 min against 7 to 11 min).
- **Fewer moving parts.** The mobile image has no Node, no pnpm, and no `expo prebuild`
  generating the native project on each build. The Android project is plain files in the
  repository. The `INTERNET` permission and `http://` access needed by #36 are lines in a
  reviewed `AndroidManifest.xml`, not an Expo config plugin.
- **Lint and tests come with the SDK.** `flutter analyze` and `flutter test` need no extra
  package, so the mobile part of the CI (#42) adds no dependency.
- **Easier to write for this team.** Dart is statically typed and class-based, close to the C++
  the team already writes. React Native would add JSX, hooks and the React rendering model on top
  of TypeScript. Null safety is checked at compile time, and the Material widgets, with their
  accessibility semantics, come with Flutter, so there is no UI library to choose.
- **It fits the Android client.** The phone lists, enables and monitors workflows on a typed
  server address. The builder is web only, and that is where Flutter failed the checks.
- **Smaller JavaScript tree.** The pnpm workspace goes from 455 to 94 production packages.

## Consequences

- Two languages on the front end: TypeScript on the web, Dart on Android. Nothing is shared
  between the clients. API types are generated twice from the same OpenAPI file (#61), and the
  translations are kept in two formats.
- A member who works on both clients learns two frameworks, the cost the spike gave for this
  pair.
- No published image ships Flutter 3.50, so `mobile/Dockerfile` installs Flutter, the Android
  command-line tools, SDK and NDK itself, each pinned and checked against its checksum.
- Gradle, the Android Gradle plugin and Kotlin stay at the newest versions Flutter supports
  (9.5.0, 9.3.1, 2.4.20), behind their own latest releases.
- As in the spike, the release APK has no `INTERNET` permission and blocks `http://`. #36 adds
  both ([ADR 0006](0006-server-address-in-the-android-client.md)).
