#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK path}"
TOOLS="$ANDROID_HOME/build-tools/34.0.0"
JAR="$ANDROID_HOME/platforms/android-34/android.jar"
for f in "$TOOLS/aapt" "$TOOLS/d8" "$TOOLS/zipalign" "$TOOLS/apksigner" "$JAR";do test -f "$f";done
BUILD="$(mktemp -d)";trap 'rm -rf "$BUILD"' EXIT
mkdir -p "$BUILD/classes" "$BUILD/dex" "$BUILD/assets" dist
python3 scripts/restore-assets.py
cp -a www "$BUILD/assets/"
cp -a android/res "$BUILD/res"
cp android/AndroidManifest.xml "$BUILD/AndroidManifest.xml"
# CI builds are installable separately from the private-signed existing app.
# The local original-signer mode uses a keystore supplied outside this repository.
if [[ -n "${VEER_KEYSTORE:-}" ]];then
 : "${VEER_KEY_PASSWORD_FILE:?Set private password-file path}"
 KEY="$VEER_KEYSTORE";PASS="file:$VEER_KEY_PASSWORD_FILE";ALIAS="${VEER_KEY_ALIAS:-veerpreview}"
 APK="dist/Kingdom-Veer-V43.apk"
else
 suffix="${VEER_CI_SUFFIX:-ci}"
 [[ "$suffix" =~ ^ci(\.[a-z0-9]+)*$ ]] || { echo "Invalid CI package suffix"; exit 1; }
 sed -i "s/package=\"com.ggtech.kingdom.previewx\"/package=\"com.ggtech.kingdom.previewx.$suffix\"/" "$BUILD/AndroidManifest.xml"
 sed -i "s/Kingdom Veer Combat Test V43/${VEER_CI_LABEL:-Kingdom Veer CI Test V43}/" "$BUILD/res/values/strings.xml"
 KEY="$BUILD/ci-debug.p12";PASS=pass:android;ALIAS=androiddebugkey
 keytool -genkeypair -storetype PKCS12 -keystore "$KEY" -storepass android -keypass android -alias "$ALIAS" -keyalg RSA -keysize 2048 -validity 3650 -dname 'CN=Veer disposable CI test,O=GGTECH,C=IN' >/dev/null 2>&1
 APK="dist/Kingdom-Veer-CI-V43.apk"
fi
mapfile -t sources < <(find android/src -name '*.java' -type f | sort)
javac -source 8 -target 8 -bootclasspath "$JAR" -d "$BUILD/classes" "${sources[@]}"
mapfile -t classes < <(find "$BUILD/classes" -name '*.class' -type f | sort)
"$TOOLS/d8" --release --min-api 26 --lib "$JAR" --output "$BUILD/dex" "${classes[@]}"
"$TOOLS/aapt" package -f -M "$BUILD/AndroidManifest.xml" -I "$JAR" -S "$BUILD/res" -A "$BUILD/assets" -F "$BUILD/unsigned.apk"
(cd "$BUILD/dex" && zip -q -j "$BUILD/unsigned.apk" classes.dex)
"$TOOLS/zipalign" -f 4 "$BUILD/unsigned.apk" "$BUILD/aligned.apk"
"$TOOLS/apksigner" sign --ks "$KEY" --ks-key-alias "$ALIAS" --ks-pass "$PASS" --out "$APK" "$BUILD/aligned.apk"
"$TOOLS/apksigner" verify --verbose --print-certs "$APK"
"$TOOLS/zipalign" -c 4 "$APK"
"$TOOLS/aapt" dump badging "$APK" | sed -n '1,8p'
python3 - "$APK" <<'PY'
import pathlib,sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
 assert z.testzip() is None
 for p in pathlib.Path('www').rglob('*'):
  if p.is_file():assert z.read('assets/www/'+str(p.relative_to('www')))==p.read_bytes(),str(p)
print('All game assets verified byte-for-byte')
PY
