#!/bin/sh
# A day with an app and a real AI, on whatever computer this is: build it, use it, check it, change it, interrupt it, put code in by
# hand and stop it. Unlike try/loop.sh, where the answers are made up.
#   GIVEN_AI=… try/far/day.sh GIVEN APP 'what should be different' 'a command that uses the app; $AT is its address or its path'
set -eu
given=$(cd "$(dirname "$1")" && pwd)/$(basename "$1") from=$2 change=$3 use=$4
# A place with a space in its name and a capital letter, as people have them.
to="${DAY_AT:-$HOME/My Apps}/$(basename "$from")"; mkdir -p "$to"; cp -R "$from/." "$to"; cd "$to"
case "$(uname)" in
  # Windows, in a shell that comes with other programs.
  MINGW* | MSYS*) windows=1; to=$(cygpath -m "$to"); given=$(cygpath -m "$given"); export PYTHONUTF8=1 ;;
  *) windows= ;;
esac
no() { echo "NOT RIGHT: $*"; for f in .given/*/logs/*; do [ -s "$f" ] && { echo "--- $f"; tail -20 "$f"; }; done; exit 1; }
part() { echo; echo "=== $* ($(date +%T))"; }
# What Given started here has this folder in its words, or in the words of what started it.
programs() { if [ -n "$windows" ]; then powershell -NoProfile -Command 'Get-CimInstance Win32_Process | % { "$($_.ProcessId) $($_.CommandLine)" }' | tr -d '\r' | tr '\\' /; else ps -eo pid=,pgid=,args=; fi; }
left() { programs | grep -F "$to/" | grep -v "grep -F" || true; }

part build; "$given" build --yes </dev/null || no "the build didn't come out right"
[ -z "$(left)" ] || no "after the build this still runs: $(left)"
part build again; "$given" build --yes </dev/null | tee said || no "building again went wrong"; grep -q '^  1/' said && no "building again asked something"
part run; "$given" run --yes --json </dev/null | tee said || no "it doesn't run"
AT=$(sed -n 's/.*{"name":"[^"]*","at":"\([^"]*\)","is":"[^"]*","opens":true}.*/\1/p' said | head -1); export AT; echo "$AT"
sh -c "$use" || no "using it went wrong: $use"
part check next to the running app; "$given" check --yes </dev/null || no "the checks aren't right"
case "$AT" in http*) sh -c "$use" || no "the app that a person has running was stopped by a check" ;; esac
part "change: $change"; "$given" change --yes "$change" </dev/null || no "the change didn't come out right"
part code by hand; f=$(find out -type f \( -name '*.py' -o -name '*.js' -o -name '*.mjs' \) | grep -v node_modules | sort | head -1); before=$(cat "$f")
printf 'this is ( no code\n' > "$f"; if "$given" check --yes </dev/null; then no "a mistake by hand in $f wasn't found"; fi
printf '%s\n' "$before" > "$f"; "$given" check --yes </dev/null || no "it isn't right again"
for s in KILL TERM; do # Ctrl-C ends it the way TERM does
  part "interrupted by $s"; "$given" check --yes </dev/null >interrupted 2>&1 & p=$!
  n=0; until [ -s .given/checking/logs/tester.pid ]; do sleep 0.2; n=$((n + 1)); [ $n -lt 600 ] || no "the tester never started: $(cat interrupted)"; done
  sleep 1; [ -n "$(left)" ] || echo "(nothing was running)"
  kill -$s $p; wait $p || true
  # What the person has running themselves stays, and all of the check goes.
  n=0; while programs | grep -F "$to/.given/checking/" | grep -qv "grep -F"; do sleep 1; n=$((n + 1)); [ $n -lt 40 ] || no "still running after an interruption: $(left)"; done
  t=$(cat .given/checking/logs/tester.pid 2>/dev/null || true); [ -z "$t" ] || no "the tester's number is still there: $t"
done
part check after that; "$given" check --yes </dev/null || no "it isn't right after an interruption"
part stop; "$given" stop; [ -z "$(left)" ] || no "after stopping, this still runs: $(left)"
case "$AT" in http*) if curl -fs -m 3 "$AT" >/dev/null; then no "it still answers at $AT"; fi ;; esac
echo; echo "All of it came out right on $(uname -sm)."
