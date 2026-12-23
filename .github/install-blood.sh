#!/usr/bin/env bash
# Puts the Blood compiler in ~/.blood, and the packages Given needs with it, on a machine that runs the workflows. This is the version Given is written for, and the
# checksums are the ones it was released with: https://github.com/anomalyco/blood/releases/tag/v0.0.19
set -euo pipefail
version=0.0.19
case "$(uname -sm)" in
  'Linux x86_64') host=linux-x86_64 sum=1ed9c1a22f26a5de04901a0cd2ac4e5dc86fc74dc1151231d30cc01f88a1b9c8 ;;
  'Linux aarch64') host=linux-arm64 sum=248d179c4d42c238a05ab8508b5de2c9ee32782290532274e8056393e46d1e90 ;;
  'Darwin arm64') host=macos-arm64 sum=7cbb55dae59d7224e2d1fb1c6a204a4d360105c258f7a8a0e463637ced922128 ;;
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
# The packages Given is built with, at the commits blood/package.lock names.
cd "$(dirname "$0")/../blood"
"$to/bin/blood" pkg fetch
