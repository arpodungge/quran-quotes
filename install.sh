#!/usr/bin/env bash
# Installs or removes the Quran Quotes extension, for your user only.
# Usage: ./install.sh          install
#        ./install.sh remove   remove
set -euo pipefail

uuid=quran-quotes@local
source=$(cd "$(dirname "$0")" && pwd)/extension
target=${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$uuid

# Turn the extension on or off in your list of enabled extensions.
set_enabled() {
    gjs -c '
        const {Gio} = imports.gi;
        const [uuid, enable] = ARGV;
        const settings = new Gio.Settings({schema_id: "org.gnome.shell"});
        const others = settings.get_strv("enabled-extensions").filter(id => id !== uuid);
        settings.set_strv("enabled-extensions", enable === "true" ? [...others, uuid] : others);
        Gio.Settings.sync();
    ' "$uuid" "$1"
}

if [ "$(id -u)" = 0 ]; then
    echo "Run this as yourself, without sudo." >&2
    exit 1
fi

case ${1:-install} in
    install)
        rm -rf "$target"
        mkdir -p "$target"
        cp -rT "$source" "$target"
        glib-compile-schemas "$target/schemas"
        set_enabled true
        echo "Installed. Log out and back in to see it."
        ;;
    remove)
        set_enabled false
        rm -rf "$target"
        echo "Removed."
        ;;
    *)
        echo "Usage: ./install.sh [remove]" >&2
        exit 2
        ;;
esac
