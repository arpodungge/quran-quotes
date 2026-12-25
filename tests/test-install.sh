#!/usr/bin/env bash
# Tests install.sh in a temporary home. Never touches the real one.
set -uo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp"/{home,run,config/glib-2.0/settings}
chmod 700 "$tmp/run"
failures=0

run() {
    env -i PATH=/usr/bin:/bin HOME="$tmp/home" XDG_CONFIG_HOME="$tmp/config" \
        XDG_RUNTIME_DIR="$tmp/run" GSETTINGS_BACKEND=keyfile GIO_USE_VFS=local \
        dbus-run-session -- "$@" 2>/dev/null
}
check() {
    if eval "$2"; then echo "ok   $1"; else echo "FAIL $1"; failures=$((failures + 1)); fi
}
enabled() { run gsettings get org.gnome.shell enabled-extensions; }

user=$tmp/home/.local/share/gnome-shell/extensions

run gsettings set org.gnome.shell enabled-extensions "['other@example.com']"
mkdir -p "$user/other@example.com"

run "$root/install.sh" > /dev/null
check 'install copies the extension' '[ -f "$user/quran-quotes@local/schemas/gschemas.compiled" ]'
check 'install enables it next to the others' \
    '[ "$(enabled)" = "['"'other@example.com', 'quran-quotes@local'"']" ]'
run "$root/install.sh" > /dev/null
check 'installing twice enables it once' '[ "$(enabled | grep -o quran-quotes | wc -l)" = 1 ]'

run "$root/install.sh" remove > /dev/null
check 'remove leaves only the other extensions' \
    '[ "$(enabled)" = "['"'other@example.com'"']" ] && [ "$(ls "$user")" = other@example.com ]'
[ $failures = 0 ] && echo 'all passed' || { echo "$failures failed"; exit 1; }
