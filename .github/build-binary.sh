#!/usr/bin/env bash
# Builds the program people download, tries it where there is nothing else, and packs it: .github/build-binary.sh linux-x64
# On Linux everything it needs is put inside it, so it runs on any Linux. On a Mac and on Windows it uses what each of them has.
#
# Blood 0.0.19 has no release that runs on Windows, but it can write the program for one. So "windows-x64-parts" is made first,
# on Linux, and "windows-x64" then puts those together on Windows, with Clang.
set -euo pipefail
cd "$(dirname "$0")/.."
name=$1
at=$PWD/dist/$name
rm -rf "$at"; mkdir -p "$at"
# Without BLOOD_CPU, Blood asks for a processor from 2013 or later, and on others the program stops with "illegal instruction".
make() { (cd blood && BLOOD_CPU=generic blood build given.main "$@"); }
notices() {
  local blood=$HOME/.blood/default
  echo 'The given program has parts of these in it.'
  for x in "$blood"/{LICENSE,THIRD-PARTY-NOTICES.md,UNICODE-LICENSE.txt}; do printf '\n==== Blood: %s\n\n' "$(basename "$x")"; cat "$x"; done
  # At the commit it was built with. Blood keeps only the packages themselves, without these.
  # Only what is in the program: what only its tests use is in that list too.
  local runes; runes=$(grep -A 2 'url: "https://github.com/aewing/blood-runes.git"' blood/package.lock | sed -n 's/^ *commit: "\(.*\)"$/\1/p' | sort -u)
  [[ $runes =~ ^[0-9a-f]{40}$ ]] || { echo "I looked for one commit of blood-runes in blood/package.lock, and found: $runes" >&2; exit 1; }
  for x in LICENSE THIRD_PARTY_NOTICES.md; do printf '\n==== blood-runes: %s\n\n' "$x"; curl -fsSL --retry 5 --retry-all-errors "https://raw.githubusercontent.com/aewing/blood-runes/$runes/$x"; done
  case "$name" in linux-*) printf '\n==== musl\n\n'; cat /usr/share/doc/musl-dev/copyright ;; esac
}
program=given
case "$name" in
  linux-x64) make --target=x86_64-unknown-linux-musl -o="$at/given" ;;
  linux-arm64) make --target=aarch64-unknown-linux-musl -o="$at/given" ;;
  macos-arm64) make --target=aarch64-apple-darwin -o="$at/given" ;;
  windows-x64-parts) make --target=x86_64-pc-windows-msvc --emit=ir -o="$at"; notices > "$at/NOTICES.txt"; exit ;;
  windows-x64)
    program=given.exe
    parts=$at-parts
    flags=$(sed -n 's/^cflags: //p' "$parts/MANIFEST.txt" | tr -d '\r')
    # The C library goes inside it: the usual one comes with a download of its own, which not everyone has.
    (cd "$parts" && ls *.ll | xargs -P 4 -I{} clang -c $flags -fms-runtime-lib=static {} -o {}.obj &&
      clang --target=x86_64-pc-windows-msvc -fms-runtime-lib=static -fuse-ld=lld -Wl,/STACK:8388608 -Wl,/OPT:REF -Wl,/DEBUG:NONE -o "$at/given.exe" *.obj \
        -lkernel32 -lsynchronization -lbcrypt -lws2_32 -llegacy_stdio_definitions -llibcmt -llibucrt -llibvcruntime)
    ;;
  *) echo "I don't build for $name." >&2; exit 1 ;;
esac
file "$at/$program"
tests/binary.sh "$at/$program"
cp LICENSE "$at"
if [ "$name" = windows-x64 ]; then cp "$parts/NOTICES.txt" "$at"; (cd "$at" && 7z a -bso0 "../given-$name.zip" ./*)
else notices > "$at/NOTICES.txt"; tar czf "dist/given-$name.tar.gz" -C "$at" given LICENSE NOTICES.txt; fi
ls -l "$at/$program" dist/given-"$name".*
