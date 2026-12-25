#!/usr/bin/env bash
# Puts Given in place on Windows the two ways there are, twice each because the second time one is there already, and starts it
# from a window that isn't sh:  try/install.sh DIST
set -euo pipefail
cd "$1"; here=$(cd "$OLDPWD" && pwd)
sha256sum --text given-*.tar.gz | sed 's/ \*/  /' > SHA256SUMS
python3 -m http.server 27119 --bind 127.0.0.1 >/dev/null 2>&1 & s=$!; trap 'kill $s; rm -f SHA256SUMS said.txt' EXIT
export SCRIPT="$(cygpath -w "$here/site/install.ps1")" GIVEN_FROM=http://127.0.0.1:27119; until curl -fs $GIVEN_FROM/SHA256SUMS >/dev/null; do sleep 0.2; done
export GIVEN_TO="$(mktemp -d)/bin"
for i in 1 2; do sh "$here/site/install.sh"; done; "$GIVEN_TO/given.exe" --version
unset GIVEN_TO
for shell in powershell pwsh; do for i in 1 2; do
  $shell -NoProfile -Command '$ErrorActionPreference = "Stop"; Get-Content -Raw "$env:SCRIPT" | iex; given --version; if ($LASTEXITCODE) { exit 1 }' | tee said.txt
  grep -q '^given [0-9]' said.txt
done; done
# In a new window it is in the PATH, once.
powershell -NoProfile -Command '$p = [Environment]::GetEnvironmentVariable("Path", "User") -split ";"; if (@($p -like "*\Programs\given").Count -ne 1) { throw "PATH: $p" }'
# Not what was released: nothing is put in place.
sed -i 's/^[0-9a-f]\{8\}/00000000/' SHA256SUMS; export GIVEN_TO="$(cygpath -w "$(mktemp -d)")\\none"
if powershell -NoProfile -Command 'Get-Content -Raw "$env:SCRIPT" | iex'; then echo "It takes anything."; exit 1; fi
if sh "$here/site/install.sh"; then echo "install.sh takes anything."; exit 1; fi
[ ! -e "$GIVEN_TO" ] && echo "ok: it can be installed from sh and from PowerShell, and not when it isn't what was released"
