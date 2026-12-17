#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
sdk=${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK root}
tools="$sdk/build-tools/34.0.0"
jar="$sdk/platforms/android-34/android.jar"
ip=$(PYTHONPATH=app python3 -c 'from settings import server_ip; import json; print(server_ip(json.load(open(".private/settings.json"))))')
mkdir -p build
work=$(mktemp -d "$PWD/build/work.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
mkdir "$work"/{classes,assets}
sed "s/SERVER_ADDRESS/$ip/" android/Frame.java >"$work/Frame.java"
cp android/assets/{frame.js,index.html,frame.css,dawn.svg,night.svg} .private/server.crt "$work/assets/"
cp node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2 "$work/assets/manrope.woff2"
cp LICENSE "$work/assets/home-frame.txt"
cp node_modules/@fontsource-variable/manrope/LICENSE "$work/assets/manrope.txt"
cp node_modules/lucide-static/LICENSE "$work/assets/lucide.txt"
for name in sun moon cloud cloud-moon cloud-sun cloud-rain cloud-snow cloud-fog cloud-lightning wind house sofa bed-double blocks armchair coffee bot thermometer sunset sunrise pause play chevron-right chevron-left x images expand shrink droplet timer refresh-cw; do
    [[ -f node_modules/lucide-static/icons/$name.svg ]] || continue
    sed 's/stroke="currentColor"/stroke="white"/;s/stroke-width="2"/stroke-width="1.7"/' "node_modules/lucide-static/icons/$name.svg" > "$work/assets/$name.svg"
done
if [[ ! -f .private/frame.jks ]]; then
  openssl rand -hex 24 > .private/password
  keytool -genkeypair -storetype JKS -keystore .private/frame.jks -alias homeframe -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Home Frame' -storepass:file .private/password -keypass:file .private/password
fi
javac --release 8 -cp "$jar" -d "$work"/classes "$work/Frame.java"
"$tools/d8" --min-api 23 --lib "$jar" --output "$work" "$work"/classes/org/homeframe/display/*.class
package_apk() {
  "$tools/aapt" package -f -M "$work"/AndroidManifest.xml -A "$work"/assets -I "$jar" -F "$work"/app.zip
  (cd "$work" && "$tools/aapt" add app.zip classes.dex)
  "$tools/zipalign" -f 4 "$work"/app.zip "$work"/aligned.apk
  "$tools/apksigner" sign --ks .private/frame.jks --ks-pass file:.private/password --out "build/$1.apk" "$work"/aligned.apk
  "$tools/apksigner" verify "build/$1.apk"
}
if [[ ${1:-} = pair ]]; then
  sed 's/<application /<application android:debuggable="true" /' android/AndroidManifest.xml > "$work"/AndroidManifest.xml
  package_apk pairing
fi
cp android/AndroidManifest.xml "$work"/AndroidManifest.xml
package_apk frame
