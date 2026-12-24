#!/usr/bin/env bash
# Packs every target in targets/ for a release, next to the programs: .github/pack-targets.sh ./given dist
# "given add svelte" gets these, and takes one only if it has the hash that is in the program. So what is packed here is held to that first.
set -euo pipefail
program=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$2"
for at in "$root"/targets/*/; do
  name=$(basename "$at")
  hash=$("$program" pack "$at" | sed -n 's/.*#sha256-\([0-9a-f]*\)$/\1/p')
  [ -n "$hash" ] && grep -q "name: \"$name\".*sha256: \"$hash\"" "$root/blood/embedded.blood" || { echo "The program was not built with this $name. Run: bun tests/embed.ts" >&2; exit 1; }
  echo "$name.target.json $hash"
done
