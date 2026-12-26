#!/usr/bin/env bash
# Puts the Blood compiler in ~/.blood on a machine that runs the workflows. This is the version Given is written for, and the
# checksums are the ones it was released with: https://github.com/anomalyco/blood/releases/tag/v0.0.23
set -euo pipefail
version=0.0.23
case "$(uname -sm)" in
  'Linux x86_64') host=linux-x86_64 sum=22bc7b4896607dfc0d69dab91db54416b94367b81646e77d12054f682866ec9a ;;
  'Linux aarch64') host=linux-arm64 sum=d91624e00ac7560d213b17b6e0e44bd147710971a15a4fbd6985bf6efb506d7e ;;
  'Darwin arm64') host=macos-arm64 sum=f211878a859e2c230a952092a10b07979783afc18d68ab321f4ea927c3e34355 ;;
  *) echo "Blood has no release for $(uname -sm)." >&2; exit 1 ;;
esac
file=blood-$version-$host.tar.gz
at=$(mktemp -d)
curl -fsSL --retry 5 --retry-all-errors -o "$at/$file" "https://github.com/anomalyco/blood/releases/download/v$version/$file"
echo "$sum  $file" > "$at/sum"
(cd "$at"; if command -v sha256sum >/dev/null; then sha256sum -c sum; else shasum -a 256 -c sum; fi)
to=$HOME/.blood
mkdir -p "$to/toolchains/v$version" "$to/bin"
tar xzf "$at/$file" -C "$to/toolchains/v$version"
rm -rf "$at"
ln -sfn "toolchains/v$version" "$to/default"
ln -sfn ../default/blood "$to/bin/blood"
[ -z "${GITHUB_PATH:-}" ] || echo "$to/bin" >> "$GITHUB_PATH"
"$to/bin/blood" --version
