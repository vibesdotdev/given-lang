#!/usr/bin/env bash
# Everything GitHub tries, tried here: tests/all.sh. Nothing is pushed to be checked before this has passed, as the checks there are for what this
# computer can't be, a Mac and Windows, and not for finding out if something works.
#
#   tests/all.sh              all of it, as many at once as there are processors
#   tests/all.sh look find    only these, while working. This is never written down as passed
#   tests/all.sh --passed     has this very code passed already?
#
# What passed is written down for the files as they are in the last commit, so it still counts once that is merged and nothing else came in.
set -uo pipefail
cd "$(dirname "$0")/.."
tree=$(git rev-parse 'HEAD^{tree}'); kept=$(git rev-parse --path-format=absolute --git-common-dir)/given-passed
if [ "${1:-}" = --passed ]; then [ -e "$kept/$tree" ] && cat "$kept/$tree" && exit 0; echo "This hasn't passed here: tests/all.sh"; exit 1; fi
only=("$@"); changed=$(git status --porcelain)
[ ${#only[@]} -gt 0 ] || [ -z "$changed" ] || { printf 'These are in no commit, so what passes would not be what is pushed:\n%s\n' "$changed"; exit 2; }

# A test that finds no browser, solver or database leaves itself out. Here that is a failure, as nobody would know.
cache=${XDG_CACHE_HOME:-$HOME/.cache}/given; mkdir -p "$cache" "$kept"; export PATH="$HOME/.blood/bin:$PATH"
need() { printf 'All of it needs %s\n' "$1"; exit 2; }
command -v blood >/dev/null || need 'Blood: .github/install-blood.sh'
export NODE_PATH="${NODE_PATH:-$(npm root -g 2>/dev/null)}"
node -e "require('playwright')" 2>/dev/null || need 'Playwright with Chromium: npm install -g playwright@1.63.0 && playwright install chromium'
if [ -z "${GIVEN_SOLVER:-}" ]; then
  [ -x "$cache/z3/bin/z3" ] || { python3 -m venv "$cache/z3" && "$cache/z3/bin/pip" install -q z3-solver==5.5.0.0; } || need 'z3, or GIVEN_SOLVER'
  export GIVEN_SOLVER="$cache/z3/bin/z3"
fi
command -v mysqld >/dev/null && { command -v postgres || ls /usr/lib/postgresql/*/bin/postgres; } >/dev/null 2>&1 || need 'Postgres 16 and MySQL 8'

# One at a time on a computer: two of these at once are slower than one after the other, and tests that wait for something run out of time.
exec 9>"$cache/lock"; flock -n 9 || { echo 'Another one is running, and this one waits for it.'; flock 9; }
at=$(mktemp -d); trap 'rm -rf "$at"' EXIT; began=$SECONDS
step() { local from=$SECONDS; if "${@:2}" > "$at/$1.log" 2>&1 < /dev/null; then echo "ok      $1 ($((SECONDS - from)) s)"; else echo "FAILED  $1 ($((SECONDS - from)) s)"; : > "$at/$1.failed"; fi; }
site() {
  local to="$at/site"; git worktree add -q --detach "$to" HEAD || return 1
  ( cd "$to" && cp -R "$OLDPWD/node_modules" . && bun install --frozen-lockfile --cwd site && bun site/make.ts && bun site/paint.ts . &&
    BUNDLE_GEMFILE="$cache/pages/Gemfile" bundle exec jekyll build -q -s . -d _site && sh site/check.sh _site && python3 -I site/links.py _site ); local code=$?
  git worktree remove --force "$to"; return $code
}
pages() { # what GitHub makes the documents with
  [ -e "$cache/pages/ready" ] || { mkdir -p "$cache/pages" && printf 'source "https://rubygems.org"\ngem "github-pages", "232"\n' > "$cache/pages/Gemfile" && (cd "$cache/pages" && bundle config set --local path gems && bundle install --quiet) && : > "$cache/pages/ready"; }
}
one() { case "$1" in
  types) bun x --package typescript@6.0.3 tsc --noEmit --noUnusedLocals ;;
  blood) cd blood && blood check ;;
  website) pages && site ;;
  databases | together) tests/databases.sh bun test "tests/$1.test.ts" ;;
  *) bun test "tests/$1.test.ts" ;;
esac; }
export -f step one site pages; export at cache

bun install --frozen-lockfile > /dev/null 2>&1 && bun install --frozen-lockfile --cwd site > /dev/null 2>&1 || need 'its packages: bun install --frozen-lockfile'
step program bun -e "await import('./tests/given.ts')" # made once, and then every test has it
if [ -e "$at/program.failed" ]; then tail -40 "$at/program.log"; exit 1; fi
names=("${only[@]}"); [ ${#only[@]} -gt 0 ] || {
  # The longest first, or it is what everything waits for in the end.
  first=(look website seen databases find look-edit now second sources samples letters prove kept run edit types blood); mapfile -t names < <({ printf '%s\n' "${first[@]}"; ls tests/*.test.ts | sed 's|tests/||; s|\.test\.ts||'; } | awk '!seen[$0]++')
}
for n in "${names[@]}"; do case "$n" in types | blood | website) ;; *) [ -e "tests/$n.test.ts" ] || { echo "There is no tests/$n.test.ts"; exit 2; } ;; esac; done
printf '%s\n' "${names[@]}" | xargs -P "${JOBS:-$(getconf _NPROCESSORS_ONLN)}" -I{} bash -c 'step {} one {}'

out=$(grep -hE '^\(skip\)' "$at"/*.log | sort -u); [ -z "$out" ] || printf 'Not tried here:\n%s\n' "$out"
bad=$(ls "$at"/*.failed 2>/dev/null)
for f in $bad; do f=${f%.failed}; printf '\n== %s\n' "$(basename "$f")"; grep -nE '^\(fail\)|rror:|^ *[-+] |timed out' "$f.log" | head -30; cp "$f.log" "$kept/last-$(basename "$f").log"; echo "All of it: $kept/last-$(basename "$f").log"; done
[ -z "$bad" ] || { printf '\nNot ready: %s failed.\n' "$(echo "$bad" | wc -l)"; exit 1; }
[ ${#only[@]} -eq 0 ] || exit 0
echo "Passed here on $(date -u +%FT%TZ), $(ls tests/*.test.ts | wc -l) files in $(((SECONDS - began) / 60)) minutes" | tee "$kept/$tree"
