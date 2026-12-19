#!/usr/bin/env bash
# Build a signed Elemental Legends APK without Gradle.
# Needs: javac, d8, aapt, zipalign, apksigner, keytool and android.jar.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
GAME="$(cd "$ROOT/.." && pwd)"
ANDROID_JAR="${ANDROID_JAR:-/data/user/0/ai.antigem/files/home/projects/editor-ai/android-sdk/android-35/android.jar}"

if [ ! -f "$ANDROID_JAR" ]; then
  echo "android.jar not found at $ANDROID_JAR (set ANDROID_JAR)" >&2
  exit 1
fi

for tool in javac d8 aapt zipalign apksigner keytool; do
  command -v "$tool" >/dev/null 2>&1 || { echo "Missing build tool: $tool" >&2; exit 1; }
done

BUILD="$ROOT/build"
DIST="$ROOT/dist"
KS="$ROOT/keystore/elemental-legends.keystore"
KS_PASS="elementallegends"
ALIAS="elementallegends"

rm -rf "$BUILD"
mkdir -p "$BUILD/classes" "$BUILD/dex" "$DIST" "$(dirname "$KS")"

echo "[1/6] Compiling Java"
javac --release 8 -classpath "$ANDROID_JAR" -d "$BUILD/classes" \
  $(find "$ROOT/src" -name '*.java')

echo "[2/6] Dexing"
d8 --lib "$ANDROID_JAR" --min-api 23 --output "$BUILD/dex" \
  $(find "$BUILD/classes" -name '*.class')

echo "[3/6] Syncing game build into assets/"
rm -rf "$ROOT/assets"
mkdir -p "$ROOT/assets"
cp "$GAME/index.html" "$ROOT/assets/"
for d in js css data vendor; do
  [ -d "$GAME/$d" ] && cp -r "$GAME/$d" "$ROOT/assets/"
done
# drop editor/test junk so the APK stays small
find "$ROOT/assets" -name '*.map' -delete
du -sh "$ROOT/assets"

echo "[4/6] Packaging resources, manifest and assets"
aapt package -f -M "$ROOT/AndroidManifest.xml" -S "$ROOT/res" -A "$ROOT/assets" \
  -I "$ANDROID_JAR" -F "$BUILD/base.apk"
( cd "$BUILD/dex" && aapt add "$BUILD/base.apk" classes.dex >/dev/null )

echo "[5/6] Aligning + signing"
zipalign -f 4 "$BUILD/base.apk" "$BUILD/aligned.apk"
if [ ! -f "$KS" ]; then
  keytool -genkeypair -noprompt -keystore "$KS" -alias "$ALIAS" \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$KS_PASS" -keypass "$KS_PASS" \
    -dname "CN=Elemental Legends, OU=Games, O=Elemental Legends, L=Local, ST=Local, C=IN"
fi
apksigner sign --ks "$KS" --ks-key-alias "$ALIAS" \
  --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" \
  --out "$DIST/ElementalLegends.apk" "$BUILD/aligned.apk"

echo "[6/6] Verifying"
apksigner verify --print-certs "$DIST/ElementalLegends.apk"
aapt dump badging "$DIST/ElementalLegends.apk" | head -6
ls -lh "$DIST/ElementalLegends.apk"
echo "Built: $DIST/ElementalLegends.apk"

echo "[7/7] Naming deliverables + syncing the website APK"
cp "$DIST/ElementalLegends.apk" "$DIST/ElementalLegends3.apk"
if [ ! -f "$ROOT/debug.keystore" ]; then
  keytool -genkeypair -noprompt -keystore "$ROOT/debug.keystore" -alias androiddebugkey \
    -keyalg RSA -keysize 2048 -validity 10000 -storepass android -keypass android \
    -dname "CN=Android Debug, O=Android, C=US"
fi
apksigner sign --ks "$ROOT/debug.keystore" --ks-key-alias androiddebugkey \
  --ks-pass pass:android --key-pass pass:android \
  --out "$DIST/ElementalLegends3-Debug.apk" "$BUILD/aligned.apk"
apksigner verify "$DIST/ElementalLegends3.apk" && apksigner verify "$DIST/ElementalLegends3-Debug.apk" \
  && echo "release + debug signatures verified"
if command -v node >/dev/null 2>&1; then
  node "$GAME/tools/sync-apk.mjs"
else
  echo "node not found — run 'node tools/sync-apk.mjs' to refresh docs/ APK, version, size and SHA-256"
fi
