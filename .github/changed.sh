#!/usr/bin/env bash
# What has to be tried for a change, by the names of the files in it, one on each line: git diff --name-only A B | .github/changed.sh
#   site      only the website or the documents: its own test, and Site builds it
#   tests     how Given is tested as well: everything but the programs people download, which stay as they are
#   programs  anything else, or nothing that can be told: everything, and those programs on a Mac and on Windows too
set -euo pipefail
what=
while IFS= read -r file; do
  case "$file" in
    # The two that try the programs people download.
    tests/binary.sh | tests/install.sh) what=programs; break ;;
    site/* | design/* | .gitignore | _layouts/* | _config.yml | README.md | CONTRIBUTING.md | DESIGN.md | PRIOR-ART.md | LICENSE | .github/workflows/site.yml | tests/site.test.ts) what=${what:-site} ;;
    tests/* | bunfig.toml | .github/workflows/ci.yml | .github/changed.sh) what=tests ;;
    *) what=programs; break ;;
  esac
done
echo "${what:-programs}"
