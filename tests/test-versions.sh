#!/usr/bin/env bash
# Runs test-shell.sh on other GNOME versions, in podman containers based on Fedora.
# Usage: tests/test-versions.sh [version...]     Default: 48 49 50
# The first run builds an image for each version: localhost/quran-quotes-test:gnome<version>.
# This script never removes images. Results go to $QQ_RESULTS/gnome<version>.
set -uo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
results=${QQ_RESULTS:-$(mktemp -d)}
versions=("$@")
[ $# -gt 0 ] || versions=(48 49 50)

build() {
    local fedora=$(($1 - 6)) context
    context=$(mktemp -d)
    podman build -t "localhost/quran-quotes-test:gnome$1" -f - "$context" <<EOF
FROM registry.fedoraproject.org/fedora:$fedora
RUN dnf -y --setopt=install_weak_deps=False --setopt=keepcache=False install gnome-shell gjs gdm dbus-daemon glib2-devel mesa-dri-drivers mesa-libEGL google-noto-naskh-arabic-vf-fonts procps-ng && dnf clean all && mkdir -p /run/systemd/seats
EOF
    local status=$?
    rmdir "$context"
    return $status
}

run() {
    local image=localhost/quran-quotes-test:gnome$1 out=$results/gnome$1
    mkdir -p "$out"
    podman image exists "$image" || build "$1" > "$out/build.txt" 2>&1 ||
        { echo "FAIL could not build $image, see $out/build.txt"; return 1; }
    podman run --rm --network=none --security-opt label=disable \
        -v "$root:/project:ro" -v "$out:/results" \
        -e QQ_RESULTS=/results -e QQ_JOBS="${QQ_JOBS:-2}" -e QQ_SIZE="${QQ_SIZE:-1920x1080}" \
        -e QQ_EXTENSION="${QQ_EXTENSION:-extension}" \
        "$image" bash -c 'mkdir -p /run/systemd/seats 2>/dev/null; gnome-shell --version; /project/tests/test-shell.sh'
}

# Built one by one or at the same time, each version writes to its own report.
for version in "${versions[@]}"; do
    mkdir -p "$results/gnome$version"
    { run "$version"; echo $? > "$results/gnome$version/status"; } \
        > "$results/gnome$version/report.txt" 2>&1 &
done
wait

status=0
for version in "${versions[@]}"; do
    echo "==== GNOME $version"
    cat "$results/gnome$version/report.txt"
    [ "$(cat "$results/gnome$version/status")" = 0 ] || status=1
done
exit $status
