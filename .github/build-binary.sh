#!/usr/bin/env bash
# Builds the program people download, tries it where there is nothing else, and packs it: .github/build-binary.sh linux-x64
# On Linux everything it needs is put inside it, so it runs on any Linux. On a Mac it uses what every Mac has.
set -euo pipefail
cd "$(dirname "$0")/.."
case "$1" in
  linux-x64) target=x86_64-unknown-linux-musl ;;
  linux-arm64) target=aarch64-unknown-linux-musl ;;
  macos-arm64) target=aarch64-apple-darwin ;;
  *) echo "I don't build for $1." >&2; exit 1 ;;
esac
rm -rf "dist/$1"; mkdir -p "dist/$1"
# Without this, Blood asks for a processor from 2013 or later, and the program stops with "illegal instruction" on others.
(cd blood && BLOOD_CPU=generic blood build given.main --target=$target -o="../dist/$1/given")
file "dist/$1/given"
tests/binary.sh "dist/$1/given"
cp LICENSE "dist/$1"
{
  echo "The given program has parts of these in it."
  for x in ~/.blood/default/LICENSE ~/.blood/default/THIRD-PARTY-NOTICES.md ~/.blood/default/UNICODE-LICENSE.txt $(case "$1" in linux-*) echo /usr/share/doc/musl-dev/copyright ;; esac); do printf '\n==== %s\n\n' "$(echo "$x" | sed 's|.*/default/|Blood: |; s|/usr/share/doc/musl-dev/copyright|musl|')"; cat "$x"; done
} > "dist/$1/NOTICES.txt"
tar czf "dist/given-$1.tar.gz" -C "dist/$1" given LICENSE NOTICES.txt
ls -l "dist/$1/given" "dist/given-$1.tar.gz"
