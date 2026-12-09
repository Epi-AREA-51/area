FROM docker.io/reactnativecommunity/react-native-android:v22.0 AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN npm install --global corepack@0.37.0 && corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY mobile/package.json mobile/
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter mobile
RUN yes | sdkmanager --install "ndk;$(sed -n 's/^ndkVersion = "\(.*\)"/\1/p' \
    mobile/node_modules/react-native/gradle/libs.versions.toml)" >/dev/null
COPY mobile mobile
WORKDIR /repo/mobile
ARG ABIS=arm64-v8a,x86_64
RUN --mount=type=cache,id=gradle,target=/root/.gradle \
    pnpm exec expo prebuild --platform android --no-install \
    && android/gradlew -p android assembleRelease --no-daemon -PreactNativeArchitectures=$ABIS

FROM docker.io/library/alpine:3.25.0
COPY --from=build /repo/mobile/android/app/build/outputs/apk/release/app-release.apk /client.apk
CMD ["cp", "/client.apk", "/apk/client.apk"]
