#!/usr/bin/env bash
# Construye OjoSano.apk sin Android Studio ni Gradle.
# Necesita (Ubuntu/Debian):  sudo apt install aapt apksigner zipalign dalvik-exchange openjdk-17-jdk
# y el android.jar de API 34 en android/android-34.jar (ver README).
#
# Uso:  bash construir.sh        (primero genera OjoSano.html con: cd ../app && npm run html)
set -euo pipefail
cd "$(dirname "$0")"
VERSION_CODE=${VERSION_CODE:-3}
VERSION_NAME=${VERSION_NAME:-1.0.2}
JAR=${ANDROID_JAR:-android-34.jar}
FIRMA=${FIRMA:-firma/ojosano.jks}
CLAVE=${CLAVE:-$(cat firma/clave.txt)}

rm -rf build && mkdir -p build/assets/www build/clases build/res
cp ../OjoSano.html build/assets/www/index.html

echo "1/5 recursos"
aapt2 compile --dir res -o build/res/res.zip
sed 's/<manifest /<manifest package="ec.ojosano.app" /' AndroidManifest.xml > build/AndroidManifest.xml
aapt2 link -o build/base.apk -I "$JAR" --manifest build/AndroidManifest.xml \
  --min-sdk-version 21 --target-sdk-version 34 \
  --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  -A build/assets --java build/gen build/res/res.zip

echo "2/5 java"
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$JAR" -d build/clases \
  $(find src build/gen -name '*.java')

echo "3/5 dex"
"${DX:-dalvik-exchange}" --dex --min-sdk-version=21 --output=build/classes.dex build/clases

echo "4/5 empaquetar"
(cd build && cp base.apk sinfirma.apk && zip -q -j sinfirma.apk classes.dex)
zipalign -f -p 4 build/sinfirma.apk build/alineado.apk

echo "5/5 firmar"
apksigner sign --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --ks "$FIRMA" --ks-pass "pass:$CLAVE" --out OjoSano.apk build/alineado.apk
apksigner verify OjoSano.apk
ls -lh OjoSano.apk
