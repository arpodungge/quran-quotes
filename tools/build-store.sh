#!/usr/bin/env bash
# Builds the package for extensions.gnome.org: English and Indonesian only.
# It takes the files below from extension/, and what differs for the site from store/.
set -euo pipefail
cd "$(dirname "$0")/.."

files=(
    extension.js indicator.js overlay.js parsers.js prefs.js quoteBox.js quotes.js stylesheet.css
    surahNames/english.js surahNames/indonesian.js
    data/quran-uthmani.xml data/indonesian_affairs.xml data/selected.txt
    icons/quran-quotes-symbolic.svg
    schemas/org.gnome.shell.extensions.quran-quotes.gschema.xml
)
rm -rf build
mkdir -p build/store
(cd extension && cp --parents "${files[@]}" ../build/store)
cp -rT store build/store
cp LICENSE build/store
sed -i -E '/nick="(malay|french|turkish|bengali|urdu)"/d' build/store/schemas/*.gschema.xml

uuid=$(sed -n 's/.*"uuid": "\(.*\)".*/\1/p' store/metadata.json)
(cd build/store && zip -qrX9D "../$uuid.zip" .)
echo "Built build/$uuid.zip"
