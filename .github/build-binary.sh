#!/usr/bin/env bash
# Builds the program people download, and packs it: .github/build-binary.sh linux-x64
# For Windows it takes two computers. What Blood makes on Windows itself needs a file of Microsoft that not every Windows has. So on
# Linux this makes dist/windows-x64/parts, and on Windows, with that folder there, it makes a program of them that needs nothing.
# On Linux everything it needs is put inside it, so it runs on any Linux. On a Mac it uses what each of them has.
set -euo pipefail
cd "$(dirname "$0")/.."
name=$1
at=$PWD/dist/$name
if [ "$name" = windows-x64 ] && [ -d "$at/parts" ] && [ "${OS:-}" = Windows_NT ]; then
  # The two parts of the runtime that not every Windows has are put inside the program. The rest is in each since Windows 10.
  sed -i "s/^\$linkFlags = @('-fms-runtime-lib=dll'/\$linkFlags = @('-fms-runtime-lib=static'/; s/NODEFAULTLIB:libcmt/NODEFAULTLIB:libucrt', '-Wl,\/NODEFAULTLIB:msvcrt/; s/-lmsvcrt/-llibcmt/; s/-lvcruntime/-llibvcruntime/" "$at/parts/bootstrap.ps1"
  pwsh -File "$at/parts/bootstrap.ps1"
  mv "$at/parts/blood0.exe" "$at/given.exe"; rm -rf "$at/parts"
  if grep -aqi 'vcruntime[0-9]*\.dll\|msvcp[0-9]*\.dll' "$at/given.exe"; then echo "It would need something that not every Windows has." >&2; exit 1; fi
  tar czf "dist/given-$name.tar.gz" -C "$at" given.exe LICENSE NOTICES.txt
  ls -l "$at/given.exe" "dist/given-$name.tar.gz"; exit
fi
rm -rf "$at"; mkdir -p "$at"
case "$name" in
  windows-x64) target=x86_64-pc-windows-msvc ;;
  linux-x64) target=x86_64-unknown-linux-musl ;;
  linux-arm64) target=aarch64-unknown-linux-musl ;;
  macos-arm64) target=aarch64-apple-darwin ;;
  *) echo "I don't build for $name." >&2; exit 1 ;;
esac
# Without BLOOD_CPU, Blood asks for a processor from 2013 or later, and on others the program stops with "illegal instruction".
if [ "$name" = windows-x64 ]; then (cd blood && BLOOD_CPU=generic blood build given.main --target=$target --emit ir -o="$at/parts")
else (cd blood && BLOOD_CPU=generic blood build given.main --target=$target -o="$at/given"); file "$at/given"; fi
{
  echo 'The given program has parts of these in it.'
  for x in "$HOME/.blood/default"/{LICENSE,THIRD-PARTY-NOTICES.md,UNICODE-LICENSE.txt}; do printf '\n==== Blood: %s\n\n' "$(basename "$x")"; cat "$x"; done
  case "$name" in linux-*) printf '\n==== musl\n\n'; if [ -f /usr/share/doc/musl-dev/copyright ]; then cat /usr/share/doc/musl-dev/copyright; elif [ -f /usr/share/licenses/musl/COPYRIGHT ]; then cat /usr/share/licenses/musl/COPYRIGHT; else echo "musl (MIT License)"; fi ;; esac
} > "$at/NOTICES.txt"
cp LICENSE "$at"
[ "$name" != windows-x64 ] || exit 0
tar czf "dist/given-$name.tar.gz" -C "$at" given LICENSE NOTICES.txt
ls -l "$at/given" "dist/given-$name.tar.gz"
