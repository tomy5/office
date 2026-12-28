#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
out=out/office
mkdir -p "$out"
cp site/office/* "$out/"
for app in bluut vleet; do
  cp "packages/branding/$app/icon.svg" "$out/$app.svg"
done
font=apps/vleet/app/web/node_modules/@fontsource/outfit
cp "$font/files/outfit-latin-700-normal.woff2" "$out/outfit.woff2"
cp "$font/LICENSE" "$out/Outfit-LICENSE.txt"
