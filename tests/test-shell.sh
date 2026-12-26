#!/usr/bin/env bash
# Runs the extension in headless GNOME Shells that are cut off from the real session:
# own home, runtime folder, settings, session bus and system bus.
# They also get no access to the graphics card: many shells at once can hang it, and the
# real desktop with it. They draw on the CPU instead.
# Usage: tests/test-shell.sh [scenario...]     Screenshots and logs go to $QQ_RESULTS.
# QQ_EXTENSION=build/store tests another copy of the extension, by its folder in this project.
# QQ_WITH=dash-to-panel@jderose9.github.com also loads a copy of that installed extension,
# with a copy of your settings for it.
set -uo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
extension=$root/${QQ_EXTENSION:-extension}
uuid=$(sed -n 's/.*"uuid": "\(.*\)".*/\1/p' "$extension/metadata.json")
results=${QQ_RESULTS:-$(mktemp -d)}
size=${QQ_SIZE:-1920x1080}
scenarios=("$@")
[ $# -gt 0 ] || scenarios=(desktop languages lock notifications menu menu-long shutdown timer collection prefs)

run_scenario() {
    local name=$1 out=$results/$1
    mkdir -p "$out"/{home,run,config/glib-2.0/settings,data/gnome-shell/extensions}
    chmod 700 "$out/run"
    rm -f "$out/result.txt"
    cp -rT "$root/tests/driver" "$out/data/gnome-shell/extensions/quran-quotes-driver@local"
    cp -rT "$extension" "$out/data/gnome-shell/extensions/$uuid"
    glib-compile-schemas "$out/data/gnome-shell/extensions/$uuid/schemas"
    cat > "$out/config/glib-2.0/settings/keyfile" <<-EOF
	[org/gnome/shell]
	enabled-extensions=['$uuid', 'quran-quotes-driver@local']
	welcome-dialog-last-shown-version='99'
	[org/gnome/desktop/interface]
	enable-hot-corners=false
	[org/gnome/desktop/background]
	picture-uri='${QQ_WALLPAPER:-file:///usr/share/backgrounds/fedora-workstation/petals_light.webp}'
	EOF
    if [ -n "${QQ_WITH:-}" ]; then
        cp -rT "$HOME/.local/share/gnome-shell/extensions/$QQ_WITH" \
            "$out/data/gnome-shell/extensions/$QQ_WITH"
        sed -i "s/^enabled-extensions=\[/&'$QQ_WITH', /" "$out/config/glib-2.0/settings/keyfile"
        dconf dump / | awk -v section="org/gnome/shell/extensions/${QQ_WITH%@*}" \
            '/^\[/ { on = index($0, "[" section) == 1 } on' >> "$out/config/glib-2.0/settings/keyfile"
    fi
    env -i PATH=/usr/bin:/bin LANG=en_US.UTF-8 HOME="$out/home" XDG_RUNTIME_DIR="$out/run" \
        XDG_CONFIG_HOME="$out/config" XDG_DATA_HOME="$out/data" XDG_CACHE_HOME="$out/cache" \
        XDG_CURRENT_DESKTOP=GNOME GIO_USE_VFS=local GVFS_DISABLE_FUSE=1 GSETTINGS_BACKEND=keyfile \
        QQ_OUT="$out" QQ_SCENARIO="$name" QQ_SIZE="$size" QQ_ROOT="$root" QQ_UUID="$uuid" \
        dbus-run-session -- bash -c '
            export DBUS_SYSTEM_BUS_ADDRESS=$DBUS_SESSION_BUS_ADDRESS
            gjs -m "$QQ_ROOT/tests/mock-gdm.js" & sleep 0.5
            timeout -k 5 60 dbus-run-session -- gnome-shell --headless --no-x11 \
                --virtual-monitor "$QQ_SIZE"
            kill %1' > "$out/log.txt" 2>&1
}

# Hide the graphics card, by starting over with a /dev that does not have it.
if [ -e /dev/dri ]; then
    command -v bwrap > /dev/null || { echo 'Install bubblewrap: the tests must not use the graphics card'; exit 1; }
    mkdir -p "$results"
    QQ_RESULTS=$results exec bwrap --dev-bind / / --dev /dev --die-with-parent -- "$0" "${scenarios[@]}"
fi

jobs=${QQ_JOBS:-4}
for scenario in "${scenarios[@]}"; do
    while [ "$(jobs -rp | wc -l)" -ge "$jobs" ]; do wait -n; done
    run_scenario "$scenario" &
done
wait

status=0
for scenario in "${scenarios[@]}"; do
    echo "== $scenario"
    cat "$results/$scenario/result.txt" 2>/dev/null || { echo 'FAIL no result, see log.txt'; status=1; }
    grep -q '^FAIL' "$results/$scenario/result.txt" 2>/dev/null && status=1
    # Anything the extension itself logged as an error is a failure too.
    if grep -A8 'JS ERROR\|JS WARNING\|CRITICAL' "$results/$scenario/log.txt" | grep -F "$uuid"; then
        echo 'FAIL the extension logged errors'; status=1
    fi
    if grep 'St-WARNING' "$results/$scenario/log.txt" | sed 's/.*St-WARNING[^:]*: [0-9:.]* *//' | sort | uniq -c | grep .; then
        echo 'FAIL GNOME Shell complained about a style'; status=1
    fi
done
echo "results in $results"
exit $status
