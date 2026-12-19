#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PARENT_DIR="$(dirname "$PROJECT_ROOT")"
ANDROID_DIR="$PROJECT_ROOT/android"

VERSION_NAME="$(grep -oE 'android:versionName="[^"]+"' "$ANDROID_DIR/AndroidManifest.xml" | head -n1 | cut -d'"' -f2)"
VERSION_NAME="${VERSION_NAME:-1.9.46}"

if [ "$PARENT_DIR" = "/home/user" ]; then
  SDK_CACHE="/home/user/.cache/android-sdk"
  BUILD_DIR="/home/user/.cache/sonora-build"
  OUT_APK="/home/user/Sonora-v${VERSION_NAME}.apk"
  BACKUP_DIR="/home/user/Временные файлы"
  mkdir -p "$BACKUP_DIR/wallpapers" "$BACKUP_DIR/apk-prev"

  # Автобэкап фоновых иллюстраций тем по хэшу
  for bg_file in "$ANDROID_DIR/assets/www/img/"*_bg.*; do
    [ -f "$bg_file" ] || continue
    bg_base="$(basename "$bg_file")"
    bg_stem="${bg_base%.*}"
    bg_ext="${bg_base##*.}"
    bg_hash="$(sha1sum "$bg_file" | cut -c1-8)"
    cp -n "$bg_file" "$BACKUP_DIR/wallpapers/${bg_stem}_${bg_hash}.${bg_ext}" 2>/dev/null || true
  done
else
  SDK_CACHE="${SONORA_SDK_CACHE:-$PROJECT_ROOT/.cache/android-sdk}"
  BUILD_DIR="${SONORA_BUILD_DIR:-$PROJECT_ROOT/.cache/sonora-build}"
  mkdir -p "$PROJECT_ROOT/dist"
  OUT_APK="${SONORA_OUT_APK:-$PROJECT_ROOT/dist/Sonora-v${VERSION_NAME}.apk}"
fi

# 1. Ensure Android SDK tools are available
if [ ! -x "$SDK_CACHE/android-14/aapt2" ] || [ ! -f "$SDK_CACHE/android-34/android.jar" ]; then
  echo "[1/6] Загрузка Android SDK Build-Tools 34..."
  mkdir -p "$SDK_CACHE"
  (
    cd "$SDK_CACHE"
    curl -sL -o build-tools.zip https://dl.google.com/android/repository/build-tools_r34-linux.zip
    curl -sL -o platform.zip https://dl.google.com/android/repository/platform-34-ext7_r02.zip
    unzip -q -o build-tools.zip
    unzip -q -o platform.zip
    rm -f build-tools.zip platform.zip
  )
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
  -0 mp3 -0 wav -0 ogg -0 flac \
  --auto-add-overlay \
  -o "$BUILD_DIR/unaligned.apk" \
  "$BUILD_DIR/compiled_res.zip"

echo "[3/6] Компиляция нативного Java-кода (javac -> API 34)..."
find "$ANDROID_DIR/java" "$BUILD_DIR/gen" -name "*.java" > "$BUILD_DIR/sources.txt"
javac --release 11 \
  -encoding UTF-8 \
  -cp "$ANDROID_JAR" \
  -d "$BUILD_DIR/classes" \
  @"$BUILD_DIR/sources.txt"

echo "[4/6] Сборка байткода Dalvik/ART (d8 -> classes.dex)..."
find "$BUILD_DIR/classes" -name "*.class" > "$BUILD_DIR/classes.txt"
"$D8" --min-api 26 \
  --lib "$ANDROID_JAR" \
  --output "$BUILD_DIR/dex" \
  $(cat "$BUILD_DIR/classes.txt")

(cd "$BUILD_DIR/dex" && zip -q "$BUILD_DIR/unaligned.apk" classes.dex)

echo "[5/6] Выравнивание APK на границу 4 байта (zipalign)..."
"$ZIPALIGN" -p -f 4 "$BUILD_DIR/unaligned.apk" "$BUILD_DIR/aligned.apk"

echo "[6/6] Криптографическая подпись APK (apksigner v2 + v3)..."
KEYTOOL="$(command -v keytool || echo /usr/lib/jvm/jdk-11/bin/keytool)"

# Используем локальный релизный ключ (если задан и не в git), иначе генерируем локальный dev-ключ для самостоятельной сборки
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
  ACTIVE_KS="$PROJECT_ROOT/sonora-dev.jks"
  ACTIVE_ALIAS="sonora_dev"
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
      -dname "CN=Sonora Open Source Build, OU=Community, O=Sonora, C=NL" \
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

"$APKSIGNER" verify --verbose "$OUT_APK" | head -n 12

if [ "$PARENT_DIR" = "/home/user" ]; then
  for old_file in /home/user/Sonora-v*.apk; do
    [ -e "$old_file" ] || continue
    if [ "$old_file" != "$OUT_APK" ]; then
      rm -f "$BACKUP_DIR/apk-prev/"*.apk "$BACKUP_DIR/apk-prev/"*.idsig
      mv -f "$old_file" "$BACKUP_DIR/apk-prev/"
      rm -f "${old_file}.idsig"
    fi
  done
  for old_sig in /home/user/Sonora-v*.apk.idsig; do
    [ -e "$old_sig" ] || continue
    if [ "$old_sig" != "${OUT_APK}.idsig" ]; then
      rm -f "$old_sig"
    fi
  done
fi

ls -lh "$OUT_APK"
echo "Готово! APK успешно собран: $OUT_APK"

# 7. Автоматическая синхронизация открытого кода и выгрузка релиза в GitHub (если настроен токен автора)
if [ -f "$PROJECT_ROOT/publish-github-release.py" ]; then
  python3 "$PROJECT_ROOT/publish-github-release.py" "$OUT_APK"
fi
