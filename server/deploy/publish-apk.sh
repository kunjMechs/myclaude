#!/usr/bin/env bash
set -euo pipefail

# Build Android release APK, read versionCode from app.json, and upload to Oracle server.
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
MOBILE_DIR="$ROOT_DIR/mobile"
SERVER_HOST="${ORACLE_HOST:-root@137.23.38.12}"
REMOTE_DATA="/opt/myclaude/server/data"

BUILD_NUM=$(node -e "console.log(require('$MOBILE_DIR/app.json').expo.android.versionCode)")
echo "=== Building Android release APK (build $BUILD_NUM) ==="
cd "$MOBILE_DIR"
npx expo prebuild --platform android --no-install
cd "$MOBILE_DIR/android"
./gradlew assembleRelease

APK_PATH="$MOBILE_DIR/android/app/build/outputs/apk/release/app-release.apk"
echo "=== Uploading APK and build.txt ($BUILD_NUM) to $SERVER_HOST ==="
scp "$APK_PATH" "$SERVER_HOST:$REMOTE_DATA/myclaude.apk"
ssh "$SERVER_HOST" "echo '$BUILD_NUM' > $REMOTE_DATA/build.txt"
echo "=== Published build $BUILD_NUM to https://137-23-38-12.sslip.io:6060/myclaude/app/myclaude.apk ==="
