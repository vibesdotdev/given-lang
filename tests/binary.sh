#!/usr/bin/env bash
# Does this program run where there is nothing else? tests/binary.sh ./given
# On Linux that is an empty folder it can't see out of: no libraries, no shell, no /tmp. On a Mac and on Windows it is an empty PATH.
set -euo pipefail
program=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
samples=$(cd "$(dirname "$0")/.." && pwd)/samples
version=$(sed -n 's/^  "version": "\(.*\)",$/\1/p' "$samples/../package.json")
at=$(mktemp -d); at=$(cd "$at" && pwd -P)
trap 'rm -rf "$at"' EXIT
mkdir "$at/app"; cp "$program" "$at/given"; cp "$samples/todo.given" "$at/app"
if [ "$(uname)" = Linux ]; then
  here=''
  root=$([ "$(id -u)" = 0 ] || echo sudo) # only root may shut a program in, and it is let go of right away
  alone() { $root env -i "$(command -v chroot)" --userspec="$(id -u):$(id -g)" "$at" /given "$@" </dev/null; }
else
  here=$at
  alone() { env -i TMPDIR="$at/tmp" TEMP="$at/tmp" TMP="$at/tmp" ${SYSTEMROOT:+SYSTEMROOT="$SYSTEMROOT"} PATH=/nowhere "$at/given" "$@" </dev/null; }
fi
said() { grep -qF -- "$1" "$at/said" || { echo "It did not say: $1"; cat "$at/said"; exit 1; }; }
ends() { local want=$1 got=0; shift; alone "$@" >"$at/said" 2>&1 || got=$?; [ "$got" = "$want" ] || { echo "given $* ended with $got, not $want:"; cat "$at/said"; exit 1; }; echo "ok: given $*"; }

ends 0 --version; said "given $version"
ends 0 read "$here/app/todo.given"; said 'A todo has a title'
ends 0 check "$here/app/todo.given"; said 'holds'
ends 2 build "$here/app/todo.given" --to svelte --out "$here/out"; said 'Written, but not tried.'
[ -s "$at/out/App.svelte" ] || { echo 'It wrote no App.svelte.'; exit 1; }
# With Node, Bun or Deno there, what it wrote is tried too.
if command -v node >/dev/null || command -v bun >/dev/null || command -v deno >/dev/null; then
  (cd "$at/app" && "$at/given" build todo.given --to svelte --out "$at/out") >"$at/said" 2>&1 || { cat "$at/said"; exit 1; }
  said 'behaves as the sentences say'
  echo 'ok: what it wrote does what the sentences say'
fi
