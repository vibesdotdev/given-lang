#!/usr/bin/env bash
# Does this program run where there is nothing else? tests/binary.sh ./given
# On Linux that is an empty folder it can't see out of: no libraries, no shell, no /tmp. On a Mac and on Windows it is an empty PATH.
set -euo pipefail
program=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
root=$(cd "$(dirname "$0")/.." && pwd)
version=$(sed -n 's/^  "version": "\([^"]*\)".*/\1/p' "$root/package.json")
at=$(mktemp -d); at=$(cd "$at" && pwd -P)
trap 'rm -rf "$at"' EXIT
mkdir "$at/app"; cp "$program" "$at/given"; cp -r "$root/samples/todo.given" "$root/samples/clinic" "$root/examples/lift/Members.svelte" "$root/targets" "$at/app"; rm -f "$at"/app/clinic/*.lock
case "$(uname)" in
  Linux)
    app=/app/
    sudo=$([ "$(id -u)" = 0 ] || echo sudo) # only root may shut a program in, and it is let go of right away
    alone() { $sudo env -i GIVEN_HOME=/app/home "$(command -v chroot)" --userspec="$(id -u):$(id -g)" "$at" /given "$@" </dev/null; } ;;
  Darwin)
    app=$at/app/
    alone() { env -i GIVEN_HOME="$at/app/home" TMPDIR="$at/tmp" PATH=/nowhere "$at/given" "$@" </dev/null; } ;;
  *) # Windows, with its own kind of paths
    app="$(cygpath -w "$at")\\app\\"
    alone() { env -i GIVEN_HOME="$(cygpath -w "$at")\\app\\home" SYSTEMROOT="$SYSTEMROOT" TMP="$(cygpath -w "$at")\\tmp" PATH=/nowhere "$at/given" "$@" </dev/null; } ;;
esac
said() { grep -qF -- "$1" "$at/said" || { echo "It did not say: $1"; cat "$at/said"; exit 1; }; }
ends() { local want=$1 got=0; shift; alone "$@" >"$at/said" 2>&1 || got=$?; [ "$got" = "$want" ] || { echo "given $* ended with $got, not $want:"; cat "$at/said"; exit 1; }; echo "ok: given $*"; }

ends 0 --version; said "given $version"
ends 0 read "${app}todo.given"; said 'A todo has a title'
ends 0 check "${app}todo.given"; said 'holds'
ends 0 check "${app}clinic${app: -1}desk.given"; said 'people 6' # files that use each other
ends 1 build "${app}todo.given"; said 'This page needs a target. To get svelte, from https://github.com/' # there is no language in the program
ends 0 add "${app}targets${app: -1}svelte" "${app}todo.given"; said 'It builds on typescript.'
ends 2 build "${app}todo.given" --to svelte --out "${app}out"; said 'Written, but not tried.'
[ -s "$at/app/out/App.svelte" ] || { echo 'It wrote no App.svelte.'; exit 1; }
ends 2 build "${app}todo.given" --to postgres --out "${app}pg"; said 'Written, but not tried.'
[ -s "$at/app/pg/schema.sql" ] || { echo 'It wrote no schema.sql.'; exit 1; }
ends 0 lift "${app}Members.svelte"; said 'A user has a name and an active flag.'
# With Node, Bun or Deno there, what it wrote is tried too.
if command -v node >/dev/null || command -v bun >/dev/null || command -v deno >/dev/null; then
  (cd "$at/app" && GIVEN_HOME="$at/app/home" "$at/given" build todo.given --to svelte --out out) >"$at/said" 2>&1 || { cat "$at/said"; exit 1; }
  said 'behaves as the sentences say'
  echo 'ok: what it wrote does what the sentences say'
fi
