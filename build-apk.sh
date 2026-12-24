#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ANDROID_DIR="$PROJECT_ROOT/android"
RUST_DIR="$PROJECT_ROOT/rust-core"

VERSION_NAME="$(grep -oE 'android:versionName="[^"]+"' "$ANDROID_DIR/AndroidManifest.xml" | head -n1 | cut -d'"' -f2)"
VERSION_NAME="${VERSION_NAME:-2.0.0-rs}"

SDK_CACHE="/home/user/.cache/android-sdk"
BUILD_DIR="/home/user/.cache/sonora-rust-apk-build"
OUT_APK="$PROJECT_ROOT/SonoraRust-v${VERSION_NAME}.apk"

# 1. Build / refresh Rust native core (arm64-v8a + armeabi-v7a + wasm32) if toolchain is installed
export RUSTUP_HOME="/home/user/.cache/rustup"
export CARGO_HOME="/home/user/.cache/cargo"
export CARGO_TARGET_DIR="/home/user/.cache/sonora-rust-target"
NDK_BIN="/home/user/.cache/android-ndk/android-ndk-r26d/toolchains/llvm/prebuilt/linux-x86_64/bin"

if [ -x "$CARGO_HOME/bin/cargo" ] && [ -d "$NDK_BIN" ]; then
  echo "[0/6] Компиляция нативного ядра Rust (sonora_rs -> arm64-v8a, armeabi-v7a, wasm32)..."
  export PATH="$CARGO_HOME/bin:$NDK_BIN:$PATH"
  export CARGO_TARGET_AARCH64_LINUX_ANDROID_LINKER="$NDK_BIN/aarch64-linux-android26-clang"
  export CARGO_TARGET_ARMV7_LINUX_ANDROIDEABI_LINKER="$NDK_BIN/armv7a-linux-androideabi26-clang"

  (
    cd "$RUST_DIR"
    cargo build --release --target aarch64-linux-android
    cargo build --release --target armv7-linux-androideabi
    cargo build --release --target wasm32-unknown-unknown
  )

  mkdir -p \
    "$PROJECT_ROOT/native-libs/lib/arm64-v8a" \
    "$PROJECT_ROOT/native-libs/lib/armeabi-v7a" \
    "$ANDROID_DIR/assets/www/wasm"

  cp "$CARGO_TARGET_DIR/aarch64-linux-android/release/libsonora_rs.so" \
     "$PROJECT_ROOT/native-libs/lib/arm64-v8a/libsonora_rs.so"
  cp "$CARGO_TARGET_DIR/armv7-linux-androideabi/release/libsonora_rs.so" \
     "$PROJECT_ROOT/native-libs/lib/armeabi-v7a/libsonora_rs.so"
  cp "$CARGO_TARGET_DIR/wasm32-unknown-unknown/release/sonora_rs.wasm" \
     "$ANDROID_DIR/assets/www/wasm/sonora_rs.wasm"
fi

AAPT2="$SDK_CACHE/android-14/aapt2"
D8="$SDK_CACHE/android-14/d8"
ZIPALIGN="$SDK_CACHE/android-14/zipalign"
APKSIGNER="$SDK_CACHE/android-14/apksigner"
ANDROID_JAR="$SDK_CACHE/android-34/android.jar"

rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$BUILD_DIR/dex"

echo "[1/6] Компиляция ресурсов Android (aapt2 compile)..."
"$AAPT2" compile --dir "$ANDROID_DIR/res" -o "$BUILD_DIR/compiled_res.zip"

echo "[2/6] Сборка манифеста, ресурсов и офлайн-ассетов (aapt2 link)..."
"$AAPT2" link \
  -I "$ANDROID_JAR" \
  --manifest "$ANDROID_DIR/AndroidManifest.xml" \
  -A "$ANDROID_DIR/assets" \
  --java "$BUILD_DIR/gen" \
  -0 mp3 -0 wav -0 ogg -0 flac -0 wasm \
  --auto-add-overlay \
  -o "$BUILD_DIR/unaligned.apk" \
  "$BUILD_DIR/compiled_res.zip"

echo "[3/6] Компиляция нативного Java-кода (javac -> API 34, com.sonora.rust)..."
find "$ANDROID_DIR/java" "$BUILD_DIR/gen" -name "*.java" > "$BUILD_DIR/sources.txt"
javac --release 11 \
  -encoding UTF-8 \
  -cp "$ANDROID_JAR" \
  -d "$BUILD_DIR/classes" \
  @"$BUILD_DIR/sources.txt"

echo "[4/6] Сборка Dalvik/ART (d8 -> classes.dex) и упаковка Rust .so библиотек..."
find "$BUILD_DIR/classes" -name "*.class" > "$BUILD_DIR/classes.txt"
"$D8" --min-api 26 \
  --lib "$ANDROID_JAR" \
  --output "$BUILD_DIR/dex" \
  $(cat "$BUILD_DIR/classes.txt")

(cd "$BUILD_DIR/dex" && zip -q "$BUILD_DIR/unaligned.apk" classes.dex)
(cd "$PROJECT_ROOT/native-libs" && zip -q -r "$BUILD_DIR/unaligned.apk" lib/)

echo "[5/6] Выравнивание APK на границу 4 байта (zipalign)..."
"$ZIPALIGN" -p -f 4 "$BUILD_DIR/unaligned.apk" "$BUILD_DIR/aligned.apk"

echo "[6/6] Криптографическая подпись локального APK (apksigner v1+v2+v3, БЕЗ GitHub)..."
KEYTOOL="$(command -v keytool || echo /usr/lib/jvm/jdk-11/bin/keytool)"
RELEASE_KEYSTORE="${SONORA_KEYSTORE:-$PROJECT_ROOT/sonora-release.jks}"
KS_PASS="${SONORA_KS_PASS:-}"
if [ -z "$KS_PASS" ] && [ -f "/home/user/.git-credentials" ]; then
  KS_PASS="$(grep '^SONORA_KS_PASS=' /home/user/.git-credentials | head -n1 | cut -d'=' -f2- || true)"
fi

if [ -f "$RELEASE_KEYSTORE" ] && [ -n "$KS_PASS" ]; then
  ACTIVE_KS="$RELEASE_KEYSTORE"
  ACTIVE_ALIAS="${SONORA_KS_ALIAS:-sonora_key}"
  ACTIVE_PASS="$KS_PASS"
else
  ACTIVE_KS="$PROJECT_ROOT/sonora-rust-dev.jks"
  ACTIVE_ALIAS="sonora_rust"
  ACTIVE_PASS="android"
  if [ ! -f "$ACTIVE_KS" ]; then
    "$KEYTOOL" -genkeypair \
      -keystore "$ACTIVE_KS" \
      -alias "$ACTIVE_ALIAS" \
      -keyalg RSA \
      -keysize 2048 \
      -validity 10000 \
      -storepass "$ACTIVE_PASS" \
      -keypass "$ACTIVE_PASS" \
      -dname "CN=Sonora Rust Local Build, OU=AudioCore, O=SonoraRust, C=NL" \
      >/dev/null 2>&1
  fi
fi

"$APKSIGNER" sign \
  --ks "$ACTIVE_KS" \
  --ks-key-alias "$ACTIVE_ALIAS" \
  --ks-pass "pass:$ACTIVE_PASS" \
  --key-pass "pass:$ACTIVE_PASS" \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --out "$OUT_APK" \
  "$BUILD_DIR/aligned.apk"

rm -f "${OUT_APK}.idsig"
"$APKSIGNER" verify --verbose "$OUT_APK" | head -n 12
ls -lh "$OUT_APK"
echo "Готово! APK SonoraRust собран: $OUT_APK"

if [ "${SONORA_SKIP_PUBLISH:-0}" != "1" ] && [ -f "$PROJECT_ROOT/publish-rust-github.py" ]; then
  echo "[7/7] Синхронизация кода и публикация OTA-обновления SonoraRust v${VERSION_NAME} в GitHub..."
  python3 "$PROJECT_ROOT/publish-rust-github.py" "$OUT_APK"
fi
