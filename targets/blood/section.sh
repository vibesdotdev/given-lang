#!/bin/sh
# Makes a program for the browser of the sections in this folder: sh section.sh WHERE-IT-GOES
# Blood would do it by itself, but for two things that only what links it can be told: that sorting texts is asked of the browser, and that
# there is room for a long list, as it would get 64 KB for everything it is in the middle of.
set -e
for clang in "${BLOOD_CC:-clang}" clang-22 clang-21 clang-20 clang-19; do
  version=$("$clang" --version 2>/dev/null | sed -n 's/.*version \([0-9][0-9]*\).*/\1/p' | head -n 1)
  [ "${version:-0}" -ge 19 ] && break
  clang=
done
[ "$clang" ] || { echo 'This takes Clang 19 or later.' >&2; exit 1; }
# The one that came with it, as an older one can't read what it writes.
link="$(dirname "$(command -v "$clang")")/$(basename "$clang" | sed 's/^clang/wasm-ld/')"
[ -x "$link" ] || link=wasm-ld
printf '#!/bin/sh\nexec "%s" "$@" -z stack-size=1048576 --allow-undefined\n' "$link" > link.sh
chmod +x link.sh
BLOOD_CC="$clang" BLOOD_WASM_LD="$PWD/link.sh" exec blood build section --target wasm32-unknown-unknown --emit cdylib "-o=$1"
