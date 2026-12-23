#!/usr/bin/env bash
# Does install.sh put the right thing in place, and nothing else? tests/install.sh FOLDER, with given-*.tar.gz in it
set -euo pipefail
from=$(cd "$1" && pwd)
cd "$(dirname "$0")/.."
at=$(mktemp -d)
trap 'rm -rf "$at"' EXIT
mkdir "$at/from"; cp "$from"/given-*.tar.gz "$at/from"
sums() { (cd "$at/from"; if command -v sha256sum >/dev/null; then sha256sum given-*.tar.gz; else shasum -a 256 given-*.tar.gz; fi > SHA256SUMS); }
install() { GIVEN_FROM="file://$at/from" GIVEN_TO="$at/to" sh install.sh >"$at/said" 2>&1; }
refuses() { if install; then echo "It should not have worked $1:"; cat "$at/said"; exit 1; fi; grep -q "$2" "$at/said" || { cat "$at/said"; exit 1; }; [ -z "$(ls -A "$at/to" 2>/dev/null)" ] || { echo "It put something in place $1."; exit 1; }; echo "ok: refuses $1"; }

refuses 'when nothing is released' 'nothing to download'
sums; sed -i.was 's/given-/other-/' "$at/from/SHA256SUMS"; refuses 'without a checksum' 'has no checksum'
sums; for x in "$at/from"/*.tar.gz; do echo x >> "$x"; done; refuses 'when the checksum differs' 'its checksum differs'
cp "$from"/given-*.tar.gz "$at/from"; sums
install || { cat "$at/said"; exit 1; }
"$at/to/given" --version
install || { cat "$at/said"; exit 1; } # over the one that is there
[ "$(ls "$at/to")" = given ] || { ls "$at/to"; exit 1; }
echo 'ok: installs, twice'
