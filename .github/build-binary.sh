#!/usr/bin/env bash
# Builds the program people download, and packs it: .github/build-binary.sh linux-x64
# On Linux everything it needs is put inside it, so it runs on any Linux. On a Mac it uses what each of them has.
set -euo pipefail
cd "$(dirname "$0")/.."
name=$1
at=$PWD/dist/$name
rm -rf "$at"; mkdir -p "$at"
case "$name" in
  linux-x64) target=x86_64-unknown-linux-musl ;;
  linux-arm64) target=aarch64-unknown-linux-musl ;;
  macos-arm64) target=aarch64-apple-darwin ;;
  *) echo "I don't build for $name." >&2; exit 1 ;;
esac
# Without BLOOD_CPU, Blood asks for a processor from 2013 or later, and on others the program stops with "illegal instruction".
(cd blood && BLOOD_CPU=generic blood build given.main --target=$target -o="$at/given")
file "$at/given"
{
  echo 'The given program has parts of these in it.'
  for x in "$HOME/.blood/default"/{LICENSE,THIRD-PARTY-NOTICES.md,UNICODE-LICENSE.txt}; do printf '\n==== Blood: %s\n\n' "$(basename "$x")"; cat "$x"; done
  case "$name" in linux-*) printf '\n==== musl\n\n'; cat /usr/share/doc/musl-dev/copyright ;; esac
} > "$at/NOTICES.txt"
cp LICENSE "$at"
tar czf "dist/given-$name.tar.gz" -C "$at" given LICENSE NOTICES.txt
ls -l "$at/given" "dist/given-$name.tar.gz"
