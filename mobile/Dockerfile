FROM docker.io/library/eclipse-temurin:25.0.5.1_2-jdk-noble AS build
RUN apt-get update && apt-get install -y --no-install-recommends curl git unzip xz-utils \
    && rm -rf /var/lib/apt/lists/*
ENV ANDROID_HOME=/opt/android-sdk
ENV PATH=/opt/flutter/bin:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH
ARG CMDLINE_TOOLS=15859902
ARG CMDLINE_TOOLS_SHA1=040d3996a65543d22ec4bf73e4c37aa37a8d4af4
RUN curl -fsSLo /tmp/tools.zip \
        https://dl.google.com/android/repository/commandlinetools-linux-${CMDLINE_TOOLS}_latest.zip \
    && echo "$CMDLINE_TOOLS_SHA1  /tmp/tools.zip" | sha1sum -c - \
    && unzip -q /tmp/tools.zip -d /tmp && mkdir -p $ANDROID_HOME/cmdline-tools \
    && mv /tmp/cmdline-tools $ANDROID_HOME/cmdline-tools/latest && rm /tmp/tools.zip
ARG FLUTTER=3.50.3
ARG FLUTTER_SHA256=2e33e549e2dc61593bad95296ca55da2bae072c2d84e9c010d80a982037364ce
RUN curl -fsSLo /tmp/flutter.tar.xz \
        https://storage.googleapis.com/flutter_infra_release/releases/stable/linux/flutter_linux_${FLUTTER}-stable.tar.xz \
    && echo "$FLUTTER_SHA256  /tmp/flutter.tar.xz" | sha256sum -c - \
    && tar -xJf /tmp/flutter.tar.xz -C /opt && rm /tmp/flutter.tar.xz \
    && git config --global --add safe.directory /opt/flutter \
    && flutter config --no-analytics --no-cli-animations >/dev/null && flutter precache --android
RUN f=/opt/flutter/packages/flutter_tools/gradle/src/main/kotlin/FlutterExtension.kt \
    && sdk=$(sed -n 's/.*val compileSdkVersion: Int = \([0-9]*\).*/\1/p' $f) \
    && ndk=$(sed -n 's/.*val ndkVersion: String = "\(.*\)".*/\1/p' $f) \
    && yes | sdkmanager --install platform-tools "platforms;android-$sdk" "build-tools;$sdk.0.0" "ndk;$ndk" >/dev/null
WORKDIR /mobile
COPY mobile/pubspec.yaml mobile/pubspec.lock ./
RUN flutter pub get --enforce-lockfile
COPY mobile .
ARG ABIS=android-arm64,android-x64
RUN --mount=type=cache,id=gradle,target=/root/.gradle \
    flutter build apk --release --target-platform $ABIS

FROM docker.io/library/alpine:3.25.0
COPY --from=build /mobile/build/app/outputs/flutter-apk/app-release.apk /client.apk
CMD ["cp", "/client.apk", "/apk/client.apk"]
