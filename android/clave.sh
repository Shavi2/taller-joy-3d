#!/usr/bin/env bash
# Trae la clave que firma el APK, o la crea la primera vez.
# Android solo deja instalar una versión nueva encima de la anterior si las dos llevan la misma firma, y quien tenga
# la clave puede firmar en nuestro nombre. Por eso no está en el repositorio: se guarda como archivo de una versión en
# borrador, que solo ve quien puede escribir en él. No la publiques ni la borres.
set -euo pipefail
titulo="Clave de firma (no publicar ni borrar)"
destino="$(dirname "$0")/app/taller-joy.jks"
id=$(gh api --paginate "repos/$GITHUB_REPOSITORY/releases" --jq ".[] | select(.draft and .name == \"$titulo\") | .assets[] | select(.name == \"taller-joy.jks\") | .id" | head -n 1)
if [ -n "$id" ]; then
  gh api -H "Accept: application/octet-stream" "repos/$GITHUB_REPOSITORY/releases/assets/$id" > "$destino"
  echo "Clave recuperada"
elif [ -s "$(dirname "$0")/huella.txt" ]; then
  echo "::error::Falta la clave con la que se firmaron las versiones anteriores. Recupérala, o vacía android/huella.txt para empezar con otra: quien tenga la app instalada tendrá que desinstalarla antes de actualizar."
  exit 1
else
  keytool -genkeypair -keystore "$destino" -storetype PKCS12 -storepass taller-joy -alias taller-joy -keyalg RSA -keysize 3072 -validity 20000 -dname "CN=Taller JOY 3D"
  gh release create clave-de-firma "$destino" --draft --title "$titulo" --notes "Con este archivo se firma el APK. Si se borra, las versiones nuevas no se podrán instalar encima de las anteriores. Si se publica, cualquiera podrá firmar en tu nombre."
  echo "Clave creada"
fi
