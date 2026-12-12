# 0002. React for the web client, Expo for Android

Date: 2026-11-29
## Status

Web part proposed. Android part replaced by Flutter on 2026-12-12, see
[ADR 0003](0003-flutter-for-android.md).

## Context

The web client holds the workflow builder. The Android client lists, enables and monitors
workflows, with a server address typed at runtime. Both must meet WCAG AA, support two languages
and contain no business logic. Docker Compose must build the APK without a cloud account.
The team has built web pages before and one member has used Vue. Nobody has built a mobile app.
Compared: React + Expo, Vue + Expo, Flutter for both. Kotlin and Svelte were dropped before the
spike ([details](../tech-selection/frontend.md)).

## Decision

React 19 + Vite for the web client, React Native + Expo SDK 58 for Android, both in TypeScript,
sharing the generated API types and the translation files.

## Consequences

- The web client passes axe, works with a screen reader and a strict CSP, and loads nothing from
  third parties. Flutter web did not.
- One component model for both clients. The member who knows Vue does not use it, and the web
  bundle is heavier than Vue's (68 kB against 26 kB for the login page).
- Every phone screen is written twice, in HTML and in React Native.
- The Expo APK takes 7 to 11 min to build cold, two to three times Flutter's. The mobile image must
  include the Android NDK.
- The release APK must allow `http://` to any host so a typed LAN address works.
