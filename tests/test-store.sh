#!/usr/bin/env bash
# Builds the package for extensions.gnome.org and checks it against the rules of the site.
# To test it in GNOME Shell: QQ_EXTENSION=build/store tests/test-shell.sh
set -uo pipefail
cd "$(dirname "$0")/.."
failures=0
check() {
    if eval "$2"; then echo "ok   $1"; else echo "FAIL $1"; failures=$((failures + 1)); fi
}

tools/build-store.sh > /dev/null || { echo 'FAIL the package could not be built'; exit 1; }
zip=$(ls build/*.zip)
unpacked=$(unzip -l "$zip" | tail -1 | awk '{print $1}')
key() { gjs -c 'print(JSON.parse(new TextDecoder().decode(
    imports.gi.GLib.file_get_contents("build/store/metadata.json")[1]))[ARGV[0]])' "$1"; }

check "it is within the site's 5 MB limit ($unpacked bytes unpacked)" '[ "$unpacked" -le $((5 * 1024 * 1024)) ]'
check 'the zip has the same files as build/store' \
    '[ "$(unzip -Z1 "$zip" | grep -v "/$" | sort)" = "$(cd build/store && find . -type f -printf "%P\n" | sort)" ]'
check 'it has the licence' '[ -s build/store/LICENSE ]'
check 'it has the terms of the texts, with the versions that are in the files' \
    '(for f in english_saheeh indonesian_affairs; do
        version=$(sed -n "s/.*<updated_at>.*(v\([0-9.]*\)-xml.*/\1/p" build/store/data/$f.xml)
        [ -n "$version" ] && grep -q "^$f.xml.*version $version" build/store/data/LICENSES.txt || exit 1; done
        grep -q "^quran-uthmani.xml" build/store/data/LICENSES.txt)'
check 'it does not mention tools that are not in it' '! grep -rlE "tools/|tests/" build/store'
check 'disable() starts by explaining the use of the lock screen' \
    'grep -A1 "^    disable() {" build/store/extension.js | grep -q "// .*unlock-dialog"'
check 'it has an ID of its own' '[[ "$(key uuid)" == *@*.github.io ]]'
check 'it links to the project page' '[[ "$(key url)" == https://github.com/* ]]'
check 'it says that it uses the clipboard' '[[ "$(key description)" == *clipboard* ]]'
check 'nothing is left of the other languages' \
    '! grep -rliE "malay|french|turkish|bengali|urdu|tanzil\.js" build/store --include=*.js --include=*.json --include=*.gschema.xml'
check 'the code is the same as in extension/' \
    '(for f in extension overlay indicator prefs quoteBox quotes parsers; do cmp -s {extension,build/store}/$f.js || exit 1; done)'
check 'the texts are the same as in extension/' \
    '(for f in quran-uthmani.xml indonesian_affairs.xml selected.txt; do cmp -s {extension,build/store}/data/$f || exit 1; done)'
QQ_EXTENSION=build/store gjs -m tests/test-quotes.js || failures=$((failures + 1))
[ $failures = 0 ] || { echo "$failures failed"; exit 1; }
