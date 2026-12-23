#!/bin/sh
# GitHub Pages leaves README.md out when there is an index.html, unless it says itself that it is a page. Where people read it on
# GitHub that would show as a table above it, so it is said only here, just before the site is built:  sh site/prepare.sh .
set -eu
{ printf -- '---\ntitle: Guide\n---\n'; cat "$1/README.md"; } > "$1/README.page"
mv "$1/README.page" "$1/README.md"
