#!/bin/sh
# Puts the `given` program in ~/.local/bin, or in the folder GIVEN_TO names:
#
#   curl -fsSL https://given.vibes.dev/install.sh | sh
#
# It is one file and needs nothing else. GIVEN_VERSION=0.0.1 picks a version; without it you get the newest.
# What arrives is held to the checksum it was released with, and nothing is put in place if they differ.
set -eu

main() {
  stop() { echo "$*" >&2; exit 1; }
  repo=https://github.com/vibesdotdev/given-lang
  to=${GIVEN_TO:-$HOME/.local/bin}
  end=
  case "$(uname -s) $(uname -m)" in
    'Linux x86_64' | 'Linux amd64') name=given-linux-x64 ;;
    'Linux aarch64' | 'Linux arm64') name=given-linux-arm64 ;;
    'Darwin arm64') name=given-macos-arm64 ;;
    'MINGW'*' x86_64' | 'MSYS'*' x86_64') name=given-windows-x64 end=.exe ;;
    *) stop "There is no given for $(uname -s) on $(uname -m) yet. $repo says how to build it." ;;
  esac
  if [ "$(uname -s)" = Darwin ] && [ "$(sw_vers -productVersion | cut -d. -f1)" -lt 15 ]; then stop "given needs macOS 15 or later."; fi
  if [ -n "${GIVEN_VERSION:-}" ]; then from=$repo/releases/download/v${GIVEN_VERSION#v}; else from=$repo/releases/latest/download; fi
  from=${GIVEN_FROM:-$from} # for trying this script out

  at=$(mktemp -d)
  trap 'rm -rf "$at"' EXIT
  get() {
    if command -v curl >/dev/null; then curl -fsSL --retry 3 -o "$at/$1" "$from/$1"
    elif command -v wget >/dev/null; then wget -qO "$at/$1" "$from/$1"
    else stop "This needs curl or wget."; fi
  }
  get SHA256SUMS || stop "There is nothing to download at $from. If nothing is released yet, $repo says how to build it."
  get "$name.tar.gz" || stop "I could not download $from/$name.tar.gz."

  grep "^[0-9a-f]\{64\}  $name.tar.gz\$" "$at/SHA256SUMS" > "$at/sum" || stop "SHA256SUMS has no checksum for $name.tar.gz, so I put nothing in place."
  if command -v sha256sum >/dev/null; then sum=$(sha256sum < "$at/$name.tar.gz"); elif command -v shasum >/dev/null; then sum=$(shasum -a 256 < "$at/$name.tar.gz"); else stop "This needs sha256sum or shasum to check what it downloaded."; fi
  [ "$(cut -d' ' -f1 "$at/sum")" = "${sum%% *}" ] || stop "$name.tar.gz is not what was released: its checksum differs, so I put nothing in place."

  tar xzf "$at/$name.tar.gz" -C "$at" "given$end"
  said=$("$at/given$end" --version) || stop "It does not run here, so I put nothing in place."
  mkdir -p "$to"
  mv -f "$at/given$end" "$to/given.new"
  # Windows doesn't let go of a program that runs, but it can have another name.
  if [ -n "$end" ] && [ -e "$to/given$end" ]; then rm -f "$to"/given.old* 2>/dev/null || true; mv -f "$to/given$end" "$to/given.old.$$"; fi
  mv -f "$to/given.new" "$to/given$end" # in one step, even while an older one runs
  echo "$said is in $to/given$end"
  case ":$PATH:" in *":$to:"*) ;; *) echo "Your shell does not look in $to yet: export PATH=\"$to:\$PATH\"" ;; esac
}
main # only now, so that a download cut short does nothing
