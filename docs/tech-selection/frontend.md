# Tech selection: front-end, web and Android (#1)

**Status:** proposed, 2026-11-30. ADR [0002](../adr/0002-react-and-expo-for-clients.md).
On 2026-12-12 the team moved the Android client to Flutter and kept React for the web, see
ADR [0003](../adr/0003-flutter-for-android.md). The comparison below is the record of the first
choice.

**Choice: React 19 + Vite for the web client, React Native 0.88 + Expo SDK 58 for Android, both
in TypeScript.** They share the API types generated from the OpenAPI file and the translation
files. Screens are separate: the builder is web only.

## Team context 

- Everyone in the team has built web pages before. One member has also used Vue.
- Nobody has built a mobile app. Whatever we pick for Android, everyone learns it from scratch.

So the choice is made on **web + Android pairs**: the mobile framework has to be learned anyway,
and the web framework either reuses that learning or adds a second one.

## Candidates

Six technologies were listed: Vue, React and Svelte for the web, Flutter, Kotlin and React
Native for Android. Dropped on paper, before any spike:

- **Kotlin with Jetpack Compose:** a new language for a team with no mobile experience, Android
  only, nothing shared with the web client.
- **Svelte:** nobody knows it, no mobile counterpart, thinner ecosystem for a node editor and for
  forms generated from a schema.

Three pairs were spiked with the same target, a login page, plus a release APK built in a
container:

| Pair | Web | Android | Code |
| --- | --- | --- | --- |
| React + Expo | React 19 + Vite | React Native + Expo SDK 58 | [`web-react`](../../poc/frontend/web-react/), [`mobile-expo`](../../poc/frontend/mobile-expo/) |
| Vue + Expo | Vue 3.5 + Vite | the same Expo app | [`web-vue`](../../poc/frontend/web-vue/), [`mobile-expo`](../../poc/frontend/mobile-expo/) |
| Flutter | Flutter 3.44 web | Flutter 3.44 Android | [`web-flutter/main.dart`](../../poc/frontend/web-flutter/main.dart) |

Dropped after the spike: **React or Vue on the web, Flutter for Android only.** It keeps Flutter
where it is strong (lighter APK, built twice as fast), but adds Dart as a second language for a
team that knows neither, shares no library or translation code between the clients, and stops
members from moving between them. Build time and APK size weigh less than that. Revisited and
chosen on 2026-12-12 ([ADR 0003](../adr/0003-flutter-for-android.md)).

Not tried: react-native-web, Capacitor, Compose Multiplatform.

## Comparison

Flutter is given twice: with its default settings, and with its most favourable ones (engine
bundled with `--no-web-resources-cdn`, `--csp`, `ensureSemantics()` in the code).

| | React + Expo | Vue + Expo | Flutter, default | Flutter, best settings |
| --- | --- | --- | --- | --- |
| Web: sign in by labels and roles only | yes | yes | no | yes |
| Web: axe, WCAG 2.2 A/AA | 0 violations | 0 violations | `meta-viewport`: pinch-zoom disabled (1.4.4) | same |
| Web: login page size, gzip | 68 kB | 26 kB | 2431 kB | 2924 kB |
| Web: third-party hosts | none | none | `www.gstatic.com`, `fonts.gstatic.com` | `fonts.gstatic.com` (Roboto font) |
| Web: strict CSP (`script-src 'self'`) | works | works | blank page | blank page: WebAssembly blocked |
| Web: CSP + `'wasm-unsafe-eval'` | not needed | not needed | not run | works |
| Release APK in a container, no account | yes: 7 to 11 min, 66 MB | same | yes: 3.5 to 4.5 min, 46 MB | same |
| Release APK may call `http://server` | no: cleartext blocked | same | no: cleartext blocked, no `INTERNET` permission | same |
| Frameworks the team must learn | 1 (React) | 2 for most members (Vue, React Native) | 1, plus a new language (Dart) | same |
| Builder libraries, not measured | React Flow, `react-jsonschema-form` | Vue Flow, fewer schema form options | canvas rendering | same |
| Shared between web and Android | API types, translations | API types, translations | everything | same |

**Flutter** is built mobile first: on the web it draws everything in a canvas with a WebAssembly
engine instead of producing HTML. Two of its default failures are settings (accessibility tree,
engine loaded from Google) and are fixed in the best-settings build. Three remain whatever the
settings: pinch-zoom is blocked (WCAG 1.4.4) by the engine itself at runtime, the CSP must allow
`'wasm-unsafe-eval'`, and the page weighs 2.9 MB, 40 to 110 times the others. The builder lives
on the web, so that is where these failures matter most.

**React vs Vue** is not decided by the measurements: both pass every web check and ship the same
Android app, and Vue's page is lighter. React wins on the team criterion: Android is React
Native, so React on the web means one component model for both clients, while Vue makes every
other member learn two frameworks. An earlier argument, "React shares components with React
Native", was wrong: screens are written twice in both pairs, and the API types and translations
work with Vue too.

## Measurements

Typed by hand from `poc/frontend`, results of 2026-11-30 (Node 24.4, Playwright 1.65, axe-core
4.14.1, React 19.3.1, Vue 3.5.46, Flutter 3.44.0). Needs Node 20+ and docker (with podman,
drop the final `chown`); no Flutter SDK, Android SDK or Expo account.

- [`serve.js`](../../poc/frontend/serve.js) serves a built page the same way for every framework:
  gzip, and optionally a strict CSP (`--csp`) or the same plus `'wasm-unsafe-eval'`
  (`--csp-wasm`). It refuses a busy port.
- [`a11y.js`](../../poc/frontend/a11y.js) prints the bytes on the wire, the third-party hosts,
  the CSP violations, the axe violations, and whether the form can be used through labels and
  roles alone, as a screen reader would.

```bash
npm ci && npx playwright install chromium
```

### Web

Build the pages:

```bash
(cd web-react && npm ci && npm run build) && (cd web-vue && npm ci && npm run build)
```

```bash
docker run --rm -v "$PWD":/w -w /w ghcr.io/cirruslabs/flutter:3.44.0 sh -c "flutter create --platforms web,android --project-name area app && cp web-flutter/main.dart app/lib/ && cd app && flutter build web && flutter build web --no-web-resources-cdn --csp -o build/web-best; chown -R $(id -u):$(id -g) /w/app"
```

For each row, run `node serve.js <folder> 4173 [option]` in a second terminal, then
`node a11y.js "http://localhost:4173/<suffix>"`, then `Ctrl+C` the server.

| Row | Folder and option | Suffix | Expected |
| --- | --- | --- | --- |
| React | `web-react/dist`, then with `--csp` | | 68 kB, nothing else reported, sign in: yes |
| Vue | `web-vue/dist`, then with `--csp` | | 26 kB, nothing else reported, sign in: yes |
| Flutter | `app/build/web` | | 2431 kB, 2 Google hosts, `meta-viewport`, sign in: no |
| Flutter, strict CSP | `app/build/web --csp` | | engine blocked, blank page, sign in: no |
| Flutter + semantics | `app/build/web` | `?semantics` | 2431 kB, `meta-viewport`, sign in: yes |
| Flutter best, strict CSP | `app/build/web-best --csp` | `?semantics` | `wasm-eval` blocked, blank page, sign in: no |
| Flutter best, CSP + wasm | `app/build/web-best --csp-wasm` | `?semantics` | 2924 kB, font blocked, `meta-viewport`, sign in: yes |

On a blank page, axe describes an empty document and is not counted. The zoom block is not in
Flutter's `index.html` but in its engine:

```bash
grep -c 'user-scalable=no' app/build/web/index.html app/build/web/main.dart.js
```

Expected: `index.html:0`, `main.dart.js:1`. An earlier run (2026-11-29) served Flutter
uncompressed (4052 kB); the gzip figures replace it.

### Android

Build both release APKs (Flutter needs `app/` from the web build):

```bash
docker run --rm -v "$PWD":/w -w /w ghcr.io/cirruslabs/flutter:3.44.0 sh -c "cd app && flutter pub get && flutter build apk; chown -R $(id -u):$(id -g) /w/app"
```

```bash
docker run --rm -v "$PWD":/w -w /w/mobile-expo docker.io/reactnativecommunity/react-native-android:v22.0 sh -c "npm ci && npx expo prebuild -p android --clean && (cd android && ./gradlew assembleRelease); chown -R $(id -u):$(id -g) /w/mobile-expo"
```

Read each manifest, with `<apk>` set to `app/build/app/outputs/flutter-apk/app-release.apk` or
`mobile-expo/android/app/build/outputs/apk/release/app-release.apk`:

```bash
docker run --rm -v "$PWD":/w -w /w docker.io/reactnativecommunity/react-native-android:v22.0 sh -c 'a=$(ls $ANDROID_HOME/build-tools/*/aapt2 | tail -1); $a dump permissions <apk> | grep INTERNET; $a dump badging <apk> | grep targetSdk; $a dump xmltree --file AndroidManifest.xml <apk> | grep -i cleartext'
```

| | Build time, cold | APK size | `INTERNET` | `targetSdkVersion` | Cleartext line |
| --- | --- | --- | --- | --- | --- |
| Flutter | 202 to 263 s | 46 MB | no | 36 | none |
| Expo | 410 to 680 s | 66 MB | yes | 36 | none |

No cleartext line means Android blocks `http://` (default since API 28): as built, neither APK
can reach a LAN server. Expo needs `usesCleartextTraffic` through `expo-build-properties`,
Flutter needs that plus the `INTERNET` permission. Times are on a 12-thread laptop with 16 GB of
RAM; Expo downloads its NDK and CMake on every cold build.

## Spike

**Timebox:** 3 h, one afternoon of the Plan week. Exceeded: the Vue page, the CSP and
third-party checks, and the reproduction commands were added on 2026-11-30, after a first
review.

**Where we stopped:** all web pages checked, both APKs built and read.

**What took the most time:** Android builds (3.5 to 11 min cold) and container problems:
`flutter pub get` again in each fresh container, an Expo project cannot be named `expo`, and an
old server left on a port once gave a wrong result.

**Distance travelled:** the 4 deciding checks (screen reader sign-in, axe clean, APK built in a
container, APK reaches the server) answered within the timebox.

| | Answered | Passed |
| --- | --- | --- |
| React + Expo | 4 / 4 | 3 |
| Vue + Expo | 4 / 4 | 3 |
| Flutter, default | 4 / 4 | 1 |
| Flutter, best settings | 4 / 4 | 2 |

The checks separate Flutter from the other pairs, not React from Vue.

**Next:** each member fills the decision matrix alone.

## Limits

- axe finds roughly a third of WCAG problems: a clean run is necessary, not sufficient.
- Sign in by labels and roles uses the accessibility tree, not a real screen reader.
- The login page is simple, which is why React and Vue score the same.

## Trade-offs

- Every phone screen is written twice, in HTML and in React Native.
- The member who knows Vue does not use it, and the team gives up Vue's lighter bundle.
- The Expo APK takes two to three times as long to build as Flutter's; the mobile Dockerfile
  should install the NDK and CMake once.
- The release APK must allow `http://` to any host, since the server address is typed at
  runtime.
